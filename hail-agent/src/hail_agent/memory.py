from dataclasses import dataclass, field
from collections import defaultdict


@dataclass
class Memory:
    user_interactions: dict[str, int] = field(default_factory=lambda: defaultdict(int))
    topics: dict[str, int] = field(default_factory=lambda: defaultdict(int))

    def note_interaction(self, user: str, text: str):
        self.user_interactions[user] += 1
        for tag in ["question", "fud", "hype", "meme"]:
            if tag in text.lower():
                self.topics[tag] += 1
