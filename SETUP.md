# 🌙 Moongate Telegram Bot — Setup & Run Guide

## Friday Night (JWT Extraction)

### Step 1: Get Your JWT from Moongate

1. Open browser → Go to **https://wallet.moongate.one**
2. Click **"Connect Wallet"** → Login with **Google** or **Apple**
3. After successful login, open **DevTools** (F12 or Cmd+Option+I)
4. Go to **Application** tab → **Local Storage** → **https://wallet.moongate.one**
5. Find the key named **`token`**
6. **Copy the value** (it's a long JWT string, starts with `eyJ...`)

### Step 2: Verify JWT Works (curl test)

```bash
# Test the balance endpoint
curl -X POST https://wallet.moongate.one/api2/wallet-portfolio \
  -H "Authorization: Bearer YOUR_JWT_HERE" \
  -H "x-platform: mcp" \
  -H "Content-Type: application/json" \
  -d '{}'
```

You should see a JSON response with your tokens.

### Step 3: Test Token Search

```bash
curl "https://wallet.moongate.one/api/tokens/search?q=SOL&limit=1&excludeScam=true&sortBy=circulatingMarketCap&sortDirection=desc&predefinedFilters=%5B%22BASE%22%2C%22SEARCH_QUALITY%22%5D" \
  -H "Authorization: Bearer YOUR_JWT_HERE" \
  -H "x-platform: mcp"
```

---

## Saturday (Bot Setup)

### Step 1: Get Telegram Bot Token

1. Message **@BotFather** on Telegram
2. Send `/newbot`
3. Follow prompts to create bot
4. **Copy the bot token** (looks like: `123456789:ABCdefGHIjklMNOpqrsTUVwxyz`)

### Step 2: Configure Environment

```bash
cd /home/praneet/.openclaw/workspace/moongate-telegram-bot

# Edit .env file
nano .env
```

Update these values:
```
TELEGRAM_BOT_TOKEN=your_actual_bot_token_here
MOONGATE_JWT=eyJhbGci...your_actual_jwt_here
ALLOWED_TELEGRAM_USER_ID=5788081138
```

### Step 3: Run the Bot

```bash
npm start
```

You should see:
```
🌙 Starting Moongate Telegram Bot...
Allowed user ID: 5788081138
JWT configured: true
```

---

## Sunday Morning (End-to-End Testing)

### Test Command 1: Balance

Message your bot:
```
moongate balance
```

Expected: Shows SOL balance, USDC balance, top tokens, total USD value

### Test Command 2: Token Analysis

```
moongate token BONK
```

Expected: Price, market cap, risk flags (mintable, freezable, etc.), RISK: LOW/MED/HIGH

### Test Command 3: Swap (Preview + Confirm)

```
moongate swap 5 USDC -> BONK
```

Expected:
1. Bot shows swap preview with risk check
2. Inline buttons: "✅ Confirm Swap" / "❌ Cancel"
3. Press Confirm → executes swap
4. Shows transaction signature

---

## File Structure

```
moongate-telegram-bot/
├── index.js              # Main bot (Telegram commands)
├── moongate.js           # Direct API client
├── audit.js              # Audit logging (JSONL)
├── swapCache.js          # Pending swap storage
├── test-api.js           # API test script
├── package.json
├── .env                  # Your secrets (gitignored)
├── .env.example          # Template
├── README.md             # Docs
└── moongate_audit.log    # Generated audit logs
```

---

## Security Notes

- ✅ Only your Telegram user ID can use the bot
- ✅ JWT never logged to console or audit
- ✅ All API calls audited to `moongate_audit.log`
- ✅ Raw errors surfaced (not swallowed)
- ✅ $200 max per swap enforced

---

## Troubleshooting

### "Access denied" error
- Your Telegram user ID must match `ALLOWED_TELEGRAM_USER_ID` in .env
- Check: Message @userinfobot to get your ID

### "MOONGATE_JWT not set" error
- The .env file is not being read
- Make sure you're running from the correct directory
- Try: `export MOONGATE_JWT=your_jwt_here && npm start`

### API returns 401 Unauthorized
- JWT expired (7-day lifetime)
- Re-extract fresh JWT from wallet.moongate.one

### Swap fails with error
- Check `moongate_audit.log` for raw error response
- Common issues: insufficient balance, no route found, high slippage

---

## Demo Flow for Sunday

1. **Show balance command** → "Here's my current portfolio"
2. **Show token analysis** → "Let me check if BONK is safe"
3. **Show swap preview** → "I want to swap 5 USDC for BONK"
4. **Click confirm** → Transaction executes, shows signature
5. **Show updated balance** → "Here's my new portfolio"

**Time estimate:** 2-3 minutes total demo

---

*Built for Sunday demo — direct Moongate API, no MCP server, clean HTTP calls.*
