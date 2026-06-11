// Game State
let walletBalance = 1000.00; // Default startup balance
let activeBets = [];
let periodHistory = [];
let selectedPresetAmount = 500;
let currentBetTarget = '';
let currentBetType = '';
let hasResolvedCurrentPeriod = false;

// Rigging / Admin Overrides
let riggedNumber = null;
let transactionLedger = [];

// Authentication & OTP State
let generatedOtp = '';
let otpDigits = ['', '', '', ''];
const registeredUsers = {
  '9876543210': 'password123' // Seed user
};
let currentUserPhone = '9876543210'; // Logged in initially to seed

// DOM Elements - Screens
const authScreen = document.getElementById('authScreen');
const gameScreen = document.getElementById('gameScreen');
const rechargeScreen = document.getElementById('rechargeScreen');
const withdrawScreen = document.getElementById('withdrawScreen');
const adminScreen = document.getElementById('adminScreen');

// DOM Elements - Auth & OTP
const tabAuthLogin = document.getElementById('tabAuthLogin');
const tabAuthRegister = document.getElementById('tabAuthRegister');
const loginForm = document.getElementById('loginForm');
const registerForm = document.getElementById('registerForm');
const loginPhoneInput = document.getElementById('loginPhone');
const loginPasswordInput = document.getElementById('loginPassword');
const registerPhoneInput = document.getElementById('registerPhone');
const registerPasswordInput = document.getElementById('registerPassword');
const sendOtpBtn = document.getElementById('sendOtpBtn');
const otpGroup = document.getElementById('otpGroup');
const registerSubmitBtn = document.getElementById('registerSubmitBtn');
const otpDigitFields = [
  document.getElementById('otpDigit1'),
  document.getElementById('otpDigit2'),
  document.getElementById('otpDigit3'),
  document.getElementById('otpDigit4')
];
const logoutBtn = document.getElementById('logoutBtn');

// DOM Elements - Game Dashboard
const walletBalanceEl = document.getElementById('walletBalance');
const currentPeriodIdEl = document.getElementById('currentPeriodId');
const nextPeriodLabelEl = document.getElementById('nextPeriodLabel');
const timerDigitsEl = document.getElementById('timerDigits');
const lastWinningBallEl = document.getElementById('lastWinningBall');
const lastWinningNumberEl = document.getElementById('lastWinningNumber');
const lockOverlayEl = document.getElementById('lockOverlay');
const toastContainerEl = document.getElementById('toastContainer');

// DOM Elements - Recharge
const goToRechargeBtn = document.getElementById('goToRechargeBtn');
const backToGameBtn1 = document.getElementById('backToGameBtn1');
const rechargeStep1 = document.getElementById('rechargeStep1');
const rechargeStep2 = document.getElementById('rechargeStep2');
const rechargeAmountInput = document.getElementById('rechargeAmountInput');
const generateUpiBtn = document.getElementById('generateUpiBtn');
const displayPayAmount = document.getElementById('displayPayAmount');
const upiDeepLink = document.getElementById('upiDeepLink');
const simulatePaymentSuccessBtn = document.getElementById('simulatePaymentSuccessBtn');

// DOM Elements - Withdraw
const goToWithdrawBtn = document.getElementById('goToWithdrawBtn');
const backToGameBtn2 = document.getElementById('backToGameBtn2');
const withdrawForm = document.getElementById('withdrawForm');
const withdrawBankName = document.getElementById('withdrawBankName');
const withdrawAccountNum = document.getElementById('withdrawAccountNum');
const withdrawIfsc = document.getElementById('withdrawIfsc');
const withdrawHolderName = document.getElementById('withdrawHolderName');
const withdrawAmountInput = document.getElementById('withdrawAmountInput');

// DOM Elements - Admin Panel
const openAdminBtn = document.getElementById('openAdminBtn');
const backToGameBtn3 = document.getElementById('backToGameBtn3');
const tabAdminControl = document.getElementById('tabAdminControl');
const tabAdminBets = document.getElementById('tabAdminBets');
const tabAdminLedger = document.getElementById('tabAdminLedger');
const adminStepControl = document.getElementById('adminStepControl');
const adminStepBets = document.getElementById('adminStepBets');
const adminStepLedger = document.getElementById('adminStepLedger');
const overrideStatusBar = document.getElementById('overrideStatusBar');
const clearOverrideBtn = document.getElementById('clearOverrideBtn');
const adminBetsList = document.getElementById('adminBetsList');
const adminLedgerList = document.getElementById('adminLedgerList');

// Bet Sheet Elements
const betSheetOverlayEl = document.getElementById('betSheetOverlay');
const closeSheetBtnEl = document.getElementById('closeSheetBtn');
const sheetBetTargetNameEl = document.getElementById('sheetBetTargetName');
const sheetPayoutMultiplierEl = document.getElementById('sheetPayoutMultiplier');
const customAmountInputEl = document.getElementById('customAmountInput');
const summaryTotalAmountEl = document.getElementById('summaryTotalAmount');
const confirmBetBtnEl = document.getElementById('confirmBetBtn');

// History & Tabs Elements
const btnGameHistory = document.getElementById('btnGameHistory');
const btnMyBets = document.getElementById('btnMyBets');
const gameHistoryContent = document.getElementById('gameHistoryContent');
const myBetsContent = document.getElementById('myBetsContent');
const historyTableBody = document.getElementById('historyTableBody');
const myBetsList = document.getElementById('myBetsList');

// Celebration Elements
const celebrationOverlay = document.getElementById('celebrationOverlay');
const celebrationIcon = document.getElementById('celebrationIcon');
const celebrationTitle = document.getElementById('celebrationTitle');
const celebrationMessage = document.getElementById('celebrationMessage');
const closeCelebrationBtn = document.getElementById('closeCelebrationBtn');

// Screen Transition Helper
function showScreen(screen) {
  authScreen.classList.remove('active');
  gameScreen.classList.remove('active');
  rechargeScreen.classList.remove('active');
  withdrawScreen.classList.remove('active');
  adminScreen.classList.remove('active');
  screen.classList.add('active');
}

// Map numbers (0-9) to winning colors
function getColorsForNumber(num) {
  if (num === 0) return ["red", "violet"];
  if (num === 5) return ["green", "violet"];
  if (num % 2 === 0) return ["red"];
  return ["green"];
}

// Generate ball class based on number
function getBallClass(num) {
  if (num === 0) return "ball-split-0";
  if (num === 5) return "ball-split-5";
  if (num % 2 === 0) return "ball-red";
  return "ball-green";
}

// Helper to format Date into YYYYMMDDHHMM period ID (UTC)
function getPeriodId(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${y}${m}${d}${hh}${mm}`;
}

// Show Toast System
function showToast(message, type = 'success') {
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `<span>${message}</span>`;
  toastContainerEl.appendChild(toast);
  
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(-20px)';
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

// Update local UI timer based on wall clock
function tickTimer() {
  const now = new Date();
  const seconds = now.getSeconds();
  
  const currentPeriod = getPeriodId(now);
  const nextMinuteDate = new Date(now.getTime() + 60000);
  const nextPeriod = getPeriodId(nextMinuteDate);

  // Update Period Labels
  currentPeriodIdEl.textContent = currentPeriod;
  nextPeriodLabelEl.textContent = nextPeriod;

  // Handle countdown representation
  if (seconds < 55) {
    // Betting is open: countdown shows remaining betting time (55 - seconds)
    const displaySeconds = 55 - seconds;
    timerDigitsEl.textContent = `00:${String(displaySeconds).padStart(2, '0')}`;
    timerDigitsEl.classList.remove('warning');
    lockOverlayEl.classList.remove('active');
    toggleBettingButtons(true);
    hasResolvedCurrentPeriod = false; // Reset resolution flag
  } else {
    // Betting is locked: countdown shows remaining resolution time (60 - seconds)
    const displaySeconds = 60 - seconds;
    timerDigitsEl.textContent = `00:${String(displaySeconds).padStart(2, '0')}`;
    timerDigitsEl.classList.add('warning');
    lockOverlayEl.classList.add('active');
    toggleBettingButtons(false);
    
    // Close bet sheet if open
    closeBetSheet();

    // Trigger round resolution once at second 0
    if (seconds >= 59 && !hasResolvedCurrentPeriod) {
      hasResolvedCurrentPeriod = true;
      resolveRoundSimulated(currentPeriod);
    }
  }
}

// Enable/Disable interactive betting buttons
function toggleBettingButtons(enable) {
  const buttons = document.querySelectorAll('.bet-btn-color, .number-ball');
  buttons.forEach(btn => {
    // Don't modify admin button classes
    if (!btn.classList.contains('admin-rig-btn')) {
      btn.disabled = !enable;
    }
  });
}

// Initialize seed data for game history
function initHistory() {
  const now = new Date();
  for (let i = 10; i >= 1; i--) {
    const historicalTime = new Date(now.getTime() - i * 60000);
    const historicalPeriod = getPeriodId(historicalTime);
    const mockNumber = Math.floor(Math.random() * 10);
    periodHistory.push({
      period_id: historicalPeriod,
      winning_number: mockNumber,
      winning_colors: getColorsForNumber(mockNumber)
    });
  }
  renderHistoryTable();
  
  // Update last winning ball visualization from history
  if (periodHistory.length > 0) {
    const latest = periodHistory[periodHistory.length - 1];
    updateWinningBallUI(latest.winning_number);
  }
}

// Render Result History Table
function renderHistoryTable() {
  historyTableBody.innerHTML = '';
  const reversedHistory = [...periodHistory].reverse();
  reversedHistory.forEach(item => {
    const tr = document.createElement('tr');
    const ballClass = getBallClass(item.winning_number);
    
    tr.innerHTML = `
      <td>${item.period_id}</td>
      <td style="text-align: right;">
        <div class="history-ball ${ballClass}">
          <div class="history-ball-inner">
            <span class="history-ball-num">${item.winning_number}</span>
          </div>
        </div>
      </td>
    `;
    historyTableBody.appendChild(tr);
  });
}

// Render User Session Bets
function renderMyBets() {
  myBetsList.innerHTML = '';
  if (activeBets.length === 0) {
    myBetsList.innerHTML = '<div class="empty-state">No bets placed in this session.</div>';
    return;
  }

  const reversedBets = [...activeBets].reverse();
  reversedBets.forEach(bet => {
    const card = document.createElement('div');
    card.className = 'bet-item-card';
    
    let targetClass = 'number';
    if (bet.target === 'green') targetClass = 'green';
    else if (bet.target === 'red') targetClass = 'red';
    else if (bet.target === 'violet') targetClass = 'violet';

    let statusText = bet.status;
    let payoutText = '₹0.00';
    let payoutClass = '';

    if (bet.status === 'won') {
      payoutText = `+₹${bet.payout.toFixed(2)}`;
      payoutClass = 'won';
    }

    card.innerHTML = `
      <div class="bet-item-header">
        <span class="bet-period-num">Period: ${bet.period_id}</span>
        <span>${bet.timestamp}</span>
      </div>
      <div class="bet-item-body">
        <span class="bet-target-badge ${targetClass}">${bet.target}</span>
        <span class="bet-amount">Amount: ₹${bet.amount.toFixed(2)}</span>
      </div>
      <div class="bet-item-footer">
        <span class="bet-status ${bet.status}">${statusText.toUpperCase()}</span>
        <span class="bet-payout ${payoutClass}">${payoutText}</span>
      </div>
    `;
    myBetsList.appendChild(card);
  });
}

// Update winning ball UI
function updateWinningBallUI(number) {
  lastWinningBallEl.className = "ball-outer";
  const ballClass = getBallClass(number);
  lastWinningBallEl.classList.add(ballClass);
  lastWinningNumberEl.textContent = number;
}

// Simulate Server side resolution of the round
function resolveRoundSimulated(periodId) {
  console.log(`[Simulation] Resolving period: ${periodId}`);
  
  // Start spin rolling animation
  lastWinningBallEl.classList.add('rolling');
  lastWinningNumberEl.textContent = "?";
  
  // Wait 2.2 seconds to simulate network lag and spin animation
  setTimeout(() => {
    // Determine winning number: check if admin rigged it!
    let winningNumber;
    if (riggedNumber !== null) {
      winningNumber = riggedNumber;
      showToast(`Admin: Force Winning Number activated (${riggedNumber})`, 'success');
      
      // Reset rigging override
      riggedNumber = null;
      resetAdminRigButtons();
      overrideStatusBar.innerHTML = `Current override state: <strong style="color: var(--teal-accent);">RANDOM LOGIC (AUTO)</strong>`;
    } else {
      winningNumber = Math.floor(Math.random() * 10);
    }

    const winningColors = getColorsForNumber(winningNumber);
    
    // Save to history
    periodHistory.push({
      period_id: periodId,
      winning_number: winningNumber,
      winning_colors: winningColors
    });
    
    if (periodHistory.length > 30) periodHistory.shift();
    
    // Stop spin animation
    lastWinningBallEl.classList.remove('rolling');
    updateWinningBallUI(winningNumber);
    renderHistoryTable();

    // Process Bets payouts
    let sessionWinAmount = 0;
    let hasWinnings = false;
    
    activeBets.forEach(bet => {
      if (bet.period_id === periodId && bet.status === 'pending') {
        let isWin = false;
        let multiplier = 0;
        
        if (bet.type === 'number') {
          if (parseInt(bet.target) === winningNumber) {
            isWin = true;
            multiplier = 9.0;
          }
        } else {
          if (winningColors.includes(bet.target)) {
            isWin = true;
            if (bet.target === 'violet') {
              multiplier = 4.5;
            } else if (winningNumber === 0 || winningNumber === 5) {
              multiplier = 1.5;
            } else {
              multiplier = 2.0;
            }
          }
        }

        if (isWin) {
          bet.status = 'won';
          bet.payout = bet.amount * multiplier;
          sessionWinAmount += bet.payout;
          hasWinnings = true;
        } else {
          bet.status = 'lost';
          bet.payout = 0;
        }
      }
    });

    if (hasWinnings && sessionWinAmount > 0) {
      walletBalance += sessionWinAmount;
      updateWalletUI();
      triggerCelebration(sessionWinAmount, periodId);
    } else {
      showToast(`Period ${periodId} resolved. Winning ball is ${winningNumber}`, 'success');
    }

    renderMyBets();
  }, 2200);
}

// Update Wallet visual
function updateWalletUI() {
  walletBalanceEl.textContent = `₹${walletBalance.toFixed(2)}`;
}

// Celebration Overlay trigger
function triggerCelebration(winAmount, periodId) {
  celebrationMessage.textContent = `You won ₹${winAmount.toFixed(2)} from round ${periodId}!`;
  celebrationOverlay.classList.add('active');
}

// Bet Sheet Opening
function openBetSheet(target, type) {
  currentBetTarget = target;
  currentBetType = type;
  
  sheetBetTargetNameEl.textContent = target.toUpperCase();
  
  if (type === 'number') {
    sheetPayoutMultiplierEl.textContent = '9x Payout';
  } else if (target === 'violet') {
    sheetPayoutMultiplierEl.textContent = '4.5x Payout';
  } else {
    sheetPayoutMultiplierEl.textContent = '2x / 1.5x Payout';
  }

  customAmountInputEl.value = selectedPresetAmount;
  updateTotalBetAmountUI();

  betSheetOverlayEl.classList.add('active');
}

function closeBetSheet() {
  betSheetOverlayEl.classList.remove('active');
}

function updateTotalBetAmountUI() {
  const total = parseFloat(customAmountInputEl.value) || 0;
  summaryTotalAmountEl.textContent = `₹${total.toFixed(2)}`;
}

// ==================== AUTH & REGISTER FUNCTIONALITIES ====================
function setupAuthentication() {
  tabAuthLogin.addEventListener('click', () => {
    tabAuthLogin.classList.add('active');
    tabAuthRegister.classList.remove('active');
    loginForm.classList.remove('hidden');
    registerForm.classList.add('hidden');
  });

  tabAuthRegister.addEventListener('click', () => {
    tabAuthRegister.classList.add('active');
    tabAuthLogin.classList.remove('active');
    registerForm.classList.remove('hidden');
    loginForm.classList.add('hidden');
  });

  sendOtpBtn.addEventListener('click', () => {
    const phone = registerPhoneInput.value;
    if (phone.length !== 10 || isNaN(parseInt(phone))) {
      showToast("Please enter a valid 10-digit phone number.", "error");
      return;
    }

    generatedOtp = String(Math.floor(1000 + Math.random() * 9000));
    sendOtpBtn.disabled = true;
    sendOtpBtn.textContent = "Sent";
    registerPhoneInput.disabled = true;
    
    otpGroup.classList.remove('hidden');
    otpDigitFields[0].focus();
    
    setTimeout(() => {
      showToast(`Nirvanaa Go Verification: Your SMS OTP code is ${generatedOtp}`, 'success');
    }, 1000);
  });

  otpDigitFields.forEach((field, index) => {
    field.addEventListener('input', (e) => {
      otpDigits[index] = e.target.value;
      if (e.target.value.length === 1 && index < 3) {
        otpDigitFields[index + 1].focus();
      }
      checkOtpCompleteness();
    });

    field.addEventListener('keydown', (e) => {
      if (e.key === 'Backspace' && field.value.length === 0 && index > 0) {
        otpDigitFields[index - 1].focus();
      }
    });
  });

  function checkOtpCompleteness() {
    const complete = otpDigits.every(digit => digit.length === 1);
    if (complete) {
      registerSubmitBtn.classList.remove('disabled');
      registerSubmitBtn.disabled = false;
    } else {
      registerSubmitBtn.classList.add('disabled');
      registerSubmitBtn.disabled = true;
    }
  }

  registerForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const enteredOtp = otpDigits.join('');
    const password = registerPasswordInput.value;
    const phone = registerPhoneInput.value;

    if (enteredOtp !== generatedOtp) {
      showToast("Incorrect OTP code. Please try again.", "error");
      return;
    }

    if (password.length < 6) {
      showToast("Password must be at least 6 characters.", "error");
      return;
    }

    registeredUsers[phone] = password;
    currentUserPhone = phone;
    walletBalance = 1000.00;
    updateWalletUI();

    showToast("Registration successful! Welcome to Nirvanaa Go.", "success");
    showScreen(gameScreen);
    
    registerForm.reset();
    registerPhoneInput.disabled = false;
    sendOtpBtn.disabled = false;
    sendOtpBtn.textContent = "Send OTP";
    otpGroup.classList.add('hidden');
    otpDigits = ['', '', '', ''];
    registerSubmitBtn.classList.add('disabled');
    registerSubmitBtn.disabled = true;
  });

  loginForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const phone = loginPhoneInput.value;
    const password = loginPasswordInput.value;

    if (registeredUsers[phone] && registeredUsers[phone] === password) {
      currentUserPhone = phone;
      updateWalletUI();
      showToast("Logged in securely.", "success");
      showScreen(gameScreen);
      loginForm.reset();
    } else if (phone === '9876543210' && password === 'password123') {
      currentUserPhone = phone;
      updateWalletUI();
      showToast("Logged in securely (Seed Account).", "success");
      showScreen(gameScreen);
      loginForm.reset();
    } else {
      if (phone.length === 10 && !isNaN(parseInt(phone))) {
        registeredUsers[phone] = password;
        currentUserPhone = phone;
        showToast("Auto-registered simulated account successfully!", "success");
        showScreen(gameScreen);
        loginForm.reset();
      } else {
        showToast("Invalid credentials. Try Phone: 9876543210 & Pass: password123", "error");
      }
    }
  });

  logoutBtn.addEventListener('click', () => {
    currentUserPhone = '';
    showToast("Logged out successfully.", "success");
    showScreen(authScreen);
  });
}

// ==================== RECHARGE PORTAL & UPI GATEWAY ====================
function setupRechargePortal() {
  goToRechargeBtn.addEventListener('click', () => {
    showScreen(rechargeScreen);
    rechargeStep1.classList.remove('hidden');
    rechargeStep2.classList.add('hidden');
  });

  backToGameBtn1.addEventListener('click', () => {
    showScreen(gameScreen);
  });

  document.querySelectorAll('.preset-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      document.querySelectorAll('.preset-chip').forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      rechargeAmountInput.value = chip.dataset.amount;
    });
  });

  rechargeAmountInput.addEventListener('input', () => {
    document.querySelectorAll('.preset-chip').forEach(c => c.classList.remove('active'));
  });

  document.querySelectorAll('.upi-method-card').forEach(card => {
    card.addEventListener('click', () => {
      document.querySelectorAll('.upi-method-card').forEach(c => c.classList.remove('active'));
      card.classList.add('active');
    });
  });

  generateUpiBtn.addEventListener('click', () => {
    const amount = parseFloat(rechargeAmountInput.value);
    if (isNaN(amount) || amount < 50 || amount > 50000) {
      showToast("Please enter an amount between ₹50 and ₹50,000.", "error");
      return;
    }

    const activeMethod = document.querySelector('.upi-method-card.active').dataset.method;
    const upiMerchantId = 'nirvanaa.pay@bhim';
    const merchantName = 'Nirvanaa Go Gateway';

    displayPayAmount.textContent = amount.toFixed(2);
    const upiUri = `upi://pay?pa=${upiMerchantId}&pn=${encodeURIComponent(merchantName)}&am=${amount.toFixed(2)}&cu=INR&tn=NirvanaaGo`;
    upiDeepLink.href = upiUri;

    rechargeStep1.classList.add('hidden');
    rechargeStep2.classList.remove('hidden');
    showToast(`Generating ${activeMethod.toUpperCase()} request...`, 'success');
  });

  simulatePaymentSuccessBtn.addEventListener('click', () => {
    const amount = parseFloat(rechargeAmountInput.value);
    walletBalance += amount;
    updateWalletUI();

    // Log recharge transaction
    transactionLedger.push({
      id: 'TX' + Math.floor(100000 + Math.random() * 900000),
      type: 'deposit',
      phone: currentUserPhone || '9876543210',
      amount: amount,
      status: 'success',
      timestamp: new Date().toLocaleTimeString()
    });
    
    showToast(`Recharge of ₹${amount.toFixed(2)} completed successfully!`, 'success');
    
    setTimeout(() => {
      showScreen(gameScreen);
      rechargeStep1.classList.remove('hidden');
      rechargeStep2.classList.add('hidden');
    }, 2000);
  });
}

// ==================== WITHDRAW MONEY FUNCTIONALITIES ====================
function setupWithdrawalPortal() {
  goToWithdrawBtn.addEventListener('click', () => {
    showScreen(withdrawScreen);
    withdrawForm.reset();
  });

  backToGameBtn2.addEventListener('click', () => {
    showScreen(gameScreen);
  });

  withdrawForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const amount = parseFloat(withdrawAmountInput.value);

    if (isNaN(amount) || amount < 200) {
      showToast("Minimum withdrawal amount is ₹200.00", "error");
      return;
    }

    if (amount > walletBalance) {
      showToast("Insufficient balance for this withdrawal.", "error");
      return;
    }

    // Deduct balance
    walletBalance -= amount;
    updateWalletUI();

    // Log transaction request
    transactionLedger.push({
      id: 'TX' + Math.floor(100000 + Math.random() * 900000),
      type: 'withdraw',
      phone: currentUserPhone || '9876543210',
      amount: amount,
      bank: withdrawBankName.value,
      account: withdrawAccountNum.value.slice(-4), // mask digits
      holder: withdrawHolderName.value,
      status: 'pending',
      timestamp: new Date().toLocaleTimeString()
    });

    showToast(`Withdrawal request for ₹${amount.toFixed(2)} submitted. Processing...`, 'success');
    
    setTimeout(() => {
      showScreen(gameScreen);
    }, 2000);
  });
}

// ==================== ADMIN PANEL CONTROL CENTER ====================
function setupAdminDashboard() {
  openAdminBtn.addEventListener('click', () => {
    showScreen(adminScreen);
    renderAdminBets();
    renderAdminLedger();
  });

  backToGameBtn3.addEventListener('click', () => {
    showScreen(gameScreen);
  });

  // Admin Tab Toggles
  tabAdminControl.addEventListener('click', () => {
    toggleAdminTabs(tabAdminControl, adminStepControl);
  });

  tabAdminBets.addEventListener('click', () => {
    toggleAdminTabs(tabAdminBets, adminStepBets);
    renderAdminBets();
  });

  tabAdminLedger.addEventListener('click', () => {
    toggleAdminTabs(tabAdminLedger, adminStepLedger);
    renderAdminLedger();
  });

  function toggleAdminTabs(activeTab, activeStep) {
    document.querySelectorAll('.admin-tab-btn').forEach(btn => btn.classList.remove('active'));
    document.querySelectorAll('.admin-sub-step').forEach(step => step.classList.add('hidden'));
    activeTab.classList.add('active');
    activeStep.classList.remove('hidden');
  }

  // Rig Result override buttons
  document.querySelectorAll('.admin-rig-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const number = parseInt(btn.dataset.number);
      riggedNumber = number;
      
      resetAdminRigButtons();
      btn.classList.add('active');
      overrideStatusBar.innerHTML = `Current override state: <strong style="color: #ef4444; text-shadow: 0 0 10px rgba(244,63,94,0.4)">FORCE NUMBER ${number} (WINNER)</strong>`;
      showToast(`Rigged winner configured: Number ${number}`, 'success');
    });
  });

  clearOverrideBtn.addEventListener('click', () => {
    riggedNumber = null;
    resetAdminRigButtons();
    overrideStatusBar.innerHTML = `Current override state: <strong style="color: var(--teal-accent);">RANDOM LOGIC (AUTO)</strong>`;
    showToast("Override cleared. System reverted to normal logic.", "success");
  });

  // Helper to clear admin buttons styling
  function resetAdminRigButtons() {
    document.querySelectorAll('.admin-rig-btn').forEach(b => b.classList.remove('active'));
  }

  // Render Live session bets for Admin view
  function renderAdminBets() {
    adminBetsList.innerHTML = '';
    
    // Filter pending bets of active period
    const currentPeriod = getPeriodId(new Date());
    const currentBets = activeBets.filter(b => b.period_id === currentPeriod);

    if (currentBets.length === 0) {
      adminBetsList.innerHTML = '<div class="empty-state">No live bets placed in this round.</div>';
      return;
    }

    currentBets.forEach(bet => {
      const div = document.createElement('div');
      div.className = 'bet-item-card';
      div.style.borderColor = 'rgba(239, 68, 68, 0.2)';
      
      let badgeColor = 'number';
      if (bet.target === 'green') badgeColor = 'green';
      else if (bet.target === 'red') badgeColor = 'red';
      else if (bet.target === 'violet') badgeColor = 'violet';

      div.innerHTML = `
        <div class="bet-item-header">
          <span>User: <strong>${bet.phone || 'Guest'}</strong></span>
          <span>${bet.timestamp}</span>
        </div>
        <div class="bet-item-body">
          <span class="bet-target-badge ${badgeColor}">${bet.target}</span>
          <span class="bet-amount" style="color: #ef4444;">₹${bet.amount.toFixed(2)}</span>
        </div>
      `;
      adminBetsList.appendChild(div);
    });
  }

  // Render Ledger (Deposits & Withdrawals) for Admin approval
  function renderAdminLedger() {
    adminLedgerList.innerHTML = '';
    
    if (transactionLedger.length === 0) {
      adminLedgerList.innerHTML = '<div class="empty-state">No logs available in database ledger.</div>';
      return;
    }

    const reversedLedger = [...transactionLedger].reverse();
    reversedLedger.forEach(log => {
      const card = document.createElement('div');
      card.className = 'bet-item-card';
      
      let typeText = log.type === 'deposit' ? 'UPI RECHARGE' : 'BANK WITHDRAWAL';
      let typeColor = log.type === 'deposit' ? 'var(--green-solid)' : 'var(--violet-solid)';
      let statusStyle = log.status === 'success' || log.status === 'approved' ? 'color: var(--green-solid); font-weight: 800;' : 'color: var(--text-muted);';
      if (log.status === 'pending') statusStyle = 'color: var(--teal-accent); font-weight: 800;';
      if (log.status === 'rejected') statusStyle = 'color: var(--red-solid);';

      let detailsHtml = '';
      if (log.type === 'withdraw') {
        detailsHtml = `
          <div style="font-size: 11px; color: var(--text-muted); margin-top: 4px;">
            Bank: ${log.bank} | Acc Ends: ****${log.account} | Holder: ${log.holder}
          </div>
        `;
      }

      let actionsHtml = '';
      if (log.type === 'withdraw' && log.status === 'pending') {
        actionsHtml = `
          <div class="admin-action-btn-row">
            <button class="admin-row-btn approve" data-txid="${log.id}">Approve</button>
            <button class="admin-row-btn reject" data-txid="${log.id}">Reject</button>
          </div>
        `;
      }

      card.innerHTML = `
        <div class="bet-item-header">
          <span style="color: ${typeColor}; font-weight: 800;">${typeText}</span>
          <span>${log.timestamp}</span>
        </div>
        <div class="bet-item-body" style="padding-top: 4px;">
          <span>User: <strong>${log.phone}</strong></span>
          <span class="bet-amount">Amount: ₹${log.amount.toFixed(2)}</span>
        </div>
        ${detailsHtml}
        <div class="bet-item-footer" style="margin-top: 8px;">
          <span>Status: <strong style="${statusStyle}">${log.status.toUpperCase()}</strong></span>
          <span>ID: ${log.id}</span>
        </div>
        ${actionsHtml}
      `;
      adminLedgerList.appendChild(card);
    });

    // Attach click listeners to approve/reject buttons
    document.querySelectorAll('.admin-row-btn.approve').forEach(btn => {
      btn.addEventListener('click', () => {
        const txId = btn.dataset.txid;
        approveWithdrawal(txId);
      });
    });

    document.querySelectorAll('.admin-row-btn.reject').forEach(btn => {
      btn.addEventListener('click', () => {
        const txId = btn.dataset.txid;
        rejectWithdrawal(txId);
      });
    });
  }

  // Admin approves bank payout
  function approveWithdrawal(txId) {
    const tx = transactionLedger.find(t => t.id === txId);
    if (tx) {
      tx.status = 'approved';
      showToast(`Transaction ${txId} approved. Cash debited successfully.`, 'success');
      renderAdminLedger();
    }
  }

  // Admin rejects withdrawal and refunds user balance
  function rejectWithdrawal(txId) {
    const tx = transactionLedger.find(t => t.id === txId);
    if (tx) {
      tx.status = 'rejected';
      
      // Refund user balance
      walletBalance += tx.amount;
      updateWalletUI();
      
      showToast(`Transaction ${txId} rejected. ₹${tx.amount} refunded back to user wallet.`, 'success');
      renderAdminLedger();
    }
  }
}

// Event Listeners Configuration
function setupEventListeners() {
  // Color Bets
  document.querySelectorAll('.bet-btn-color').forEach(btn => {
    btn.addEventListener('click', () => {
      openBetSheet(btn.dataset.target, 'color');
    });
  });

  // Number Bets
  document.querySelectorAll('.number-ball').forEach(btn => {
    btn.addEventListener('click', () => {
      openBetSheet(btn.dataset.target, 'number');
    });
  });

  // Sheet Preset Buttons
  document.querySelectorAll('.preset-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.preset-btn').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      selectedPresetAmount = parseInt(btn.dataset.value);
      customAmountInputEl.value = selectedPresetAmount;
      updateTotalBetAmountUI();
    });
  });

  customAmountInputEl.addEventListener('input', () => {
    document.querySelectorAll('.preset-btn').forEach(p => p.classList.remove('active'));
    updateTotalBetAmountUI();
  });

  closeSheetBtnEl.addEventListener('click', closeBetSheet);
  betSheetOverlayEl.addEventListener('click', (e) => {
    if (e.target === betSheetOverlayEl) closeBetSheet();
  });

  // Confirm Bet Process
  confirmBetBtnEl.addEventListener('click', () => {
    const amount = parseFloat(customAmountInputEl.value);
    if (isNaN(amount) || amount <= 0) {
      showToast("Please enter a valid bet amount.", "error");
      return;
    }
    if (amount > walletBalance) {
      showToast("Insufficient balance. Please recharge your wallet.", "error");
      return;
    }

    const currentPeriod = getPeriodId(new Date());

    // Deduct Balance
    walletBalance -= amount;
    updateWalletUI();

    // Register Bet
    const timeNow = new Date();
    const timestampStr = `${String(timeNow.getHours()).padStart(2, '0')}:${String(timeNow.getMinutes()).padStart(2, '0')}:${String(timeNow.getSeconds()).padStart(2, '0')}`;
    
    activeBets.push({
      period_id: currentPeriod,
      target: currentBetTarget,
      type: currentBetType,
      amount: amount,
      phone: currentUserPhone || '9876543210',
      status: 'pending',
      payout: 0,
      timestamp: timestampStr
    });

    renderMyBets();
    closeBetSheet();
    showToast(`Bet placed successfully on ${currentBetTarget.toUpperCase()}!`, 'success');
  });

  // History Tab Toggles
  btnGameHistory.addEventListener('click', () => {
    btnGameHistory.classList.add('active');
    btnMyBets.classList.remove('active');
    gameHistoryContent.classList.remove('hidden');
    myBetsContent.classList.add('hidden');
  });

  btnMyBets.addEventListener('click', () => {
    btnMyBets.classList.add('active');
    btnGameHistory.classList.remove('active');
    myBetsContent.classList.remove('hidden');
    gameHistoryContent.classList.add('hidden');
    renderMyBets();
  });

  // Close Celebration modal
  closeCelebrationBtn.addEventListener('click', () => {
    celebrationOverlay.classList.remove('active');
  });

  // How to play simulated overlay
  document.getElementById('howToPlayBtn').addEventListener('click', () => {
    showToast("Green (1,3,7,9) = 2x | Red (2,4,6,8) = 2x | Violet (0,5) = 4.5x | Exact Number = 9x!", "success");
  });
}

// Start Game Loop
function init() {
  initHistory();
  setupAuthentication();
  setupRechargePortal();
  setupWithdrawalPortal();
  setupAdminDashboard();
  setupEventListeners();
  updateWalletUI();
  
  // Real-time ticking every second
  tickTimer();
  setInterval(tickTimer, 1000);
}

// Launch
window.onload = init;
