import time
from pathlib import Path

import schedule
from dotenv import load_dotenv

from .engine import AgentEngine
from .models import Mention
from .x_client import XClient


def run_loop():
    load_dotenv()
    root = Path(__file__).resolve().parents[2]
    engine = AgentEngine(
        persona_path=str(root / "config/persona.yaml"),
        policy_path=str(root / "config/policy.yaml"),
    )
    x = XClient()
    seen_mention_ids: set[str] = set()

    def autopost_job():
        text = engine.create_autopost()
        x.post(text)

    def mentions_job():
        for m in x.fetch_mentions():
            mid = str(m.get("id", ""))
            if mid and mid in seen_mention_ids:
                continue
            mention = Mention(user=m.get("user", "anon"), text=m.get("text", ""))
            decision = engine.decide_for_mention(mention)
            if decision.action == "reply" and decision.content:
                ok, reason = engine.vet(decision.content)
                if ok:
                    x.reply(decision.content, mention.user, m.get("id"))
                else:
                    print(f"[SKIP] blocked reply: {reason}")
            if mid:
                seen_mention_ids.add(mid)

    # every 2 hours autopost cadence (requested)
    schedule.every(2).hours.do(autopost_job)
    # mentions scan cadence
    schedule.every(10).minutes.do(mentions_job)

    print("HAIL agent started. Autopost every 2 hours.")
    autopost_job()  # initial pulse

    while True:
        schedule.run_pending()
        time.sleep(5)


if __name__ == "__main__":
    run_loop()
