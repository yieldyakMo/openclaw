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
Optional network guard (blocks actions on mismatch):
```bash
export NEXT_PUBLIC_EXPECTED_CLUSTER=mainnet-beta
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


## Real IDL wiring status
- UI now attempts live fetch of `weeklyRound` and `weeklyEntry` accounts.
- Current `idl/hail_last_play.json` is a placeholder and must be replaced with real generated IDL.

### Generate real IDL
From project root:
```bash
# requires Solana SBF toolchain (cargo-build-sbf)
anchor build
cp target/idl/hail_last_play.json ui/idl/hail_last_play.json
```

If `anchor build` fails with `no such command: build-sbf`, install Solana CLI/SBF toolchain first, then re-run.

## Build warnings status
- Fixed `pino-pretty` missing module warning by adding `pino-pretty` to devDependencies and removing the broad `@solana/wallet-adapter-wallets` export in favor of `@solana/wallet-adapter-phantom`.
- Fixed the Node `--localstorage-file` warning by installing a server-side localStorage shim for build-time rendering. Client behavior is unchanged.
- Remaining: `bigint: Failed to load bindings, pure JS will be used` from `bigint-buffer` native bindings. This is a performance-only native optional and safely falls back to pure JS.
- Optional mitigation for `bigint` warning: `npm rebuild bigint-buffer` (requires a working native build toolchain). If it still appears on your platform, it is safe to ignore.
