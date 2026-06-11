import 'package:flutter/material';
import 'wingo_game_service.dart';

class WinGoGameScreen extends StatefulWidget {
  const WinGoGameScreen({Key? key}) : super(key: key);

  @override
  _WinGoGameScreenState createState() => _WinGoGameScreenState();
}

class _WinGoGameScreenState extends State<WinGoGameScreen> {
  final WinGoGameService _gameService = WinGoGameService();
  
  GameState? _currentGameState;
  int _countdownSeconds = 60;
  double _walletBalance = 0.0;
  List<GameRound> _recentResults = [];
  bool _isSubmittingBet = false;

  // Active listeners
  StreamSubscription? _gameStateSub;
  StreamSubscription? _countdownSub;
  StreamSubscription? _walletSub;
  StreamSubscription? _resultsSub;

  @override
  void initState() {
    super.initState();
    _initListeners();
  }

  void _initListeners() {
    // 1. Listen to active Game State
    _gameStateSub = _gameService.getGameStateStream().listen((gameState) {
      setState(() {
        _currentGameState = gameState;
      });
      _startCountdown(gameState);
    }, onError: (e) {
      debugPrint("Error loading game state: $e");
    });

    // 2. Listen to User Balance
    _walletSub = _gameService.getWalletBalanceStream().listen((balance) {
      setState(() {
        _walletBalance = balance;
      });
    });

    // 3. Listen to Recent Results
    _resultsSub = _gameService.getRecentResultsStream(limit: 10).listen((results) {
      setState(() {
        _recentResults = results;
      });
    });
  }

  void _startCountdown(GameState gameState) {
    _countdownSub?.cancel();
    _countdownSub = _gameService.getCountdownStream(gameState).listen((seconds) {
      setState(() {
        _countdownSeconds = seconds;
      });
    });
  }

  @override
  void dispose() {
    _gameStateSub?.cancel();
    _countdownSub?.cancel();
    _walletSub?.cancel();
    _resultsSub?.cancel();
    super.dispose();
  }

  // Check if betting is locked (in last 5 seconds)
  bool get _isLocked => _countdownSeconds <= 5 || (_currentGameState?.status == 'locked');

  // Colors mapping for balls
  Color _getNumberColor(int number) {
    if (number == 0 || number == 5) return Colors.purple;
    if (number % 2 == 0) return Colors.red.shade700;
    return Colors.green.shade700;
  }

  // Draw gradient for split balls (0 and 5)
  Gradient _getNumberGradient(int number) {
    if (number == 0) {
      return LinearGradient(
        colors: [Colors.purple, Colors.red.shade600],
        begin: Alignment.topLeft,
        end: Alignment.bottomRight,
      );
    }
    if (number == 5) {
      return LinearGradient(
        colors: [Colors.purple, Colors.green.shade600],
        begin: Alignment.topLeft,
        end: Alignment.bottomRight,
      );
    }
    if (number % 2 == 0) {
      return LinearGradient(
        colors: [Colors.red.shade500, Colors.red.shade800],
        begin: Alignment.topCenter,
        end: Alignment.bottomCenter,
      );
    }
    return LinearGradient(
      colors: [Colors.green.shade400, Colors.green.shade700],
      begin: Alignment.topCenter,
      end: Alignment.bottomCenter,
    );
  }

  // Open bet confirmation bottom sheet
  void _openBetSheet(String betTarget) {
    if (_isLocked) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text("Betting is currently locked for this round!"),
          backgroundColor: Colors.redAccent,
        ),
      );
      return;
    }

    double betAmount = 100.0; // Default bet

    showModalBottomSheet(
      context: context,
      backgroundColor: const Color(0xFF1B2330),
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (context) {
        return StatefulBuilder(
          builder: (context, setSheetState) {
            return Container(
              padding: const EdgeInsets.all(20),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.between,
                    children: [
                      Text(
                        "Bet on '$betTarget'",
                        style: const TextStyle(
                          color: Colors.white,
                          fontSize: 20,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                      IconButton(
                        icon: const Icon(Icons.close, color: Colors.grey),
                        onPressed: () => Navigator.pop(context),
                      ),
                    ],
                  ),
                  const SizedBox(height: 15),
                  const Text(
                    "Select Amount",
                    style: TextStyle(color: Colors.grey, fontSize: 14),
                  ),
                  const SizedBox(height: 10),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                    children: [10, 50, 100, 500, 1000].map((amount) {
                      final isSelected = betAmount == amount.toDouble();
                      return ChoiceChip(
                        label: Text("₹$amount"),
                        selected: isSelected,
                        selectedColor: Colors.tealAccent.shade700,
                        backgroundColor: const Color(0xFF2C394E),
                        labelStyle: TextStyle(
                          color: isSelected ? Colors.black : Colors.white,
                          fontWeight: FontWeight.bold,
                        ),
                        onSelected: (selected) {
                          if (selected) {
                            setSheetState(() => betAmount = amount.toDouble());
                          }
                        },
                      );
                    }).toList(),
                  ),
                  const SizedBox(height: 25),
                  SizedBox(
                    width: double.infinity,
                    height: 50,
                    child: ElevatedButton(
                      style: ElevatedButton.styleFrom(
                        backgroundColor: Colors.tealAccent.shade700,
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(10),
                        ),
                      ),
                      onPressed: _isSubmittingBet
                          ? null
                          : () async {
                              if (_walletBalance < betAmount) {
                                ScaffoldMessenger.of(context).showSnackBar(
                                  const SnackBar(content: Text("Insufficient wallet balance.")),
                                );
                                return;
                              }
                              Navigator.pop(context); // Close sheet
                              _submitBet(betTarget, betAmount);
                            },
                      child: _isSubmittingBet
                          ? const CircularProgressIndicator(color: Colors.black)
                          : Text(
                              "Confirm Bet (₹$betAmount)",
                              style: const TextStyle(
                                color: Colors.black,
                                fontSize: 16,
                                fontWeight: FontWeight.bold,
                              ),
                            ),
                    ),
                  ),
                ],
              ),
            );
          },
        );
      },
    );
  }

  // Submit bet via Firebase Functions
  Future<void> _submitBet(String target, double amount) async {
    if (_currentGameState == null) return;
    setState(() => _isSubmittingBet = true);

    try {
      final response = await _gameService.placeBet(
        periodId: _currentGameState!.periodId,
        betTarget: target,
        amount: amount,
      );

      if (response['success'] == true) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text("Bet placed successfully! Remaining: ₹${response['remaining_balance']}"),
            backgroundColor: Colors.green,
          ),
        );
      }
    } catch (e) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text("Failed to place bet: ${e.toString()}"),
          backgroundColor: Colors.redAccent,
        ),
      );
    } finally {
      setState(() => _isSubmittingBet = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final periodId = _currentGameState?.periodId ?? "---------";

    return Scaffold(
      backgroundColor: const Color(0xFF0F172A), // Premium Dark Slate Mode
      appBar: AppBar(
        backgroundColor: const Color(0xFF1E293B),
        title: const Text(
          "WinGo 1mins",
          style: TextStyle(fontWeight: FontWeight.bold, color: Colors.white),
        ),
        actions: [
          Padding(
            padding: const EdgeInsets.only(right: 16.0),
            child: Center(
              child: Text(
                "Balance: ₹${_walletBalance.toStringAsFixed(2)}",
                style: const TextStyle(
                  color: Colors.tealAccent,
                  fontWeight: FontWeight.bold,
                  fontSize: 16,
                ),
              ),
            ),
          )
        ],
      ),
      body: SingleChildScrollView(
        child: Padding(
          padding: const EdgeInsets.all(16.0),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              // 1. Timer and Round Info Card
              _buildRoundInfoCard(periodId),
              const SizedBox(height: 20),

              // 2. Color Betting Panel
              _buildColorBettingPanel(),
              const SizedBox(height: 20),

              // 3. Number Grid (0-9)
              _buildNumberBettingGrid(),
              const SizedBox(height: 25),

              // 4. Historical Results Section
              _buildResultsHistoryTable(),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildRoundInfoCard(String periodId) {
    final formattedTime = "${(_countdownSeconds ~/ 60).toString().padLeft(2, '0')} : ${(_countdownSeconds % 60).toString().padLeft(2, '0')}";
    final prevNumber = _recentResults.isNotEmpty ? _recentResults.first.winningNumber : -1;

    return Container(
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        color: const Color(0xFF1E293B),
        borderRadius: BorderRadius.circular(15),
        border: Border.all(color: const Color(0xFF334155)),
        boxShadow: const [
          BoxShadow(color: Colors.black26, blurRadius: 10, offset: Offset(0, 4)),
        ],
      ),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.between,
        children: [
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                "Active Period",
                style: TextStyle(color: Colors.grey, fontSize: 13),
              ),
              const SizedBox(height: 4),
              Text(
                periodId,
                style: const TextStyle(
                  color: Colors.white,
                  fontWeight: FontWeight.bold,
                  fontSize: 18,
                ),
              ),
              const SizedBox(height: 12),
              const Text(
                "Last Winning Ball",
                style: TextStyle(color: Colors.grey, fontSize: 12),
              ),
              const SizedBox(height: 4),
              if (prevNumber >= 0)
                _buildBallWidget(prevNumber, size: 40)
              else
                const Text("Loading...", style: TextStyle(color: Colors.white70)),
            ],
          ),
          Column(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              const Text(
                "Left time to bet",
                style: TextStyle(color: Colors.grey, fontSize: 13),
              ),
              const SizedBox(height: 8),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
                decoration: BoxDecoration(
                  color: _isLocked ? Colors.red.shade900.withOpacity(0.4) : const Color(0xFF334155),
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(
                    color: _isLocked ? Colors.red : const Color(0xFF475569),
                  ),
                ),
                child: Text(
                  formattedTime,
                  style: TextStyle(
                    color: _isLocked ? Colors.redAccent : Colors.tealAccent,
                    fontSize: 24,
                    fontFamily: 'Courier',
                    fontWeight: FontWeight.bold,
                  ),
                ),
              ),
              const SizedBox(height: 6),
              if (_isLocked)
                const Text(
                  "Bets Locked",
                  style: TextStyle(color: Colors.redAccent, fontSize: 12, fontWeight: FontWeight.bold),
                )
              else
                const Text(
                  "Bets Open",
                  style: TextStyle(color: Colors.greenAccent, fontSize: 12),
                ),
            ],
          )
        ],
      ),
    );
  }

  Widget _buildColorBettingPanel() {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: const Color(0xFF1E293B),
        borderRadius: BorderRadius.circular(15),
      ),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceEvenly,
        children: [
          _buildColorButton("GREEN", Colors.green, const Color(0xFF10B981)),
          _buildColorButton("VIOLET", Colors.purple, const Color(0xFF8B5CF6)),
          _buildColorButton("RED", Colors.red, const Color(0xFFEF4444)),
        ],
      ),
    );
  }

  Widget _buildColorButton(String label, Color coreColor, Color activeColor) {
    final active = !_isLocked;
    return Opacity(
      opacity: active ? 1.0 : 0.5,
      child: ElevatedButton(
        style: ElevatedButton.styleFrom(
          backgroundColor: coreColor,
          elevation: 5,
          padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 16),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(12),
          ),
          shadowColor: activeColor.withOpacity(0.5),
        ),
        onPressed: active ? () => _openBetSheet(label.toLowerCase()) : null,
        child: Text(
          label,
          style: const TextStyle(
            color: Colors.white,
            fontSize: 16,
            fontWeight: FontWeight.black,
            letterSpacing: 1.0,
          ),
        ),
      ),
    );
  }

  Widget _buildNumberBettingGrid() {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: const Color(0xFF1E293B),
        borderRadius: BorderRadius.circular(15),
      ),
      child: Column(
        children: [
          const Text(
            "Select Number (9x Payout)",
            style: TextStyle(color: Colors.white70, fontSize: 14, fontWeight: FontWeight.bold),
          ),
          const SizedBox(height: 16),
          GridView.builder(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
              crossAxisCount: 5,
              crossAxisSpacing: 12,
              mainAxisSpacing: 12,
            ),
            itemCount: 10,
            itemBuilder: (context, index) {
              return Opacity(
                opacity: _isLocked ? 0.5 : 1.0,
                child: GestureDetector(
                  onTap: _isLocked ? null : () => _openBetSheet(index.toString()),
                  child: _buildBallWidget(index, size: 50),
                ),
              );
            },
          ),
        ],
      ),
    );
  }

  Widget _buildBallWidget(int number, {double size = 45}) {
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        gradient: _getNumberGradient(number),
        boxShadow: [
          BoxShadow(
            color: _getNumberColor(number).withOpacity(0.4),
            blurRadius: 6,
            spreadRadius: 1,
            offset: const Offset(0, 3),
          )
        ],
      ),
      child: Center(
        child: Container(
          width: size - 14,
          height: size - 14,
          decoration: const BoxDecoration(
            shape: BoxShape.circle,
            color: Colors.white,
          ),
          child: Center(
            child: Text(
              number.toString(),
              style: TextStyle(
                color: _getNumberColor(number),
                fontSize: size * 0.4,
                fontWeight: FontWeight.bold,
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildResultsHistoryTable() {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: const Color(0xFF1E293B),
        borderRadius: BorderRadius.circular(15),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const Text(
            "Recent Results",
            style: TextStyle(color: Colors.white, fontSize: 16, fontWeight: FontWeight.bold),
          ),
          const Divider(color: Color(0xFF334155), height: 20),
          if (_recentResults.isEmpty)
            const Padding(
              padding: EdgeInsets.symmetric(vertical: 20),
              child: Center(
                  child: Text("No game history found.", style: TextStyle(color: Colors.grey))),
            )
          else
            ListView.separated(
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              itemCount: _recentResults.length,
              separatorBuilder: (context, index) => const Divider(color: Color(0xFF334155), height: 12),
              itemBuilder: (context, index) {
                final round = _recentResults[index];
                return Padding(
                  padding: const EdgeInsets.symmetric(vertical: 4.0),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.between,
                    children: [
                      Text(
                        round.periodId,
                        style: const TextStyle(
                          color: Colors.white80,
                          fontSize: 14,
                          fontFamily: 'Courier',
                        ),
                      ),
                      _buildBallWidget(round.winningNumber, size: 36),
                    ],
                  ),
                );
              },
            ),
        ],
      ),
    );
  }
}
