# SATURDAY NIGHT SANITY CHECKLIST REPORT
**Date:** 2026-02-27  
**Status:** AWAITING JWT

---

## ✅ COMPLETED (Code Ready)

### 1. 10-Second Timeout Implemented
**File:** `moongate.js`  
**Change:** `timeout: 10000` (was 30000)  
**Error handling:** Returns "⏱️ API timeout — try again" instead of stack trace

### 2. Network Error Handling
- Timeout errors → "⏱️ API timeout — try again"
- Network failures → "🔌 Network error — check connection"
- API errors → Raw status code + body (not swallowed)

### 3. Swap Request Body Format (Confirmed)
```json
{
  "inputToken": {
    "mint": "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
    "decimals": "6",
    "symbol": "USDC"
  },
  "outputToken": {
    "mint": "So11111111111111111111111111111111111111112",
    "decimals": "9",
    "symbol": "SOL"
  },
  "inputAmount": 1,
  "slippagePercentage": 100,
  "userWallet": "[from JWT]",
  "password": "",
  "transactionSpeed": "normal"
}
```

### 4. Decimals Source (Confirmed)
- **NOT hardcoded**
- Fetched dynamically from `/api/tokens/search` endpoint
- Stored as string ( `"6"` not `6` ) per Amen's implementation

---

## ⏳ PENDING (Need Your JWT)

### API Connectivity Tests
Current status with placeholder JWT:
- ❌ Balance endpoint: 401 Unauthorized
- ❌ Token search: 500 Error
- ❌ Token info: 500 Error

**Expected after JWT added:** All should return 200 with your actual data.

---

## 🧪 $1 TEST SWAP PROCEDURE

**CRITICAL: Do this Sunday morning BEFORE the demo**

### Step 1: Configure Environment
```bash
cd /home/praneet/.openclaw/workspace/moongate-telegram-bot
nano .env

# Add your full JWT:
MOONGATE_JWT=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

### Step 2: Run Sanity Check
```bash
node sanity-check.js
```
Confirm all 6 checks pass.

### Step 3: Manual $1 Test Swap
Create test script:
```javascript
const { executeSwap, searchToken } = require('./moongate');

async function testSwap() {
  // Resolve tokens
  const usdcSearch = await searchToken('USDC');
  const solSearch = await searchToken('SOL');
  
  const usdc = usdcSearch.data.data.tokens[0];
  const sol = solSearch.data.data.tokens[0];
  
  // Execute $1 swap
  const result = await executeSwap({
    inputMint: usdc.address,
    inputDecimals: usdc.decimals,
    inputSymbol: 'USDC',
    outputMint: sol.address,
    outputDecimals: sol.decimals,
    outputSymbol: 'SOL',
    inputAmount: 1.0,
    slippagePercentage: 100,
    transactionSpeed: 'normal'
  });
  
  if (result.success) {
    console.log('✅ Swap successful!');
    console.log('Signature:', result.data.signature);
    console.log('Check: https://solscan.io/tx/' + result.data.signature);
  } else {
    console.log('❌ Swap failed:', result.error);
  }
}

testSwap();
```

### Step 4: Verify on Solscan
- Copy the signature from output
- Go to: `https://solscan.io/tx/<SIGNATURE>`
- Confirm:
  - Transaction exists
  - Input: ~1 USDC
  - Output: SOL (amount varies by price)
  - Status: Success

### Step 5: Confirm Balance Changed
```bash
node -e "
const { getWalletPortfolio } = require('./moongate');
getWalletPortfolio().then(r => {
  if (r.success) {
    console.log('New balances:');
    const tokens = r.data.tokens || [];
    const usdc = tokens.find(t => t.symbol?.toUpperCase() === 'USDC');
    const sol = tokens.find(t => t.symbol?.toUpperCase() === 'SOL');
    if (usdc) console.log('USDC:', usdc.balance);
    if (sol) console.log('SOL:', sol.balance);
  }
});
"
```

**If $1 works:** ✅ Ready for demo  
**If $1 fails:** Debug BEFORE trying larger amounts

---

## 📋 SUNDAY DEMO FLOW (2-3 minutes)

### Opening
"This is a Telegram bot that trades Solana tokens directly through Moongate's API."

### Demo Steps
1. **Show balance:** `moongate balance`
   - "Here's my current portfolio"
   - Shows SOL, USDC, top holdings

2. **Analyze token:** `moongate token BONK`
   - "Before I ape, I check the risk"
   - Shows price, mcap, risk flags
   - RISK: LOW/MED/HIGH

3. **Execute swap:** `moongate swap 5 USDC -> BONK`
   - Shows preview with confirmation buttons
   - Risk check (blocks HIGH risk unless --force)
   - Click "✅ Confirm Swap"
   - Shows transaction signature

4. **Verify:** Open solscan.io/tx/<signature>
   - "Real transaction on-chain"

5. **Updated balance:** `moongate balance`
   - "Updated portfolio"

---

## 🔒 SECURITY CHECKLIST

- ✅ JWT redacted in logs
- ✅ Audit log at `moongate_audit.log` (JSONL format)
- ✅ Only your Telegram ID (5788081138) can use bot
- ✅ $200 max enforced on all swaps
- ✅ 10-second timeout on all API calls
- ✅ User-friendly error messages (no stack traces)

---

## 🚨 FEATURE FREEZE

**No code changes after Saturday night.**

Current state:
- All 3 commands implemented
- Timeout handling added
- Error handling in place
- Security restrictions active

**Sunday = Test only. No new features.**

---

## 📞 EMERGENCY CONTACTS

If something breaks Sunday morning:
1. Check `moongate_audit.log` for raw error
2. Verify JWT not expired (check `exp` claim)
3. Test API directly with curl (see SETUP.md)
4. Restart bot: `npm start`

---

## SUMMARY

| Item | Status |
|------|--------|
| Code complete | ✅ |
| 10s timeout | ✅ |
| Error handling | ✅ |
| Decimals from API | ✅ |
| Swap body format | ✅ |
| JWT configured | ⏳ Waiting for you |
| $1 test swap | ⏳ Do Sunday AM |
| Solscan verification | ⏳ Do Sunday AM |

**Ready for Sunday demo — pending your JWT and $1 test.**
