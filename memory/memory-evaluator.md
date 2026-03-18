# Memory Evaluator v1

Purpose: keep memory high-signal, low-drift, and decision-useful.

## Run cadence
- Quick pass: daily (2-5 min)
- Full pass: weekly (10-20 min)

## Checks
1. **Freshness**
   - Any open items older than 7 days with no review/update?
2. **Contradictions**
   - Conflicting guidance across files (especially decisions vs later outcomes).
3. **Bloat**
   - Rules that are one-off, redundant, or no longer useful.
4. **Actionability**
   - Every memory item should influence a decision, behavior, or workflow.
5. **Outcome linkage**
   - Important decisions have outcome + lesson recorded.

## Keep / Revise / Archive rubric
- **Keep**: still true, reused, and decision-relevant.
- **Revise**: true but unclear/outdated; rewrite tighter.
- **Archive**: no longer useful, superseded, or duplicate.

## Drift triggers (promote to corrective action)
- Repeating the same miss 2+ times
- Confidence consistently above actual results
- Relationship actions executed but no quality engagement lift

## Prune threshold policy
- Keep active decision rules capped at **25** (hard ceiling).
- If active rules exceed 25, archive or merge lowest-impact rules until back under cap.
- Prefer compact, reusable rules over one-off edge-case notes.

## Outputs
- `memory/memory-audit-YYYY-MM-DD.md` summary
- Optional updates to `MEMORY.md` and `decision-log.jsonl`
