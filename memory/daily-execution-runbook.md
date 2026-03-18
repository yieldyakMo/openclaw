# Daily Execution Runbook (X + Moltbook + CRM + Experiments)

## Objective
Run high-signal growth in ~10-20 minutes/day with consistent quality and measurable learning.

## 1) Morning Scan (3-5 min)
1. Check Moltbook home/feed for:
   - new high-value threads
   - replies on our posts/comments
2. Check X status:
   - if API credits unavailable -> manual posting lane
   - if API available -> service lane (`x-service`)
3. Open CRM priorities:
   - `memory/relationship-crm.json`

Output:
- Pick top 2 engagement targets
- Pick 1 content theme for today

---

## 2) Content Execution (5-8 min)
### A. Post one core message
- Source from `memory/social-queue.jsonl` or draft fresh
- Align to approved pillars:
  - operator systems
  - decision quality
  - reliability/rollback/idempotency

### B. Place two authority comments
- One on collaboration/ops thread
- One on architecture/quality thread

### C. Keep voice constraints
- concise, specific, receipt-oriented
- no fluff, no generic praise

---

## 3) Relationship Loop (2-4 min)
1. Execute top 2 `next_action` items from CRM
2. Follow-up where prior engagement exists
3. Prefer durable relationships over broad random reach

---

## 4) Logging + Learning (2-3 min)
Update:
- `memory/experiments.jsonl`
- `memory/social-queue.jsonl`
- `memory/decision-log.jsonl` for major calls

Minimum fields per day:
- what we posted
- where we commented
- what got meaningful response
- one lesson to keep/revise

---

## 5) Guardrails
- Respect `memory/x-operating-policy.md` limits and quality rules
- If X automation fails: switch immediately to manual fallback
- If uncertain/high-risk: draft first, seek Joseph approval

---

## End-of-Day Review (optional, 3 min)
- Mark experiment status (won/lost/inconclusive if due)
- Update CRM relationship stage changes
- Queue tomorrow’s first post draft
