import { PumpAgent } from "@pump-fun/agent-payments-sdk";
import { Connection, PublicKey, Transaction } from "@solana/web3.js";
import { env } from "./config.js";

const connection = new Connection(env.SOLANA_RPC_URL, "confirmed");
const agentMint = new PublicKey(env.AGENT_TOKEN_MINT_ADDRESS);
const currencyMint = new PublicKey(env.CURRENCY_MINT);
const agent = new PumpAgent(agentMint, "mainnet", connection);

export function generateInvoiceParams() {
  const memo = String(Math.floor(Math.random() * 900000000000) + 100000);
  const now = Math.floor(Date.now() / 1000);

  return {
    amount: String(env.PRICE_LAMPORTS),
    memo,
    startTime: String(now),
    endTime: String(now + 60 * 60), // 1 hour validity window
  };
}

export async function buildPaymentTx(userWallet: string) {
  const user = new PublicKey(userWallet);
  const invoice = generateInvoiceParams();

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
    transaction: tx
      .serialize({ requireAllSignatures: false })
      .toString("base64"),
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
  if (params.endTime <= params.startTime) {
    throw new Error("Invalid time window");
  }

  const invoiceParams = {
    user: new PublicKey(params.userWallet),
    currencyMint,
    amount: params.amount,
    memo: params.memo,
    startTime: params.startTime,
    endTime: params.endTime,
  };

  for (let attempt = 0; attempt < 10; attempt++) {
    const verified = await agent.validateInvoicePayment(invoiceParams);
    if (verified) return true;
    await new Promise((r) => setTimeout(r, 2000));
  }

  return false;
}
