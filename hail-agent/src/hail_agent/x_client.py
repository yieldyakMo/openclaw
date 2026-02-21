import os
import tweepy


class XClient:
    def __init__(self):
        self.dry_run = os.getenv("DRY_RUN", "true").lower() == "true"
        self.user_id = os.getenv("X_USER_ID")
        self.client = None

        if not self.dry_run:
            self.client = tweepy.Client(
                bearer_token=os.getenv("X_BEARER_TOKEN"),
                consumer_key=os.getenv("X_API_KEY"),
                consumer_secret=os.getenv("X_API_SECRET"),
                access_token=os.getenv("X_ACCESS_TOKEN"),
                access_token_secret=os.getenv("X_ACCESS_SECRET"),
                wait_on_rate_limit=True,
            )

    def fetch_mentions(self) -> list[dict]:
        if self.dry_run or not self.client or not self.user_id:
            return []

        resp = self.client.get_users_mentions(
            id=self.user_id,
            expansions=["author_id"],
            user_fields=["username"],
            max_results=10,
        )

        users = {u.id: u.username for u in (resp.includes.get("users", []) if resp.includes else [])}
        out = []
        for t in (resp.data or []):
            out.append({"id": t.id, "user": users.get(t.author_id, "anon"), "text": t.text})
        return out

    def post(self, text: str):
        if self.dry_run:
            print(f"[DRY_RUN] POST: {text}")
            return
        self.client.create_tweet(text=text)

    def reply(self, text: str, username: str, reply_to_tweet_id: str | None = None):
        msg = f"@{username} {text}" if not text.startswith("@") else text
        if self.dry_run:
            print(f"[DRY_RUN] REPLY: {msg}")
            return
        if reply_to_tweet_id:
            self.client.create_tweet(text=msg, in_reply_to_tweet_id=reply_to_tweet_id)
        else:
            self.client.create_tweet(text=msg)
