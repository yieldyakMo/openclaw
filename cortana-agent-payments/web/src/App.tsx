import { useEffect, useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { Transaction } from "@solana/web3.js";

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

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error(`Non-JSON response (HTTP ${res.status}): ${raw.slice(0, 200)}`);
  }

  if (!res.ok) {
    const message =
      typeof parsed === "object" &&
      parsed !== null &&
      "error" in parsed &&
      typeof (parsed as { error: unknown }).error === "string"
        ? (parsed as { error: string }).error
        : `Request failed (HTTP ${res.status})`;
    throw new Error(message);
  }

  return parsed as T;
}

export default function App() {
  const { publicKey, signTransaction } = useWallet();
  const { connection } = useConnection();

  const [priceLabel, setPriceLabel] = useState("...");
  const [status, setStatus] = useState("Loading price...");
  const [signature, setSignature] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/config");
        const cfg = await parseApiResponse<{ priceLamports: number; priceSol: number; currency: string }>(res);
        setPriceLabel(`${cfg.priceSol} ${cfg.currency}`);
        setStatus(`Connect your wallet to pay Cortana (${cfg.priceSol} ${cfg.currency}).`);
      } catch (error) {
        setStatus(error instanceof Error ? error.message : "Failed to load config");
      }
    })();
  }, []);

  const handlePay = async () => {
    try {
      if (!publicKey) throw new Error("Connect wallet first");
      if (!signTransaction) throw new Error("Wallet does not support signing");

      setStatus("Creating invoice...");
      setSignature(null);

      const createRes = await fetch("/invoice/create", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ userWallet: publicKey.toBase58() }),
      });

      const { transaction, invoice } =
        await parseApiResponse<CreateInvoiceResponse>(createRes);

      setStatus("Please approve transaction in your wallet...");
      const txBytes = Uint8Array.from(atob(transaction), (c) => c.charCodeAt(0));
      const tx = Transaction.from(txBytes);
      const signedTx = await signTransaction(tx);

      const txSig = await connection.sendRawTransaction(signedTx.serialize(), {
        skipPreflight: false,
        preflightCommitment: "confirmed",
      });

      const latestBlockhash = await connection.getLatestBlockhash("confirmed");
      await connection.confirmTransaction({ signature: txSig, ...latestBlockhash }, "confirmed");

      setStatus("Verifying payment on server...");
      const verifyRes = await fetch("/invoice/verify", {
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

      const verifyJson = await parseApiResponse<{ paid: boolean }>(verifyRes);
      if (!verifyJson.paid) {
        throw new Error("Payment not found yet. Please retry verify in a few seconds.");
      }

      setSignature(txSig);
      setStatus("Payment confirmed. Cortana service can now be delivered.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Payment failed");
    }
  };

  return (
    <main className="container">
      <h1>Cortana Agent Payments</h1>
      <p>Price: <strong>{priceLabel}</strong></p>
      <WalletMultiButton />
      <button className="pay-btn" onClick={handlePay} disabled={!publicKey}>
        Pay {priceLabel}
      </button>
      <p className="status">{status}</p>
      {signature && (
        <p>
          Tx: <a href={`https://solscan.io/tx/${signature}`} target="_blank" rel="noreferrer">{signature}</a>
        </p>
      )}
    </main>
  );
}
