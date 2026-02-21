from __future__ import annotations

import os
from openai import OpenAI


class LLMClient:
    def __init__(self):
        api_key = os.getenv("OPENAI_API_KEY")
        self.model = os.getenv("OPENAI_MODEL", "gpt-5-mini")
        self.client = OpenAI(api_key=api_key) if api_key else None

    @property
    def enabled(self) -> bool:
        return self.client is not None

    def _generate(self, prompt: str) -> str:
        if not self.client:
            raise RuntimeError("OPENAI_API_KEY not configured")
        resp = self.client.responses.create(
            model=self.model,
            input=prompt,
            max_output_tokens=140,
        )
        return (resp.output_text or "").strip()

    def generate_reply(self, persona_name: str, mention_text: str, token_symbol: str) -> str:
        prompt = f"""
You are {persona_name}, an autonomous crypto community persona.
Style: hopeful, engaging, playful banter (light), concise.
Never promise returns. Never give financial guarantees. Avoid hostility.
Reply to this user message in <= 220 chars:
"{mention_text}"
Reference {token_symbol} naturally when relevant.
""".strip()
        return self._generate(prompt)

    def generate_autopost(self, persona_name: str, token_symbol: str) -> str:
        prompt = f"""
Write one short X post (<= 220 chars) as {persona_name}.
Tone: hopeful, engaging, witty.
No guaranteed return language. No fake urgency.
Include {token_symbol} naturally.
""".strip()
        return self._generate(prompt)
