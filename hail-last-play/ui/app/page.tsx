"use client";

import { useMemo } from "react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import idl from "@/idl/hail_last_play.json";
import { useActions, useGlobal, useHailClient } from "@/lib/hooks";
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
  const { play, enterWeekly, claimWeekly, playState } = useActions(client, wallet, refresh);

  const weekId = BigInt(state?.gs?.currentWeekId?.toString?.() || "0");
  const weeklyCloseTs = Number(state?.gs?.weeklyCloseTs?.toString?.() || "0");

  return (
    <main className="container">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h1>$HAIL — THE LAST PLAY</h1>
        <WalletMultiButton />
      </div>

      <div className="grid" style={{ marginTop: 20 }}>
        <PlayPanel mainPotRaw={state?.mainBal || 0n} onPlay={play} playState={playState} />
        <HailMaryPanel
          weeklyPotRaw={state?.weeklyBal || 0n}
          weeklyCloseTs={weeklyCloseTs}
          weeklyRound={state?.weeklyRound || null}
          walletPk={wallet.publicKey}
          onEnter={enterWeekly}
          onClaim={claimWeekly}
          weekId={weekId}
        />
      </div>

      <div style={{ marginTop: 20 }}>
        <div className="muted" style={{marginTop:8}}>Weekly entry count: {state?.weeklyEntry?.entriesCount?.toString?.() || "0"}</div>

        <StatsPanel
          totalBurnedRaw={BigInt(state?.gs?.totalBurned?.toString?.() || "0")}
          mainPotRaw={state?.mainBal || 0n}
          weeklyPotRaw={state?.weeklyBal || 0n}
        />
      </div>
    </main>
  );
}
