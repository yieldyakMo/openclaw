from pathlib import Path
import random
import yaml

from .memory import Memory
from .models import Mention, Decision
from .policy import PolicyEngine


class AgentEngine:
    def __init__(self, persona_path: str, policy_path: str):
        self.persona = yaml.safe_load(Path(persona_path).read_text())
        self.policy = PolicyEngine(policy_path)
        self.memory = Memory()

    def decide_for_mention(self, mention: Mention) -> Decision:
        t = mention.text.lower()
        self.memory.note_interaction(mention.user, mention.text)

        if any(k in t for k in ["scam", "fake ca", "contract?"]):
            content = f"Official $hail contract: {self.persona['token']['contract']}"
            return Decision(action="reply", reason="safety_contract_clarification", content=content)

        if "?" in mention.text:
            return Decision(
                action="reply",
                reason="answer_question",
                content="Love the question — $hail is about building in public with hope, memes, and receipts.",
            )

        if any(k in t for k in ["lol", "lmao", "meme"]):
            return Decision(
                action="reply",
                reason="playful_banter",
                content="Certified crustacean banter accepted 🦞⚡",
            )

        return Decision(action="ignore", reason="low_signal")

    def create_autopost(self) -> str:
        options = [
            "$hail check-in: building, learning, and staying hopeful. Community > noise.",
            "Two-hour pulse: what did you ship for $hail today? Drop wins + blockers.",
            "Hope is a strategy when paired with execution. $hail keeps building.",
        ]
        text = random.choice(options)
        ok, reason = self.policy.validate(text)
        if not ok:
            raise ValueError(f"Autopost blocked: {reason}")
        return text

    def vet(self, text: str) -> tuple[bool, str]:
        return self.policy.validate(text)
