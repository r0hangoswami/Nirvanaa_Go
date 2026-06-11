/**
 * WinGo 1-Minute Continuous Game Loop Daemon
 * 
 * This daemon is designed to run continuously on a GCE instance, Cloud Run (CPU always allocated), or VPS.
 * It aligns with the UTC wall clock, updates Firestore states, generates results, and handles secure payouts.
 */

const admin = require("firebase-admin");

// Initialize Firebase Admin SDK.
// When running locally, set GOOGLE_APPLICATION_CREDENTIALS path to your service account JSON file.
if (admin.apps.length === 0) {
  admin.initializeApp();
}

const db = admin.firestore();

// Payout Multiplier Matrix
const NUMBER_MULTIPLIER = 9.0;
const VIOLET_MULTIPLIER = 4.5;
const COLOR_MULTIPLIER = 2.0;
const COLOR_SPLIT_MULTIPLIER = 1.5; // Red on 0, Green on 5

// Helper function to format Date into YYYYMMDDHHMM period ID (UTC)
function getPeriodId(date) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const mm = String(date.getUTCMinutes()).padStart(2, '0');
  return `${y}${m}${d}${hh}${mm}`;
}

// Map numbers (0-9) to winning colors
function getColorsForNumber(num) {
  if (num === 0) return ["red", "violet"];
  if (num === 5) return ["green", "violet"];
  if (num % 2 === 0) return ["red"];
  return ["green"];
}

// Core tick handler executed every 1 second
async function handleGameTick() {
  const now = new Date();
  const seconds = now.getUTCSeconds();
  
  const currentPeriod = getPeriodId(now);
  
  // Calculate starts/ends for the current minute
  const startTime = new Date(now.getTime() - seconds * 1000); // Start of minute
  const lockTime = new Date(startTime.getTime() + 55000);     // 55 seconds in
  const endTime = new Date(startTime.getTime() + 60000);      // 60 seconds in (next minute)

  try {
    // 1. BEETTING LOCK PHASE (At second 55)
    if (seconds >= 55) {
      const stateRef = db.collection("game_state").doc("current");
      const snap = await stateRef.get();
      if (snap.exists && snap.data().status === "betting") {
        console.log(`[Timer] Locking bets for period: ${currentPeriod}`);
        await stateRef.update({ 
          status: "locked",
          lockTime: admin.firestore.Timestamp.fromDate(lockTime),
          endTime: admin.firestore.Timestamp.fromDate(endTime)
        });
      }
    }

    // 2. RESOLVE & ROLL OVER PHASE (At second 00, or if we catch up)
    if (seconds < 5) {
      // Calculate previous minute's period ID
      const prevDate = new Date(now.getTime() - 60000);
      const prevPeriod = getPeriodId(prevDate);

      // Check if previous period has already been processed
      const roundDoc = await db.collection("game_rounds").doc(prevPeriod).get();
      if (!roundDoc.exists) {
        console.log(`[Timer] Resolving missed/completed period: ${prevPeriod}`);
        await resolveRound(prevPeriod, prevDate);
      }

      // Ensure game_state is set to the new active period
      const stateRef = db.collection("game_state").doc("current");
      const snap = await stateRef.get();
      if (!snap.exists || snap.data().period_id !== currentPeriod) {
        console.log(`[Timer] Setting new period: ${currentPeriod}`);
        await stateRef.set({
          period_id: currentPeriod,
          startTime: admin.firestore.Timestamp.fromDate(startTime),
          lockTime: admin.firestore.Timestamp.fromDate(lockTime),
          endTime: admin.firestore.Timestamp.fromDate(endTime),
          status: "betting"
        });
      }
    }
  } catch (error) {
    console.error(`[Error in Loop] ${error.message}`, error);
  }
}

// Function to resolve a round: Generates winning number, processes payouts
async function resolveRound(periodId, periodDate) {
  const roundRef = db.collection("game_rounds").doc(periodId);

  // Generate winning number: Random 0-9
  const winningNumber = Math.floor(Math.random() * 10);
  const winningColors = getColorsForNumber(winningNumber);

  console.log(`[Resolution] Period: ${periodId} | Winner: ${winningNumber} (${winningColors.join("+")})`);

  // Start processing bets for this period in chunks to avoid Firestore write limit (500 docs/batch)
  const betsQuery = db.collection("bets")
    .where("period_id", "==", periodId)
    .where("status", "==", "pending");

  const snapshot = await betsQuery.get();
  console.log(`[Resolution] Processing ${snapshot.size} bets for period ${periodId}`);

  let batch = db.batch();
  let batchCount = 0;
  
  for (const doc of snapshot.docs) {
    const bet = doc.data();
    const betRef = doc.ref;
    const userRef = db.collection("users").doc(bet.uid);

    let isWin = false;
    let multiplier = 0;

    if (bet.bet_type === "number") {
      // Exact number bet
      if (parseInt(bet.bet_target) === winningNumber) {
        isWin = true;
        multiplier = NUMBER_MULTIPLIER;
      }
    } else if (bet.bet_type === "color") {
      // Color bet (red, green, violet)
      if (winningColors.includes(bet.bet_target)) {
        isWin = true;
        if (bet.bet_target === "violet") {
          multiplier = VIOLET_MULTIPLIER;
        } else if (winningNumber === 0 || winningNumber === 5) {
          // Half win for red on 0 or green on 5
          multiplier = COLOR_SPLIT_MULTIPLIER;
        } else {
          multiplier = COLOR_MULTIPLIER;
        }
      }
    }

    const payout = isWin ? bet.amount * multiplier : 0;
    
    // Update the bet document
    batch.update(betRef, {
      status: isWin ? "won" : "lost",
      payout: payout
    });

    // If they won, credit back their balance
    if (isWin && payout > 0) {
      batch.update(userRef, {
        wallet_balance: admin.firestore.FieldValue.increment(payout)
      });
    }

    batchCount += isWin ? 2 : 1; // 2 writes if won, 1 write if lost

    // Execute batch when it reaches limit (approx 400 for safety)
    if (batchCount >= 400) {
      await batch.commit();
      batch = db.batch();
      batchCount = 0;
    }
  }

  // Commit remaining bets in batch
  if (batchCount > 0) {
    await batch.commit();
  }

  // Create the final game round archive
  const startTime = new Date(periodDate.getTime());
  const lockTime = new Date(startTime.getTime() + 55000);
  const endTime = new Date(startTime.getTime() + 60000);

  await roundRef.set({
    period_id: periodId,
    winning_number: winningNumber,
    winning_colors: winningColors,
    status: "completed",
    startTime: admin.firestore.Timestamp.fromDate(startTime),
    lockTime: admin.firestore.Timestamp.fromDate(lockTime),
    endTime: admin.firestore.Timestamp.fromDate(endTime),
    createdAt: admin.firestore.FieldValue.serverTimestamp()
  });

  console.log(`[Resolution] Completed processing for period: ${periodId}`);
}

// Daemon main function - Self-correcting clock ticker
function startDaemon() {
  console.log("WinGo Game Daemon started. Watching clock ticks...");
  
  // Ticks every second, executes main handler
  setInterval(() => {
    handleGameTick();
  }, 1000);
}

startDaemon();
