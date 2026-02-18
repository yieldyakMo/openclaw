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

function printUsage() {
  console.log("Usage:");
  console.log("  node scripts/monitor.js --rpc <RPC_URL> --program-id <PROGRAM_ID> --hail-mint <HAIL_MINT> [options]");
  console.log("");
  console.log("Options:");
  console.log("  --rpc                  Solana RPC URL (or RPC_URL env)");
  console.log("  --program-id           Program ID (or PROGRAM_ID env)");
  console.log("  --hail-mint            HAIL mint address (or HAIL_MINT env)");
  console.log("  --warn-min-main-pot    Warning threshold for main pot (or WARN_MIN_MAIN_POT env)");
  console.log("  --warn-min-weekly-pot  Warning threshold for weekly pot (or WARN_MIN_WEEKLY_POT env)");
  console.log("  --help                 Show this help");
}

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help") {
      args.help = true;
      continue;
    }
    if (!arg.startsWith("--")) continue;
    const key = arg.slice(2);
    const value = argv[i + 1];
    if (!value || value.startsWith("--")) continue;
    args[key] = value;
    i += 1;
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    printUsage();
    return;
  }

  const rpcUrl = args.rpc || process.env.RPC_URL;
  const programIdStr = args["program-id"] || process.env.PROGRAM_ID;
  const hailMintStr = args["hail-mint"] || process.env.HAIL_MINT;
  const warnMain = args["warn-min-main-pot"] || process.env.WARN_MIN_MAIN_POT;
  const warnWeekly = args["warn-min-weekly-pot"] || process.env.WARN_MIN_WEEKLY_POT;

  if (!rpcUrl || !programIdStr || !hailMintStr) {
    printUsage();
    process.exit(1);
  }

  const programId = new anchor.web3.PublicKey(programIdStr);
  const hailMint = new anchor.web3.PublicKey(hailMintStr);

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
