# Decision Review Checklist

Use this once daily (or at end of major work block).

1. Open `memory/decision-log.jsonl`
2. Find entries with `review_due <= now` and `outcome = null`
3. For each entry, append outcome:
   - `win` | `partial` | `miss`
   - add 1-2 line lesson
4. If lesson repeats (2+ times) or is high impact, promote to `MEMORY.md`
5. If behavior drift appears (style/risk mismatch vs USER.md), add corrective note to `MEMORY.md`

## Outcome rubric
- **win**: expected outcome achieved with acceptable risk
- **partial**: mixed result; keep but refine rule
- **miss**: failed outcome or poor risk posture; create explicit guardrail
