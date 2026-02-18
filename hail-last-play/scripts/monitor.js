const fs = require("fs");
const path = require("path");
const anchor = require("@coral-xyz/anchor");

function readIdl() {
  const explicit = process.env.IDL_PATH;
  const candidates = [
    explicit,
    path.join(__dirname, "..", "ui", "idl", "hail_last_play.json"),
    path.join(__dirname, "..", "target", "idl", "hail_last_play.json"),
  ].filter(Boolean);
  for (const p of candidates) {
    try {
      return JSON.parse(fs.readFileSync(p, "utf8"));
    } catch (_) {}
  }
  throw new Error("Unable to load IDL. Set IDL_PATH or ensure ui/idl/hail_last_play.json exists.");
}

function clusterLabel(endpoint) {
  if (!endpoint) return "unknown";
  const e = endpoint.toLowerCase();
  if (e.includes("devnet")) return "devnet";
  if (e.includes("testnet")) return "testnet";
  if (e.includes("mainnet")) return "mainnet-beta";
  if (e.includes("localhost") || e.includes("127.0.0.1")) return "localnet";
  return "unknown";
}

async function main() {
  const rpcUrl = process.env.RPC_URL || "https://api.mainnet-beta.solana.com";
  const programId = new anchor.web3.PublicKey(
    process.env.PROGRAM_ID || "CZ4ZTHC1oLBHYqetb5RX2Lq6bPbpMVgTPoJ3nqzDy4S4"
  );
  const hailMint = new anchor.web3.PublicKey(
    process.env.HAIL_MINT || "6xqzVsbU9s7yTdDz5xChyqGEiwYwL4SoEF9xiDZav9JY"
  );

  const idl = readIdl();
  const coder = new anchor.BorshAccountsCoder(idl);
  const connection = new anchor.web3.Connection(rpcUrl, "confirmed");

  const [globalState] = anchor.web3.PublicKey.findProgramAddressSync(
    [Buffer.from("global-state"), hailMint.toBuffer()],
    programId
  );
  const [mainPotVault] = anchor.web3.PublicKey.findProgramAddressSync(
    [Buffer.from("main-pot"), hailMint.toBuffer()],
    programId
  );
  const [weeklyPotVault] = anchor.web3.PublicKey.findProgramAddressSync(
    [Buffer.from("weekly-pot"), hailMint.toBuffer()],
    programId
  );

  const gsInfo = await connection.getAccountInfo(globalState);
  if (!gsInfo) throw new Error("GlobalState account not found.");
  const gs = coder.decode("globalState", gsInfo.data);

  const [mainBal, weeklyBal] = await Promise.all([
    connection.getTokenAccountBalance(mainPotVault),
    connection.getTokenAccountBalance(weeklyPotVault),
  ]);

  const mainPotRaw = BigInt(mainBal.value.amount);
  const weeklyPotRaw = BigInt(weeklyBal.value.amount);
  const totalBurnedRaw = BigInt(gs.totalBurned.toString());
  const currentWeekId = BigInt(gs.currentWeekId.toString());
  const weeklyCloseTs = Number(gs.weeklyCloseTs.toString());
  const weeklyCloseIso = new Date(weeklyCloseTs * 1000).toISOString();

  console.log(`programId: ${programId.toBase58()}`);
  console.log(`hailMint: ${hailMint.toBase58()}`);
  console.log(`cluster: ${clusterLabel(rpcUrl)}`);
  console.log(`totalBurnedRaw: ${totalBurnedRaw}`);
  console.log(`mainPotRaw: ${mainPotRaw}`);
  console.log(`weeklyPotRaw: ${weeklyPotRaw}`);
  console.log(`currentWeekId: ${currentWeekId}`);
  console.log(`weeklyCloseTs: ${weeklyCloseTs}`);
  console.log(`weeklyCloseIso: ${weeklyCloseIso}`);

  const warnMain = process.env.WARN_MIN_MAIN_POT;
  const warnWeekly = process.env.WARN_MIN_WEEKLY_POT;
  if (warnMain && mainPotRaw < BigInt(warnMain)) {
    console.warn(`WARN: mainPotRaw below threshold (${warnMain})`);
  }
  if (warnWeekly && weeklyPotRaw < BigInt(warnWeekly)) {
    console.warn(`WARN: weeklyPotRaw below threshold (${warnWeekly})`);
  }
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
