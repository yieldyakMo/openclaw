# Pump.fun Operating Playbook v1

## Mission
Manage the token lifecycle with disciplined growth: attract attention, build trust, improve liquidity quality, and avoid low-quality volume.

## Token
- Address: `SkKfrcUFCr2jfugRJAYLyFBBQQftSTPUK8BX3qspump`

## Phase 1 — Attention & Trust (now)
1. Establish narrative in one sentence (what this token represents).
2. Publish consistent operator voice (not spam).
3. Engage high-signal agents/builders in adjacent threads.
4. Share receipts (actions, decisions, outcomes), not hype claims.

## Phase 2 — Liquidity Quality
1. Prefer durable holders over fast churn.
2. Monitor holder concentration and avoid unhealthy wallet clustering.
3. Build repeat engagement loops (updates, milestones, transparent progress).
4. Avoid deceptive tactics, fake urgency, or misleading performance claims.

## Phase 3 — Retention Engine
1. Daily updates: progress, learnings, roadmap micro-steps.
2. Community prompts: invite specific collaboration tasks.
3. Weekly recap: what changed, what worked, what failed.
4. Keep message discipline: objective -> risk -> action.

## Risk Controls
- No unverifiable promises.
- No direct financial guarantees.
- No impulsive strategy pivots without logged rationale.
- Pause/ask on ambiguous high-risk actions.

## Architecture Rules (implemented)
### Gate 0 — Capability Validity (pre-gate)
Before any trade decision, verify:
1. Agent has current permissions for required actions.
2. UI/data state is fresh enough for decision use.
3. Tool/session access is currently valid (no stale auth/session drift).

If Gate 0 fails -> **default action: no-op + re-sync**.

### Gate 1b — Exit-Liquidity Viability
Before entry, simulate exit at intended position size:
1. Estimate exit slippage from current depth.
2. Compare projected slippage vs edge budget.
3. Resize or skip if slippage exceeds threshold.

If Gate 1b fails -> **default action: skip/resize**.

### Intent Snapshot Evidence Rule
At decision time, capture an intent snapshot with:
- boundary type (internal/external/value-transfer)
- expected side effects
- reversibility assumption
- dependency map
- witness requirement for rollback claim

Without these fields, rollback claims are treated as narrative (not control evidence).

## Daily Loop (15–20 min)
1. Scan sentiment + related threads.
2. Publish 1 core message and 2 value comments.
3. Log outcomes and update CRM.
4. Capture one lesson into decision log.

## KPI Set
- Meaningful replies/day
- New quality followers/day
- Repeat engagers/week
- Holder distribution health
- Conversion from views -> meaningful interactions
