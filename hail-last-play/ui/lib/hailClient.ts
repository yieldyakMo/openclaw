import * as anchor from "@coral-xyz/anchor";
import { PublicKey, SystemProgram } from "@solana/web3.js";
import { TOKEN_PROGRAM_ID, getAssociatedTokenAddressSync } from "@solana/spl-token";

export const PROGRAM_ID = new PublicKey("CZ4ZTHC1oLBHYqetb5RX2Lq6bPbpMVgTPoJ3nqzDy4S4");
export const HAIL_MINT = new PublicKey("6xqzVsbU9s7yTdDz5xChyqGEiwYwL4SoEF9xiDZav9JY");

export class HailClient {
  provider: anchor.AnchorProvider;
  program: anchor.Program<any>;

  constructor(provider: anchor.AnchorProvider, idl: any) {
    this.provider = provider;
    this.program = new anchor.Program(idl, provider);
  }

  globalStatePda(): [PublicKey, number] {
    return PublicKey.findProgramAddressSync([Buffer.from("global-state"), HAIL_MINT.toBuffer()], PROGRAM_ID);
  }
  mainPotVaultPda(): [PublicKey, number] {
    return PublicKey.findProgramAddressSync([Buffer.from("main-pot"), HAIL_MINT.toBuffer()], PROGRAM_ID);
  }
  weeklyPotVaultPda(): [PublicKey, number] {
    return PublicKey.findProgramAddressSync([Buffer.from("weekly-pot"), HAIL_MINT.toBuffer()], PROGRAM_ID);
  }
  instantPlayPda(player: PublicKey, playId: bigint): [PublicKey, number] {
    const b = Buffer.alloc(8); b.writeBigUInt64LE(playId);
    return PublicKey.findProgramAddressSync([Buffer.from("instant-play"), player.toBuffer(), b], PROGRAM_ID);
  }
  weeklyEntryPda(weekId: bigint, player: PublicKey): [PublicKey, number] {
    const b = Buffer.alloc(8); b.writeBigUInt64LE(weekId);
    return PublicKey.findProgramAddressSync([Buffer.from("weekly-entry"), b, player.toBuffer()], PROGRAM_ID);
  }
  weeklyRoundPda(weekId: bigint): [PublicKey, number] {
    const b = Buffer.alloc(8); b.writeBigUInt64LE(weekId);
    return PublicKey.findProgramAddressSync([Buffer.from("weekly-round"), b], PROGRAM_ID);
  }
  weeklyParticipantsPda(weekId: bigint): [PublicKey, number] {
    const b = Buffer.alloc(8); b.writeBigUInt64LE(weekId);
    return PublicKey.findProgramAddressSync([Buffer.from("weekly-participants"), b], PROGRAM_ID);
  }
  playerAta(player: PublicKey) { return getAssociatedTokenAddressSync(HAIL_MINT, player); }

  async fetchGlobalState() {
    const [pda] = this.globalStatePda();
    return (this.program.account as any).globalState.fetch(pda);
  }

  async ixPlayInstant(player: PublicKey, tier: any, stake: anchor.BN, playId: bigint) {
    const [globalState] = this.globalStatePda();
    const [mainPotVault] = this.mainPotVaultPda();
    const [playRequest] = this.instantPlayPda(player, playId);
    return (this.program as any).methods.playInstant(tier, stake, new anchor.BN(playId.toString())).accounts({
      player, playerToken: this.playerAta(player), globalState, hailMint: HAIL_MINT, mainPotVault, playRequest,
      tokenProgram: TOKEN_PROGRAM_ID, systemProgram: SystemProgram.programId,
    }).instruction();
  }

  async ixEnterWeekly(player: PublicKey, weekId: bigint, stake: anchor.BN) {
    const [globalState] = this.globalStatePda();
    const [weeklyPotVault] = this.weeklyPotVaultPda();
    const [weeklyEntry] = this.weeklyEntryPda(weekId, player);
    const [weeklyParticipants] = this.weeklyParticipantsPda(weekId);
    return (this.program as any).methods.enterWeekly(stake).accounts({
      player, playerToken: this.playerAta(player), globalState, hailMint: HAIL_MINT,
      weeklyPotVault, weeklyEntry, weeklyParticipants,
      tokenProgram: TOKEN_PROGRAM_ID, systemProgram: SystemProgram.programId,
    }).instruction();
  }

  async ixClaimWeeklyPrize(player: PublicKey, weekId: bigint, winnerIndex: number) {
    const [globalState] = this.globalStatePda();
    const [weeklyRound] = this.weeklyRoundPda(weekId);
    const [weeklyEntry] = this.weeklyEntryPda(weekId, player);
    const [weeklyPotVault] = this.weeklyPotVaultPda();
    return (this.program as any).methods.claimWeeklyPrize(winnerIndex).accounts({
      player, playerToken: this.playerAta(player), globalState, hailMint: HAIL_MINT,
      weeklyRound, weeklyEntry, weeklyPotVault, tokenProgram: TOKEN_PROGRAM_ID,
    }).instruction();
  }
}
