"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import * as anchor from "@coral-xyz/anchor";
import { Transaction } from "@solana/web3.js";
import { HailClient } from "./hailClient";

export function useHailClient(connection: any, wallet: anchor.Wallet | null, idl: any) {
  return useMemo(() => {
    if (!wallet) return null;
    const provider = new anchor.AnchorProvider(connection, wallet, { commitment: "confirmed" });
    return new HailClient(provider, idl);
  }, [connection, wallet, idl]);
}

export function useGlobal(client: HailClient | null) {
  const [state, setState] = useState<any>(null);
  const refresh = useCallback(async () => {
    if (!client) return;
    const gs = await client.fetchGlobalState();
    const [mainPotVault] = client.mainPotVaultPda();
    const [weeklyPotVault] = client.weeklyPotVaultPda();
    const [mainBal, weeklyBal] = await Promise.all([
      client.provider.connection.getTokenAccountBalance(mainPotVault),
      client.provider.connection.getTokenAccountBalance(weeklyPotVault),
    ]);
    const weekId = BigInt(gs.currentWeekId?.toString?.() || "0");
    const [weeklyRoundPda] = client.weeklyRoundPda(weekId);
    const [weeklyEntryPda] = client.weeklyEntryPda(weekId, client.provider.wallet.publicKey);
    const weeklyRound = await (client.program.account as any).weeklyRound.fetchNullable(weeklyRoundPda).catch(() => null);
    const weeklyEntry = await (client.program.account as any).weeklyEntry.fetchNullable(weeklyEntryPda).catch(() => null);
    setState({ gs, mainBal: BigInt(mainBal.value.amount), weeklyBal: BigInt(weeklyBal.value.amount), weeklyRound, weeklyEntry });
  }, [client]);

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 12000);
    return () => clearInterval(t);
  }, [refresh]);

  return { state, refresh };
}

export function useActions(client: HailClient | null, wallet: any, refresh: () => Promise<void>) {
  const [playState, setPlayState] = useState<any>({ status: "idle" });

  const sendIx = async (ix: any) => {
    const tx = new Transaction().add(ix);
    tx.feePayer = wallet.publicKey;
    tx.recentBlockhash = (await client.provider.connection.getLatestBlockhash()).blockhash;
    const sig = await wallet.sendTransaction(tx, client.provider.connection);
    await client.provider.connection.confirmTransaction(sig, "confirmed");
    return sig;
  };

  const play = async (tier: "short" | "deep", stakeRaw: bigint) => {
    if (!client || !wallet?.publicKey) return;
    setPlayState({ status: "submitting" });
    const playId = BigInt(Date.now());
    const ix = await client.ixPlayInstant(
      wallet.publicKey,
      tier === "short" ? { short: {} } : { deep: {} },
      new anchor.BN(stakeRaw.toString()),
      playId
    );
    const sig = await sendIx(ix);
    setPlayState({ status: "pending_vrf", sig });
    await refresh();
    return { sig, playId };
  };

  const enterWeekly = async (weekId: bigint, stakeRaw: bigint) => {
    if (!client || !wallet?.publicKey) return;
    const ix = await client.ixEnterWeekly(wallet.publicKey, weekId, new anchor.BN(stakeRaw.toString()));
    await sendIx(ix);
    await refresh();
  };

  const claimWeekly = async (weekId: bigint, winnerIndex: number) => {
    if (!client || !wallet?.publicKey) return;
    const ix = await client.ixClaimWeeklyPrize(wallet.publicKey, weekId, winnerIndex);
    await sendIx(ix);
    await refresh();
  };

  return { play, enterWeekly, claimWeekly, playState };
}
