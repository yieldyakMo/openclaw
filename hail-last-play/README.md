# HAIL — THE LAST PLAY (MVP Scaffold)

Anchor program scaffold for:
- **Instant mode**: `SHORT` and `DEEP`
- **Weekly mode**: `HAIL MARY`

## Current MVP assumptions (locked from chat)
- Token: classic SPL (`Tokenkeg`)
- Burn: `33%`
- Pot funding: `67%`
- Instant pot protections:
  - Buffer lock: `20%`
  - Extra payout cap: `4%` of MainPot
- Weekly:
  - Payout pool: `60%` of WeeklyPot
  - Rollover: `40%`
  - Winners: `10`
  - Max entries per wallet/week: `5`
  - Per-wallet payout cap: `5%` of payout pool
  - Schedule target: Saturday 10:00 PM America/New_York (store/compare UTC on-chain)

## Program status
Implemented instruction skeletons and core state/econ flow:
- `initialize`, `set_config`
- `play_instant`, `resolve_instant`
- `enter_weekly`, `trigger_weekly_resolve`, `resolve_weekly`, `claim_weekly_prize`

### Important notes
- VRF callback signer gate is now enforced with `global_state.vrf_authority`.
- Weekly winner selection now derives deterministic winners from a candidate snapshot (`candidates: [Pubkey;64]`) + VRF seed in-program.
- Claim path remains fixed-index for **exact 10 winners** with duplicate/default-address rejection and claim bitmap protection.
- Remaining hardening step: bind candidate snapshot to a committed on-chain participant registry/root so candidate input cannot be curated off-chain.

## Build
```bash
cargo check
```

## One-command checks
```bash
npm run check:program
npm run check:ui
npm run check:all
```


### Current trust model for weekly winner list
- `resolve_weekly` currently accepts a winner list input but enforces:
  - VRF authority signer
  - no duplicates
  - no default pubkeys
  - fixed winner-index claim bitmap (double-claim resistant)
- Next step for full trust minimization: add an on-chain committed participant root (or bounded participant registry) and deterministic winner derivation from VRF seed + committed participant set.


## Weekly participant snapshot hardening
- Added on-chain `WeeklyParticipants` PDA (seeded by `week_id`) storing up to 64 unique participants.
- `enter_weekly` now appends participant addresses (unique) and respects lock state.
- `resolve_weekly` now derives winners from the committed on-chain participant snapshot (not arbitrary input winner list).
- Snapshot is locked at resolution to prevent post-close candidate tampering.
