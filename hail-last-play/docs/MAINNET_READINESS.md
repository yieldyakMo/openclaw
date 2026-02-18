# $HAIL THE LAST PLAY — Mainnet Readiness Checklist

## Build & Tests
- [x] `cargo test` passed (program)
- [x] `anchor build` passed (program)
- [x] `ANCHOR_LOG=true anchor idl build` passed
- [x] `npm run build` passed (UI)

## Security & Invariants
- [x] Burn split math verified (burn + pot == stake) — unit tests
- [x] Instant win extra capped by min(desired, available, cap) — unit tests
- [x] Buffer protection (locked 20%) never spent — enforced by `calc_main_win_extra`
- [x] Weekly payout pool == 60% snapshot — unit tests
- [x] Per-wallet weekly cap enforced at claim — code review
- [x] No unchecked PDA account spoofing in resolve/claim paths — PDA constraints added

## Authority & Upgrade Safety
- [ ] `admin` is multisig
- [ ] `vrf_authority` is correct and protected
- [ ] Upgrade authority assigned to multisig
- [ ] Optional upgrade freeze milestone defined

## Operational Readiness
- [x] `docs/OPS_RUNBOOK.md` created
- [x] Monitoring starter created (see `docs/MONITORING.md`)
- [ ] Incident response flow defined and rehearsed

## Known Limitations
- [x] Documented warnings and non-blocking issues (`bigint` native binding fallback)

## Test Gaps (To Address Before Mainnet)
- [x] Integration tests for unauthorized VRF resolve attempts
- [x] Integration tests for claim invalid index and insufficient participants
- [x] Weekly participants locked path tested
- [ ] Weekly entry limit + wrong week integration tests
- [ ] Concurrent entry/resolve edge behavior under load

## Evidence
Fill in after running commands:
- `cargo test`: 11 tests passed (2026-02-18)
- `anchor build`: success (2026-02-18)
- `ANCHOR_LOG=true anchor idl build`: success (2026-02-18)
- `npm run build`: success with `bigint` native fallback warning (2026-02-18)
