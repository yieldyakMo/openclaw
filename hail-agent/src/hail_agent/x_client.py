import os


class XClient:
    def __init__(self):
        self.dry_run = os.getenv("DRY_RUN", "true").lower() == "true"

    def fetch_mentions(self) -> list[dict]:
        # TODO: wire to X API v2 recent mentions endpoint
        return []

    def post(self, text: str):
        if self.dry_run:
            print(f"[DRY_RUN] POST: {text}")
            return
        # TODO: implement real post

    def reply(self, text: str, username: str):
        msg = f"@{username} {text}"
        if self.dry_run:
            print(f"[DRY_RUN] REPLY: {msg}")
            return
        # TODO: implement real reply
