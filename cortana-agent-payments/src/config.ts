import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  AGENT_TOKEN_MINT_ADDRESS: z.string().min(32),
  SOLANA_RPC_URL: z.string().url(),
  CURRENCY_MINT: z.string().min(32),
  PRICE_LAMPORTS: z.coerce.number().int().positive(),
  PORT: z.coerce.number().int().positive().default(8787),
});

export const env = envSchema.parse(process.env);
