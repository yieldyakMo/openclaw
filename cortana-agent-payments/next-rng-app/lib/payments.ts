import { PumpAgent } from "@pump-fun/agent-payments-sdk";
import { Connection, PublicKey, Transaction } from "@solana/web3.js";

function getEnv(strict = true) {
  const rpc = process.env.SOLANA_RPC_URL;
  const agentMintAddress = process.env.AGENT_TOKEN_MINT_ADDRESS;
  const currencyMintAddress = process.env.CURRENCY_MINT;
  const priceLamports = Number(process.env.PRICE_LAMPORTS ?? "100000000");

  if ((!rpc || !agentMintAddress || !currencyMintAddress) && strict) {
    throw new Error("Missing required env vars for payments");
  }

  return { rpc, agentMintAddress, currencyMintAddress, priceLamports };
}

function getClient() {
  const { rpc, agentMintAddress, currencyMintAddress } = getEnv();
  const connection = new Connection(rpc as string, "confirmed");
  const agentMint = new PublicKey(agentMintAddress as string);
  const currencyMint = new PublicKey(currencyMintAddress as string);
  const agent = new PumpAgent(agentMint, "mainnet", connection);
  return { connection, currencyMint, agent };
}

export function getPublicConfig() {
  const { priceLamports } = getEnv(false);
  return {
    priceLamports,
    priceSol: priceLamports / 1_000_000_000,
    currency: "SOL",
  };
}

export function generateInvoiceParams() {
  const memo = String(Math.floor(Math.random() * 900000000000) + 100000);
  const now = Math.floor(Date.now() / 1000);

  const { priceLamports } = getEnv();

  return {
    amount: String(priceLamports),
    memo,
    startTime: String(now),
    endTime: String(now + 60 * 60),
  };
}

export async function buildPaymentTx(userWallet: string) {
  const user = new PublicKey(userWallet);
  const invoice = generateInvoiceParams();

  if (Number(invoice.amount) <= 0) throw new Error("Invalid amount");
  if (Number(invoice.endTime) <= Number(invoice.startTime)) {
    throw new Error("Invalid invoice time window");
  }

  const { connection, currencyMint, agent } = getClient();

  const instructions = await agent.buildAcceptPaymentInstructions({
    user,
    currencyMint,
    amount: invoice.amount,
    memo: invoice.memo,
    startTime: invoice.startTime,
    endTime: invoice.endTime,
  });

  const { blockhash } = await connection.getLatestBlockhash("confirmed");
  const tx = new Transaction();
  tx.recentBlockhash = blockhash;
  tx.feePayer = user;
  tx.add(...instructions);

  return {
    transaction: tx.serialize({ requireAllSignatures: false }).toString("base64"),
    invoice,
  };
}

export async function verifyPayment(params: {
  userWallet: string;
  amount: number;
  memo: number;
  startTime: number;
  endTime: number;
}) {
  if (params.amount <= 0) throw new Error("Invalid amount");
  if (params.endTime <= params.startTime) throw new Error("Invalid time window");

  const { currencyMint, agent } = getClient();

  const invoiceParams = {
    user: new PublicKey(params.userWallet),
    currencyMint,
    amount: params.amount,
    memo: params.memo,
    startTime: params.startTime,
    endTime: params.endTime,
  };

  for (let attempt = 0; attempt < 10; attempt++) {
    const paid = await agent.validateInvoicePayment(invoiceParams);
    if (paid) return true;
    await new Promise((r) => setTimeout(r, 2000));
  }

  return false;
}
