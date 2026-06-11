# Colour Trading / WinGo Architecture & Integration Guide

This repository contains the architecture, server-side game engine, security rules, and Flutter client integration for a real-time 1-Minute **Colour Trading (WinGo)** prediction game using Firebase and Node.js.

## Directory Structure
- [`server/game-daemon.js`](file:///c:/Users/Rohan%20Goawami/Downloads/New%20project%20with%20antigravity%20#%20VIBECODING/server/game-daemon.js) - Node.js game loop daemon that handles time alignment, locking, random result generation, and bet payouts.
- [`server/functions/index.js`](file:///c:/Users/Rohan%20Goawami/Downloads/New%20project%20with%20antigravity%20#%20VIBECODING/server/functions/index.js) - Secure Firebase Cloud Functions (Callable API) for validating and placing bets.
- [`firebase/firestore.rules`](file:///c:/Users/Rohan%20Goawami/Downloads/New%20project%20with%20antigravity%20#%20VIBECODING/firebase/firestore.rules) - Firestore security rules enforcing user data privacy and preventing unauthorized state changes.
- [`flutter/wingo_game_service.dart`](file:///c:/Users/Rohan%20Goawami/Downloads/New%20project%20with%20antigravity%20#%20VIBECODING/flutter/wingo_game_service.dart) - Flutter game service using streams for zero-write, clock-synchronized countdown timer.
- [`flutter/wingo_game_screen.dart`](file:///c:/Users/Rohan%20Goawami/Downloads/New%20project%20with%20antigravity%20#%20VIBECODING/flutter/wingo_game_screen.dart) - Beautiful Flutter Game UI mimicking the premium layout with glassmorphic buttons, colorful number indicators, and a clean result history panel.

---

## 1. Firebase Firestore Database Schema

### `users` (Collection)
- **Path:** `/users/{uid}`
- **Description:** Stores user profile and wallet balances.
```json
{
  "uid": "USER_ID_12345",
  "wallet_balance": 10000.00,
  "createdAt": "2026-06-11T12:00:00Z"
}
```

### `game_rounds` (Collection)
- **Path:** `/game_rounds/{period_id}`
- **Description:** Historical record of completed game rounds.
- **Document ID:** `period_id` formatted as `YYYYMMDDHHMM` (e.g., `202606111028` for June 11, 2026, 10:28 UTC).
```json
{
  "period_id": "202606111028",
  "winning_number": 6,
  "winning_colors": ["red"],
  "status": "completed",
  "startTime": "2026-06-11T10:28:00.000Z",
  "lockTime": "2026-06-11T10:28:55.000Z",
  "endTime": "2026-06-11T10:29:00.000Z",
  "createdAt": "2026-06-11T10:29:00.050Z"
}
```

### `bets` (Collection)
- **Path:** `/bets/{bet_id}`
- **Description:** Tracks user bets, states, and payouts.
```json
{
  "bet_id": "AUTO_GENERATED_ID",
  "uid": "USER_ID_12345",
  "period_id": "202606111028",
  "bet_target": "red", 
  "bet_type": "color", 
  "amount": 100.00,
  "status": "won", 
  "payout": 200.00, 
  "timestamp": "2026-06-11T10:28:34.120Z"
}
```

### `game_state` (Collection)
- **Path:** `/game_state/current`
- **Description:** A singleton document that represents the current active round. Used by all Flutter clients to fetch the active period and coordinate countdown.
```json
{
  "period_id": "202606111029",
  "startTime": "2026-06-11T10:29:00.000Z",
  "lockTime": "2026-06-11T10:29:55.000Z",
  "endTime": "2026-06-11T10:30:00.000Z",
  "status": "betting" 
}
```

---

## 2. Standard WinGo Game Logic Rules

* **Numbers:** `0` to `9`
* **Red Numbers:** `2, 4, 6, 8`
* **Green Numbers:** `1, 3, 7, 9`
* **Violet/Purple Numbers:** `0, 5` (Split numbers: `0` is Red+Violet, `5` is Green+Violet)

### Payout Calculation Matrix:
| Bet Target | Winning Number Outcome | Payout Multiplier | Example (Bet $100) |
|---|---|---|---|
| **Exact Number (0-9)** | Exact number matches | **9x** | Payout: **$900** |
| **Violet** | `0` or `5` | **4.5x** | Payout: **$450** |
| **Red** | `2, 4, 6, 8` | **2x** | Payout: **$200** |
| **Red** | `0` (Red/Violet split) | **1.5x** | Payout: **$150** |
| **Green** | `1, 3, 7, 9` | **2x** | Payout: **$200** |
| **Green** | `5` (Green/Violet split) | **1.5x** | Payout: **$150** |
| **Any Lost Bet** | No match | **0x** | Payout: **$0** |

---

## 3. Highly Optimized Clock-Aligned Countdown Strategy

Instead of writing countdown seconds (`59`, `58`, `57`...) to Firestore every second—which is extremely expensive and latency-prone—we align the rounds to the **global UTC wall clock**.

1. **Start of Minute (`:00` second):** The server starts the round. `startTime = 10:28:00`, `lockTime = 10:28:55`, `endTime = 10:29:00`.
2. **Bet Locking (`:55` second):** The server sets status to `locked`.
3. **End of Minute (`:00` second):** The server resolves the completed round and immediately spins up the next round document.
4. **Client-side Timer:** The Flutter app fetches `current` state from `/game_state/current`. It gets the UTC offset from the Firebase Server Time. The app calculates remaining seconds locally:
   $$\text{remainingSeconds} = 55 - (\text{currentUtcSeconds} \bmod 60)$$
   This reduces the active writes for the countdown to **exactly 2 writes per minute** (1 to lock at `:55`, 1 to roll over at `:00`), saving over 95% of database costs!
