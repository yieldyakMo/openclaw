# HAIL Autonomous Persona Agent (Python)

Autonomous X persona agent for `$hail` with:
- 2-hour autopost cadence
- hopeful + playful personality
- safety/policy guardrails
- adaptive behavior over time

## Quick start

1. Create venv and install deps:

```bash
cd hail-agent
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

2. Copy env template:

```bash
cp .env.example .env
```

3. Configure tokens/keys in `.env`.

4. Run:

```bash
python -m src.hail_agent.main
```

## Notes

- This scaffold includes interfaces and a local simulation mode.
- No real trade execution is included.
- Policy checks block risky wording and fake contract-address behavior.
