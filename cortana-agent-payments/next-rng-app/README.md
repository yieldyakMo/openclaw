# Cortana Next.js RNG (Payment Gated)

Next.js app that requires a SOL payment before users can generate a random number (0-1000).

## Setup

```bash
cp .env.local.example .env.local
npm install
npm run dev
```

Open http://localhost:3000.

## Required env

- `SOLANA_RPC_URL`
- `NEXT_PUBLIC_SOLANA_RPC_URL`
- `AGENT_TOKEN_MINT_ADDRESS`
- `CURRENCY_MINT` (wSOL)
- `PRICE_LAMPORTS` (e.g. `100000000` for 0.1 SOL)

## Flow

1. Connect wallet
2. `POST /api/invoice/create`
3. Sign and send transaction in wallet
4. `POST /api/invoice/verify`
5. Only when verified, RNG button is unlocked

## Security

- Verification happens server-side via `validateInvoicePayment`
- Service unlock only after backend verification
