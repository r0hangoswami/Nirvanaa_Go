import 'dart:async';
import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:firebase_auth/firebase_auth.dart';

/// Models for WinGo Game State and Round
class GameState {
  final String periodId;
  final DateTime startTime;
  final DateTime lockTime;
  final DateTime endTime;
  final String status;

  GameState({
    required this.periodId,
    required this.startTime,
    required this.lockTime,
    required this.endTime,
    required this.status,
  });

  factory GameState.fromFirestore(Map<String, dynamic> data) {
    return GameState(
      periodId: data['period_id'] ?? '',
      startTime: (data['startTime'] as Timestamp).toDate(),
      lockTime: (data['lockTime'] as Timestamp).toDate(),
      endTime: (data['endTime'] as Timestamp).toDate(),
      status: data['status'] ?? 'betting',
    );
  }
}

class GameRound {
  final String periodId;
  final int winningNumber;
  final List<String> winningColors;
  final DateTime endTime;

  GameRound({
    required this.periodId,
    required this.winningNumber,
    required this.winningColors,
    required this.endTime,
  });

  factory GameRound.fromFirestore(Map<String, dynamic> data) {
    return GameRound(
      periodId: data['period_id'] ?? '',
      winningNumber: data['winning_number'] ?? 0,
      winningColors: List<String>.from(data['winning_colors'] ?? []),
      endTime: (data['endTime'] as Timestamp).toDate(),
    );
  }
}

/// WinGo Game Service
///
/// Encapsulates authentication, wallet listener, active round listener,
/// clock-aligned countdown stream, and bet placement calling.
class WinGoGameService {
  final FirebaseFirestore _db = FirebaseFirestore.instance;
  final FirebaseFunctions _functions = FirebaseFunctions.instance;
  final FirebaseAuth _auth = FirebaseAuth.instance;

  // Streams for user context
  Stream<User?> get authStateChanges => _auth.authStateChanges();
  String? get currentUid => _auth.currentUser?.uid;

  /// Stream of user wallet balance
  Stream<double> getWalletBalanceStream() {
    final uid = currentUid;
    if (uid == null) return Stream.value(0.0);

    return _db.collection('users').doc(uid).snapshots().map((snapshot) {
      if (snapshot.exists && snapshot.data() != null) {
        final data = snapshot.data()!;
        return (data['wallet_balance'] as num).toDouble();
      }
      return 0.0;
    });
  }

  /// Stream of the active game state from `/game_state/current`
  Stream<GameState> getGameStateStream() {
    return _db.collection('game_state').doc('current').snapshots().map((snapshot) {
      if (snapshot.exists && snapshot.data() != null) {
        return GameState.fromFirestore(snapshot.data()!);
      }
      throw Exception("Game state document not found.");
    });
  }

  /// Stream of recent game round results for history panel
  Stream<List<GameRound>> getRecentResultsStream({int limit = 10}) {
    return _db
        .collection('game_rounds')
        .orderBy('endTime', descending: true)
        .limit(limit)
        .snapshots()
        .map((querySnap) {
      return querySnap.docs.map((doc) => GameRound.fromFirestore(doc.data())).toList();
    });
  }

  /// High-fidelity localized countdown stream based on Server-Side End Time.
  /// Prevents spamming Firestore reads by ticking in memory, synchronized with the server's duration.
  Stream<int> getCountdownStream(GameState gameState) {
    late StreamController<int> controller;
    Timer? timer;

    void updateTimer() {
      if (controller.isClosed) return;
      final now = DateTime.now();
      
      // Calculate delta between current client clock and server end time.
      final difference = gameState.endTime.difference(now).inSeconds;
      
      // Clamp countdown from 0 to 60.
      final remaining = difference < 0 ? 0 : difference;
      controller.add(remaining);

      if (remaining <= 0) {
        timer?.cancel();
        controller.close();
      }
    }

    controller = StreamController<int>(
      onListen: () {
        updateTimer();
        timer = Timer.periodic(const Duration(seconds: 1), (t) => updateTimer());
      },
      onCancel: () {
        timer?.cancel();
      },
    );

    return controller.stream;
  }

  /// Secure bet placement API. Invokes the `placeBet` Firebase Cloud Function.
  Future<Map<String, dynamic>> placeBet({
    required String periodId,
    required String betTarget,
    required double amount,
  }) async {
    try {
      final HttpsCallable callable = _functions.httpsCallable('placeBet');
      
      final response = await callable.call(<String, dynamic>{
        'period_id': periodId,
        'bet_target': betTarget,
        'amount': amount,
      });

      return Map<String, dynamic>.from(response.data as Map);
    } on FirebaseFunctionsException catch (e) {
      throw Exception(e.message ?? "Failed to place bet. Unknown backend error.");
    } catch (e) {
      throw Exception("Connection error: ${e.toString()}");
    }
  }
}
