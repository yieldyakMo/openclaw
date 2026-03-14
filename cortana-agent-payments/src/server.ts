import express from "express";
import cors from "cors";
import { z } from "zod";
import { env } from "./config.js";
import { buildPaymentTx, verifyPayment } from "./payments.js";

const app = express();
app.use(cors());
app.use(express.json());

app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

app.get("/config", (_req, res) => {
  res.json({
    priceLamports: env.PRICE_LAMPORTS,
    priceSol: env.PRICE_LAMPORTS / 1_000_000_000,
    currency: "SOL",
  });
});

app.post("/invoice/create", async (req, res) => {
  try {
    const body = z
      .object({ userWallet: z.string().min(32) })
      .parse(req.body);

    const result = await buildPaymentTx(body.userWallet);
    res.json(result);
  } catch (error) {
    res.status(400).json({
      error: error instanceof Error ? error.message : "Failed to create invoice",
    });
  }
});

app.post("/invoice/verify", async (req, res) => {
  try {
    const body = z
      .object({
        userWallet: z.string().min(32),
        amount: z.number().int().positive(),
        memo: z.number().int().positive(),
        startTime: z.number().int().positive(),
        endTime: z.number().int().positive(),
      })
      .parse(req.body);

    const paid = await verifyPayment(body);
    res.json({ paid });
  } catch (error) {
    res.status(400).json({
      error: error instanceof Error ? error.message : "Verification failed",
    });
  }
});

app.listen(env.PORT, () => {
  console.log(`Cortana payments API listening on http://localhost:${env.PORT}`);
});
