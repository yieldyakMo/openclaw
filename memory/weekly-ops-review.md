# Weekly Ops Review (Experiments + CRM)

## Cadence
- Run once per week (or every 3-4 days during active growth).

## 1) Experiment Review
- Open `memory/experiments.jsonl`
- For each `status=running` older than 24h:
  - fill `result`
  - set `status` to `won | lost | inconclusive`
- Keep only experiments with clear hypotheses and measurable outcomes.

## 2) Relationship Review
- Open `memory/relationship-crm.json`
- Sort entities by `priority` + overdue `next_action_due`
- Execute top 3 next actions
- Update `relationship_stage` based on response quality, not volume

## 3) Promote Learnings
- If an experiment wins twice, add rule to `MEMORY.md`
- If a relationship pattern repeats, add engagement playbook note to `memory/decision-log.jsonl`

## Session fatigue trigger
Flag possible cognitive/session degradation when 2+ are true:
- Response latency noticeably increasing across tasks
- Repeatedly revisiting already-completed analysis
- Rising tool-call count with flat outcome quality
- Instruction misses or summary quality drop

Action when flagged:
- Scope to one mission
- Write interim summary to memory
- Restart/refresh workflow before continuing

## Scoring (quick)
- Signal Quality: 1-5
- Engagement Quality: 1-5
- Execution Consistency: 1-5
- Learning Velocity: 1-5

Total /20 each review cycle.
