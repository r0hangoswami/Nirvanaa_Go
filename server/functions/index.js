/**
 * Firebase Cloud Functions v2 for Colour Trading/WinGo Game
 * 
 * Includes the secure `placeBet` callable function.
 */

const { onCall, HttpsError } = require("firebase-functions/v2/https");
const admin = require("firebase-admin");

if (admin.apps.length === 0) {
  admin.initializeApp();
}

const db = admin.firestore();

/**
 * placeBet (Callable HTTPS Function)
 * 
 * Securely places a bet by validating user authentication, verifying the active game state
 * (blocking bets during lock-time), validating wallet balance, deducting funds, and writing
 * the bet document atomically in a transaction.
 */
exports.placeBet = onCall(async (request) => {
  // 1. Authenticate user
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "User must be logged in to place a bet.");
  }

  const uid = request.auth.uid;
  const { period_id, bet_target, amount } = request.data;

  // 2. Validate input variables
  if (!period_id || typeof period_id !== "string") {
    throw new HttpsError("invalid-argument", "Missing or invalid period_id.");
  }

  if (typeof amount !== "number" || amount <= 0) {
    throw new HttpsError("invalid-argument", "Bet amount must be a positive number.");
  }

  // Determine bet type based on target
  let betType = "";
  const validColors = ["red", "green", "violet"];
  const numVal = parseInt(bet_target);
  
  if (validColors.includes(bet_target)) {
    betType = "color";
  } else if (!isNaN(numVal) && numVal >= 0 && numVal <= 9) {
    betType = "number";
  } else {
    throw new HttpsError("invalid-argument", "bet_target must be red, green, violet, or a number 0-9.");
  }

  // Reference paths
  const userRef = db.collection("users").doc(uid);
  const stateRef = db.collection("game_state").doc("current");
  const betRef = db.collection("bets").doc(); // Auto ID

  // 3. Execute database transaction
  try {
    const result = await db.runTransaction(async (transaction) => {
      // a. Read user profile and balance
      const userSnap = await transaction.get(userRef);
      if (!userSnap.exists) {
        throw new HttpsError("not-found", "User profile not found in database.");
      }
      
      const balance = userSnap.data().wallet_balance || 0;
      if (balance < amount) {
        throw new HttpsError("failed-precondition", "Insufficient wallet balance.");
      }

      // b. Read active game round status
      const stateSnap = await transaction.get(stateRef);
      if (!stateSnap.exists) {
        throw new HttpsError("failed-precondition", "Game state is not initialized.");
      }

      const gameState = stateSnap.data();
      
      // c. Verify period matches active round
      if (gameState.period_id !== period_id) {
        throw new HttpsError("failed-precondition", "Bet period has expired or is invalid.");
      }

      // d. Verify round is not locked
      if (gameState.status !== "betting") {
        throw new HttpsError("failed-precondition", "Betting is currently locked for this round.");
      }

      // e. Double-check timestamp offset to protect against lag/clocks
      const now = admin.firestore.Timestamp.now();
      if (gameState.lockTime && now.toMillis() >= gameState.lockTime.toMillis()) {
        throw new HttpsError("failed-precondition", "Betting window has closed (5s lock buffer).");
      }

      // f. Update state: Deduct amount from user wallet balance
      const newBalance = balance - amount;
      transaction.update(userRef, { wallet_balance: newBalance });

      // g. Create bet document
      const betData = {
        bet_id: betRef.id,
        uid: uid,
        period_id: period_id,
        bet_target: bet_target,
        bet_type: betType,
        amount: amount,
        status: "pending",
        payout: 0,
        timestamp: admin.firestore.FieldValue.serverTimestamp()
      };
      
      transaction.set(betRef, betData);

      return {
        success: true,
        bet_id: betRef.id,
        remaining_balance: newBalance
      };
    });

    return result;

  } catch (error) {
    console.error(`[placeBet Error] UID: ${uid} | ${error.message}`);
    // If it is already an HTTPS Error, pass it along
    if (error instanceof HttpsError) {
      throw error;
    }
    // Otherwise wrap it in a generic internal error
    throw new HttpsError("internal", error.message || "Failed to place bet.");
  }
});
