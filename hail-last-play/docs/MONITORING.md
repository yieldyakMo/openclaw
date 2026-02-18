# $HAIL THE LAST PLAY — Monitoring

## Minute-by-minute
- `main_pot_vault` and `weekly_pot_vault` token balances
- `global_state.total_burned` delta
- Recent `InstantPlayResolved` and `WeeklyResolved` events

## Hourly
- Weekly entry volume (count + stake totals)
- Instant play outcomes distribution vs expected range
- Unresolved instant requests count

## Daily
- Weekly pot snapshot integrity
- Claims throughput and winner distribution
- Error rate from UI / RPC failures

## Alert Thresholds (starter)
- Weekly pot drop > 10% without corresponding claims
- `weekly_round.resolved == false` beyond `weekly_close_ts + 1h`
- Instant requests pending > 100
- Any unauthorized VRF attempt detected

## Operational Commands
- Build / IDL:
  - `anchor build`
  - `ANCHOR_LOG=true anchor idl build`
- UI:
  - `npm run build`
- Monitor:
  - `node scripts/monitor.js`

## Script Usage
```bash
RPC_URL=https://api.mainnet-beta.solana.com \
PROGRAM_ID=CZ4ZTHC1oLBHYqetb5RX2Lq6bPbpMVgTPoJ3nqzDy4S4 \
HAIL_MINT=6xqzVsbU9s7yTdDz5xChyqGEiwYwL4SoEF9xiDZav9JY \
node scripts/monitor.js
```

```bash
node scripts/monitor.js \
  --rpc https://api.mainnet-beta.solana.com \
  --program-id CZ4ZTHC1oLBHYqetb5RX2Lq6bPbpMVgTPoJ3nqzDy4S4 \
  --hail-mint 6xqzVsbU9s7yTdDz5xChyqGEiwYwL4SoEF9xiDZav9JY
```

Optional thresholds:
```bash
WARN_MIN_MAIN_POT=1000000000 WARN_MIN_WEEKLY_POT=100000000 \
node scripts/monitor.js
```

Sample output:
```
programId: CZ4ZTHC1oLBHYqetb5RX2Lq6bPbpMVgTPoJ3nqzDy4S4
hailMint: 6xqzVsbU9s7yTdDz5xChyqGEiwYwL4SoEF9xiDZav9JY
cluster: mainnet-beta
totalBurnedRaw: 123456789
mainPotRaw: 987654321
weeklyPotRaw: 55555555
currentWeekId: 42
weeklyCloseTs: 1700000000
weeklyCloseIso: 2023-11-14T22:13:20.000Z
```

## Data Sources
- RPC `getTokenAccountBalance` for vaults
- Program account reads:
  - `global_state`
  - `weekly_round`
  - `weekly_entry`
  - `weekly_participants`
