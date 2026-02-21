import re
from pathlib import Path
import yaml


class PolicyEngine:
    def __init__(self, policy_path: str):
        self.raw = yaml.safe_load(Path(policy_path).read_text())
        self.blocked = [p.lower() for p in self.raw.get("blocked_phrases", [])]
        self.official_contract = self.raw["contract_rules"]["official_contract"]

    def validate(self, text: str) -> tuple[bool, str]:
        t = text.lower()
        for phrase in self.blocked:
            if phrase in t:
                return False, f"Blocked phrase: {phrase}"

        # detect possible Solana contract addresses and block non-official ones
        maybe_ca = re.findall(r"[1-9A-HJ-NP-Za-km-z]{32,44}", text)
        for ca in maybe_ca:
            if ca != self.official_contract:
                return False, "Contains unverified or alternate contract address"

        return True, "ok"
