# $HAIL THE LAST PLAY — Ops Runbook

## Roles
- Admin multisig: owns config updates and VRF authority changes.
- Weekly resolver: runs VRF callback and resolves weekly rounds.
- UI/operator: monitors pots, claims, and user support.

## Initialization Sequence
1. Create mint for `HAIL_MINT` and fund admin for fees.
2. Initialize program:
   - `initialize` with `buffer_bps`, `main_cap_bps`, `weekly_cap_bps`, `weekly_payout_bps`, `max_weekly_entries`, `weekly_winner_count`, `weekly_close_ts`, `vrf_authority`.
3. Verify PDAs:
   - `global_state` PDA matches mint.
   - `main_pot_vault` and `weekly_pot_vault` match state addresses.
4. Seed liquidity to pots if needed (transfer HAIL to vaults).

## Config Update Sequence
1. Propose change in multisig and get approvals.
2. Run `set_config` from multisig.
3. Verify on-chain config matches expected values.

## Weekly Resolution Flow
1. Confirm current time >= `weekly_close_ts`.
2. Ensure `weekly_participants` is locked or lock via resolve.
3. VRF callback signs `resolve_weekly` with configured authority.
4. Verify:
   - `weekly_round.resolved = true`
   - `weekly_round.winners_remaining = weekly_winner_count`
   - `weekly_round.payout_pool` and `per_winner_amount` look correct

## Instant Resolution Flow (VRF)
1. Confirm `play_request.resolved == false`.
2. VRF callback signs `resolve_instant` with configured authority.
3. Verify `play_request.resolved == true` and payout matches expected.

## Emergency Response
- If VRF compromised: rotate `vrf_authority` via multisig immediately.
- If config error detected: update config via multisig and communicate.
- If unexpected pot drain: halt UI actions, snapshot on-chain state, and audit instructions.

## Multisig Guidance
- Use a 2-of-3 or 3-of-5 for admin and upgrade authority.
- Prefer a separate ops key for routine monitoring (read-only).
