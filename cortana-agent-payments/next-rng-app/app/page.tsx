"use client";

import { useEffect, useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { Transaction } from "@solana/web3.js";

type ConfigResponse = {
  priceLamports: number;
  priceSol: number;
  currency: "SOL";
};

type CreateInvoiceResponse = {
  transaction: string;
  invoice: {
    amount: string;
    memo: string;
    startTime: string;
    endTime: string;
  };
};

async function parseApiResponse<T>(res: Response): Promise<T> {
  const raw = await res.text();
  if (!raw) throw new Error(`Empty response (HTTP ${res.status})`);
  const parsed = JSON.parse(raw) as T & { error?: string };
  if (!res.ok) throw new Error(parsed.error ?? `Request failed (${res.status})`);
  return parsed;
}

export default function HomePage() {
  const { publicKey, signTransaction } = useWallet();
  const { connection } = useConnection();

  const [config, setConfig] = useState<ConfigResponse | null>(null);
  const [status, setStatus] = useState("Loading config...");
  const [txSig, setTxSig] = useState<string | null>(null);
  const [unlocked, setUnlocked] = useState(false);
  const [randomNumber, setRandomNumber] = useState<number | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/config");
        const cfg = await parseApiResponse<ConfigResponse>(res);
        setConfig(cfg);
        setStatus(`Connect wallet, then pay ${cfg.priceSol} ${cfg.currency} to unlock RNG.`);
      } catch (error) {
        setStatus(error instanceof Error ? error.message : "Failed to load config");
      }
    })();
  }, []);

  const handlePay = async () => {
    try {
      if (!publicKey) throw new Error("Connect wallet first");
      if (!signTransaction) throw new Error("Wallet does not support signing");

      setTxSig(null);
      setUnlocked(false);
      setRandomNumber(null);
      setStatus("Creating invoice...");

      const createRes = await fetch("/api/invoice/create", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ userWallet: publicKey.toBase58() }),
      });
      const { transaction, invoice } = await parseApiResponse<CreateInvoiceResponse>(createRes);

      setStatus("Approve payment in wallet...");
      const txBytes = Uint8Array.from(atob(transaction), (c) => c.charCodeAt(0));
      const tx = Transaction.from(txBytes);
      const signed = await signTransaction(tx);

      const signature = await connection.sendRawTransaction(signed.serialize(), {
        skipPreflight: false,
        preflightCommitment: "confirmed",
      });

      const latest = await connection.getLatestBlockhash("confirmed");
      await connection.confirmTransaction({ signature, ...latest }, "confirmed");

      setStatus("Verifying payment on backend...");
      const verifyRes = await fetch("/api/invoice/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          userWallet: publicKey.toBase58(),
          amount: Number(invoice.amount),
          memo: Number(invoice.memo),
          startTime: Number(invoice.startTime),
          endTime: Number(invoice.endTime),
        }),
      });

      const verify = await parseApiResponse<{ paid: boolean }>(verifyRes);
      if (!verify.paid) {
        throw new Error("Payment not found yet. Retry in a few seconds.");
      }

      setTxSig(signature);
      setUnlocked(true);
      setStatus("Payment verified. RNG unlocked.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Payment failed");
    }
  };

  const handleGenerate = () => {
    if (!unlocked) return;
    setRandomNumber(Math.floor(Math.random() * 1001));
  };

  return (
    <main className="container">
      <h1>Cortana RNG (Payment Gated)</h1>
      <p>
        Price: <strong>{config ? `${config.priceSol} ${config.currency}` : "..."}</strong>
      </p>

      <WalletMultiButton />

      <button className="btn" onClick={handlePay} disabled={!publicKey || !config}>
        Pay to Unlock
      </button>

      <button className="btn secondary" onClick={handleGenerate} disabled={!unlocked}>
        Generate Random Number (0-1000)
      </button>

      <p className="status">{status}</p>
      {randomNumber !== null && <p className="number">🎯 {randomNumber}</p>}
      {txSig && (
        <p>
          Tx: <a href={`https://solscan.io/tx/${txSig}`} target="_blank" rel="noreferrer">{txSig}</a>
        </p>
      )}
    </main>
  );
}
