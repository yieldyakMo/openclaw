export function fromRaw(raw: bigint | number | string, decimals = 6, dp = 2) {
  const n = BigInt(raw);
  const base = BigInt(10 ** decimals);
  const whole = n / base;
  const frac = n % base;
  return `${whole}.${frac.toString().padStart(decimals, "0").slice(0, dp)}`;
}

export function toRaw(ui: string, decimals = 6): bigint {
  const [w, f = ""] = ui.split(".");
  const frac = (f + "0".repeat(decimals)).slice(0, decimals);
  return BigInt(w || "0") * BigInt(10 ** decimals) + BigInt(frac || "0");
}

export function parseUiAmount(ui: string, decimals = 6) {
  const trimmed = ui.trim();
  if (!trimmed) return { raw: null, error: "Enter an amount." };
  if (!/^\d*(\.\d*)?$/.test(trimmed)) return { raw: null, error: "Invalid number format." };
  if (trimmed === "." || trimmed === "0." || trimmed === "0.0") return { raw: 0n, error: "Amount must be > 0." };
  try {
    const raw = toRaw(trimmed, decimals);
    if (raw <= 0n) return { raw, error: "Amount must be > 0." };
    return { raw, error: null };
  } catch {
    return { raw: null, error: "Amount is too large." };
  }
}

export function findMyWinnerIndex(round: any, wallet: string | null): number | null {
  if (!round || !wallet) return null;
  const winners = round.winners ?? [];
  for (let i = 0; i < winners.length; i++) {
    if (winners[i]?.toBase58?.() === wallet) return i;
  }
  return null;
}

export function countdownLabel(unixSec: number) {
  const diff = Math.max(0, unixSec * 1000 - Date.now());
  const total = Math.floor(diff / 1000);
  const d = Math.floor(total / 86400);
  const h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (total <= 0) return "Closed";
  return `${d}d ${String(h).padStart(2, "0")}h ${String(m).padStart(2, "0")}m ${String(s).padStart(2, "0")}s`;
}

export function inferClusterFromEndpoint(endpoint: string | undefined) {
  if (!endpoint) return "unknown";
  const e = endpoint.toLowerCase();
  if (e.includes("devnet")) return "devnet";
  if (e.includes("testnet")) return "testnet";
  if (e.includes("mainnet")) return "mainnet-beta";
  if (e.includes("localhost") || e.includes("127.0.0.1")) return "localnet";
  return "unknown";
}

export function explorerTxUrl(sig: string, endpoint?: string) {
  const cluster = inferClusterFromEndpoint(endpoint);
  const clusterParam = cluster === "unknown" ? "" : `?cluster=${cluster}`;
  return `https://explorer.solana.com/tx/${sig}${clusterParam}`;
}
