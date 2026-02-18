# HAIL LAST PLAY UI (Ready-to-run scaffold)

## Quick start
```bash
cd ui
npm install
npm run dev
```

Open: http://localhost:3000

## Required setup
1. Replace `idl/hail_last_play.json` with your generated Anchor IDL.
2. Set RPC endpoint (optional):
```bash
export NEXT_PUBLIC_SOLANA_RPC=https://api.mainnet-beta.solana.com
```
3. Use Phantom wallet in browser.

## Included
- Wallet adapter provider + connect button
- Play panel (SHORT/DEEP)
- HAIL MARY panel (enter + claim wiring)
- Stats panel (burn/main/weekly)
- Program client + PDA derivations
- Basic polling every 12s

## Notes
- This is a production-oriented scaffold, but you still need final IDL + event feed + final winner/round read wiring in page state.
- If program instruction/account names differ in IDL casing, update `lib/hailClient.ts` and hooks accordingly.
