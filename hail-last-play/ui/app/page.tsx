"use client";

import { useMemo } from "react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import idl from "@/idl/hail_last_play.json";
import { useActions, useGlobal, useHailClient } from "@/lib/hooks";
import { explorerTxUrl, inferClusterFromEndpoint } from "@/lib/utils";
import PlayPanel from "@/components/PlayPanel";
import HailMaryPanel from "@/components/HailMaryPanel";
import StatsPanel from "@/components/StatsPanel";

export default function Page() {
  const { connection } = useConnection();
  const wallet = useWallet();

  const anchorWallet: any = useMemo(() => {
    if (!wallet.publicKey || !wallet.signTransaction || !wallet.signAllTransactions) return null;
    return {
      publicKey: wallet.publicKey,
      signTransaction: wallet.signTransaction,
      signAllTransactions: wallet.signAllTransactions,
    };
  }, [wallet]);

  const client = useHailClient(connection, anchorWallet, idl);
  const { state, refresh } = useGlobal(client);
  const expectedCluster = process.env.NEXT_PUBLIC_EXPECTED_CLUSTER;
  const inferredCluster = inferClusterFromEndpoint(connection?.rpcEndpoint);
  const networkOk = !expectedCluster || expectedCluster === inferredCluster;
  const { play, enterWeekly, claimWeekly, playState, lastTx } = useActions(client, wallet, refresh, networkOk);

  const weekId = BigInt(state?.gs?.currentWeekId?.toString?.() || "0");
  const weeklyCloseTs = Number(state?.gs?.weeklyCloseTs?.toString?.() || "0");

  return (
    <main className="container">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h1>$HAIL — THE LAST PLAY</h1>
        <WalletMultiButton />
      </div>
      {!networkOk && (
        <div className="card" style={{ marginTop: 12, borderColor: "#b45309" }}>
          <strong>Wrong network</strong>
          <div className="muted" style={{ marginTop: 4 }}>
            Connected to {inferredCluster}. Expected {expectedCluster}. Actions are disabled.
          </div>
        </div>
      )}

      <div className="grid" style={{ marginTop: 20 }}>
        <PlayPanel mainPotRaw={state?.mainBal || 0n} onPlay={play} playState={playState} disabled={!networkOk} />
        <HailMaryPanel
          weeklyPotRaw={state?.weeklyBal || 0n}
          weeklyCloseTs={weeklyCloseTs}
          weeklyRound={state?.weeklyRound || null}
          walletPk={wallet.publicKey}
          onEnter={enterWeekly}
          onClaim={claimWeekly}
          weekId={weekId}
          disabled={!networkOk}
        />
      </div>

      <div style={{ marginTop: 20 }}>
        <div className="muted" style={{marginTop:8}}>Weekly entry count: {state?.weeklyEntry?.entriesCount?.toString?.() || "0"}</div>
        {lastTx && (
          <div className="muted" style={{ marginTop: 8 }}>
            {lastTx.label ? `${lastTx.label}: ` : "Last tx: "}
            {lastTx.sig ? (
              <a href={explorerTxUrl(lastTx.sig, connection?.rpcEndpoint)} target="_blank" rel="noreferrer">
                {lastTx.sig.slice(0, 10)}…
              </a>
            ) : (
              "error"
            )}
            {lastTx.error ? ` — ${lastTx.error}` : ""}
          </div>
        )}

        <StatsPanel
          totalBurnedRaw={BigInt(state?.gs?.totalBurned?.toString?.() || "0")}
          mainPotRaw={state?.mainBal || 0n}
          weeklyPotRaw={state?.weeklyBal || 0n}
        />
      </div>
    </main>
  );
}
