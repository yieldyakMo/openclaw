# Cortana Agent Payments Starter

Minimal TypeScript backend for Pump Tokenized Agent payments using SOL (0.1 SOL per request).

## What this gives you

- `POST /invoice/create` builds an unsigned base64 Solana transaction
- `POST /invoice/verify` verifies payment server-side via `validateInvoicePayment`
- Safe defaults:
  - Solana Tracker RPC
  - Wrapped SOL mint
  - Price = `100000000` lamports (0.1 SOL)

## 1) Configure env

```bash
cp .env.example .env
```

Then set `AGENT_TOKEN_MINT_ADDRESS` after you mint your Cortana token on pump.fun.

## 2) Install + run

```bash
npm install
npm run dev
```

API starts on `http://localhost:8787` by default.

## 3) API usage

### Create invoice transaction

```bash
curl -X POST http://localhost:8787/invoice/create \
  -H 'content-type: application/json' \
  -d '{"userWallet":"<USER_WALLET_PUBKEY>"}'
```

Response includes:

- `transaction` (base64 unsigned tx)
- `invoice` `{ amount, memo, startTime, endTime }`

### Verify invoice payment

```bash
curl -X POST http://localhost:8787/invoice/verify \
  -H 'content-type: application/json' \
  -d '{
    "userWallet":"<USER_WALLET_PUBKEY>",
    "amount":100000000,
    "memo":123456789,
    "startTime":1700000000,
    "endTime":1700003600
  }'
```

Returns `{ "paid": true|false }`.

## Frontend (wallet adapter)

A minimal React + Vite wallet frontend is included in `web/`.

```bash
cd web
npm install
npm run dev
```

This runs at `http://localhost:5173` and proxies API calls to `http://localhost:8787`.

Frontend flow implemented:

1. Connect wallet (Phantom/Solflare)
2. Call `/invoice/create`
3. Sign + send transaction
4. Call `/invoice/verify`
5. Show success only when server confirms payment
