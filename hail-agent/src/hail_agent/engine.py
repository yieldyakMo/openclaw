from pathlib import Path
import random
import yaml

from .llm import LLMClient
from .memory import Memory
from .models import Mention, Decision
from .policy import PolicyEngine


class AgentEngine:
    def __init__(self, persona_path: str, policy_path: str):
        self.persona = yaml.safe_load(Path(persona_path).read_text())
        self.policy = PolicyEngine(policy_path)
        self.memory = Memory()
        self.llm = LLMClient()

    def decide_for_mention(self, mention: Mention) -> Decision:
        t = mention.text.lower()
        self.memory.note_interaction(mention.user, mention.text)

        if any(k in t for k in ["scam", "fake ca", "contract?"]):
            content = f"Official $hail contract: {self.persona['token']['contract']}"
            return Decision(action="reply", reason="safety_contract_clarification", content=content)

        if "?" in mention.text or any(k in t for k in ["lol", "lmao", "meme", "$hail"]):
            if self.llm.enabled:
                draft = self.llm.generate_reply(
                    persona_name=self.persona["name"],
                    mention_text=mention.text,
                    token_symbol=self.persona["token"]["symbol"],
                )
                return Decision(action="reply", reason="llm_reply", content=draft)
            return Decision(
                action="reply",
                reason="answer_or_banter",
                content="Love the energy — $hail is building in public with hope, memes, and receipts.",
            )

        return Decision(action="ignore", reason="low_signal")

    def create_autopost(self) -> str:
        if self.llm.enabled:
            text = self.llm.generate_autopost(
                persona_name=self.persona["name"],
                token_symbol=self.persona["token"]["symbol"],
            )
        else:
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
