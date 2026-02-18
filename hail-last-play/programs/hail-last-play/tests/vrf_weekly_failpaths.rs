use anchor_lang::{AccountDeserialize, AccountSerialize, Discriminator, InstructionData, ToAccountMetas};
use hail_last_play::{InitializeArgs, InstantPlayRequest, WeeklyParticipants, WeeklyRound};
use solana_program_test::*;
use solana_sdk::{
    account::Account,
    instruction::Instruction,
    pubkey::Pubkey,
    program_pack::Pack,
    rent::Rent,
    signature::{Keypair, Signer},
    sysvar,
    transaction::Transaction,
    transport::TransportError,
};
use solana_system_interface::{instruction as system_instruction, program as system_program};
use spl_token::state::Mint;
use std::path::PathBuf;
use std::process::Command;
use std::sync::Once;

const MAX_WEEKLY_WINNERS: usize = 10;
const MAX_WEEKLY_CANDIDATES: usize = 64;

fn program_id() -> Pubkey {
    hail_last_play::id()
}

static BUILD_BPF_ONCE: Once = Once::new();

fn ensure_bpf_built() {
    BUILD_BPF_ONCE.call_once(|| {
        let manifest_dir = PathBuf::from(env!("CARGO_MANIFEST_DIR"));
        let root = manifest_dir
            .parent()
            .and_then(|p| p.parent())
            .expect("failed to find workspace root");
        let bpf_out_dir = root.join("target/deploy");
        std::env::set_var("BPF_OUT_DIR", &bpf_out_dir);
        let so_path = bpf_out_dir.join("hail_last_play.so");
        let should_rebuild = match std::fs::metadata(&so_path)
            .and_then(|meta| meta.modified())
        {
            Ok(so_modified) => {
                let lib_rs = manifest_dir.join("src/lib.rs");
                let manifest_toml = manifest_dir.join("Cargo.toml");
                let newer = |path: &PathBuf| {
                    std::fs::metadata(path)
                        .and_then(|meta| meta.modified())
                        .map(|modified| modified > so_modified)
                        .unwrap_or(true)
                };
                newer(&lib_rs) || newer(&manifest_toml)
            }
            Err(_) => true,
        };
        if !should_rebuild {
            return;
        }
        let status = Command::new("anchor")
            .arg("build")
            .current_dir(root)
            .status()
            .expect("failed to run anchor build");
        assert!(status.success(), "anchor build failed");
    });
}

fn program_test() -> ProgramTest {
    ensure_bpf_built();
    let mut program_test = ProgramTest::new("hail_last_play", program_id(), None);
    program_test.prefer_bpf(true);
    program_test
}

fn global_state_pda(mint: &Pubkey) -> (Pubkey, u8) {
    Pubkey::find_program_address(&[b"global-state", mint.as_ref()], &program_id())
}

fn main_pot_pda(mint: &Pubkey) -> (Pubkey, u8) {
    Pubkey::find_program_address(&[b"main-pot", mint.as_ref()], &program_id())
}

fn weekly_pot_pda(mint: &Pubkey) -> (Pubkey, u8) {
    Pubkey::find_program_address(&[b"weekly-pot", mint.as_ref()], &program_id())
}

fn weekly_participants_pda(week_id: u64) -> (Pubkey, u8) {
    Pubkey::find_program_address(&[b"weekly-participants", &week_id.to_le_bytes()], &program_id())
}

fn weekly_round_pda(week_id: u64) -> (Pubkey, u8) {
    Pubkey::find_program_address(&[b"weekly-round", &week_id.to_le_bytes()], &program_id())
}

fn weekly_entry_pda(week_id: u64, player: &Pubkey) -> (Pubkey, u8) {
    Pubkey::find_program_address(
        &[b"weekly-entry", &week_id.to_le_bytes(), player.as_ref()],
        &program_id(),
    )
}

fn play_request_pda(player: &Pubkey, play_id: u64) -> (Pubkey, u8) {
    Pubkey::find_program_address(
        &[b"instant-play", player.as_ref(), &play_id.to_le_bytes()],
        &program_id(),
    )
}

fn assert_custom_error(err: TransportError, code: u32) {
    match err {
        TransportError::TransactionError(solana_sdk::transaction::TransactionError::InstructionError(
            _,
            solana_sdk::instruction::InstructionError::Custom(c),
        )) => assert_eq!(c, code),
        other => panic!("unexpected error: {other:?}"),
    }
}

fn hail_error_code(err: hail_last_play::HailError) -> u32 {
    anchor_lang::error::ERROR_CODE_OFFSET + err as u32
}

async fn latest_blockhash(ctx: &mut ProgramTestContext) -> solana_sdk::hash::Hash {
    ctx.banks_client.get_latest_blockhash().await.unwrap()
}

async fn transfer_lamports(ctx: &mut ProgramTestContext, to: &Pubkey, lamports: u64) {
    let ix = system_instruction::transfer(&ctx.payer.pubkey(), to, lamports);
    let blockhash = latest_blockhash(ctx).await;
    let tx = Transaction::new_signed_with_payer(
        &[ix],
        Some(&ctx.payer.pubkey()),
        &[&ctx.payer],
        blockhash,
    );
    ctx.banks_client.process_transaction(tx).await.unwrap();
}

async fn create_mint(
    ctx: &mut ProgramTestContext,
    mint: &Keypair,
    mint_authority: &Pubkey,
    decimals: u8,
) {
    let rent = ctx.banks_client.get_rent().await.unwrap();
    let lamports = rent.minimum_balance(Mint::LEN);
    let create_ix = system_instruction::create_account(
        &ctx.payer.pubkey(),
        &mint.pubkey(),
        lamports,
        Mint::LEN as u64,
        &spl_token::id(),
    );
    let init_ix = spl_token::instruction::initialize_mint(
        &spl_token::id(),
        &mint.pubkey(),
        mint_authority,
        None,
        decimals,
    )
    .unwrap();
    let blockhash = latest_blockhash(ctx).await;
    let tx = Transaction::new_signed_with_payer(
        &[create_ix, init_ix],
        Some(&ctx.payer.pubkey()),
        &[&ctx.payer, mint],
        blockhash,
    );
    ctx.banks_client.process_transaction(tx).await.unwrap();
}

async fn create_token_account_and_mint(
    ctx: &mut ProgramTestContext,
    mint: &Pubkey,
    owner: &Keypair,
    mint_authority: &Keypair,
    amount: u64,
) -> Pubkey {
    let token_account = Keypair::new();
    let rent = ctx.banks_client.get_rent().await.unwrap();
    let lamports = rent.minimum_balance(spl_token::state::Account::LEN);
    let create_ix = system_instruction::create_account(
        &ctx.payer.pubkey(),
        &token_account.pubkey(),
        lamports,
        spl_token::state::Account::LEN as u64,
        &spl_token::id(),
    );
    let init_ix = spl_token::instruction::initialize_account3(
        &spl_token::id(),
        &token_account.pubkey(),
        mint,
        &owner.pubkey(),
    )
    .unwrap();
    let mint_to_ix = spl_token::instruction::mint_to(
        &spl_token::id(),
        mint,
        &token_account.pubkey(),
        &mint_authority.pubkey(),
        &[],
        amount,
    )
    .unwrap();
    let blockhash = latest_blockhash(ctx).await;
    let tx = Transaction::new_signed_with_payer(
        &[create_ix, init_ix, mint_to_ix],
        Some(&ctx.payer.pubkey()),
        &[&ctx.payer, &token_account, mint_authority],
        blockhash,
    );
    ctx.banks_client.process_transaction(tx).await.unwrap();
    token_account.pubkey()
}

async fn initialize_program(
    ctx: &mut ProgramTestContext,
    admin: &Keypair,
    mint: &Pubkey,
    vrf_authority: &Pubkey,
    weekly_winner_count: u8,
) {
    let (global_state, _) = global_state_pda(mint);
    let (main_pot_vault, _) = main_pot_pda(mint);
    let (weekly_pot_vault, _) = weekly_pot_pda(mint);
    let args = InitializeArgs {
        buffer_bps: 2000,
        main_cap_bps: 400,
        weekly_cap_bps: 500,
        weekly_payout_bps: 6000,
        max_weekly_entries: 5,
        weekly_winner_count,
        weekly_close_ts: 0,
        vrf_authority: *vrf_authority,
    };
    let ix = Instruction {
        program_id: program_id(),
        accounts: hail_last_play::accounts::Initialize {
            admin: admin.pubkey(),
            hail_mint: *mint,
            global_state,
            main_pot_vault,
            weekly_pot_vault,
            token_program: spl_token::id(),
            system_program: system_program::id(),
            rent: sysvar::rent::id(),
        }
        .to_account_metas(None),
        data: hail_last_play::instruction::Initialize { args }.data(),
    };
    let blockhash = latest_blockhash(ctx).await;
    let tx = Transaction::new_signed_with_payer(
        &[ix],
        Some(&ctx.payer.pubkey()),
        &[&ctx.payer, admin],
        blockhash,
    );
    ctx.banks_client.process_transaction(tx).await.unwrap();
}

async fn enter_weekly(
    ctx: &mut ProgramTestContext,
    mint: &Pubkey,
    player: &Keypair,
    player_token: &Pubkey,
    stake: u64,
) {
    let week_id = 0u64;
    let (global_state, _) = global_state_pda(mint);
    let (weekly_pot_vault, _) = weekly_pot_pda(mint);
    let (weekly_entry, _) = weekly_entry_pda(week_id, &player.pubkey());
    let (weekly_participants, _) = weekly_participants_pda(week_id);
    let ix = Instruction {
        program_id: program_id(),
        accounts: hail_last_play::accounts::EnterWeekly {
            player: player.pubkey(),
            player_token: *player_token,
            global_state,
            hail_mint: *mint,
            weekly_pot_vault,
            weekly_entry,
            weekly_participants,
            token_program: spl_token::id(),
            system_program: system_program::id(),
        }
        .to_account_metas(None),
        data: hail_last_play::instruction::EnterWeekly { stake }.data(),
    };
    let blockhash = latest_blockhash(ctx).await;
    let tx = Transaction::new_signed_with_payer(
        &[ix],
        Some(&ctx.payer.pubkey()),
        &[&ctx.payer, player],
        blockhash,
    );
    ctx.banks_client.process_transaction(tx).await.unwrap();
}

async fn resolve_weekly(
    ctx: &mut ProgramTestContext,
    mint: &Pubkey,
    vrf_signer: &Keypair,
    payer: &Keypair,
    random: u64,
) -> std::result::Result<(), TransportError> {
    let week_id = 0u64;
    let (global_state, _) = global_state_pda(mint);
    let (weekly_round, _) = weekly_round_pda(week_id);
    let (weekly_participants, _) = weekly_participants_pda(week_id);
    let (weekly_pot_vault, _) = weekly_pot_pda(mint);
    let ix = Instruction {
        program_id: program_id(),
        accounts: hail_last_play::accounts::ResolveWeekly {
            vrf_callback_authority: vrf_signer.pubkey(),
            global_state,
            hail_mint: *mint,
            weekly_round,
            weekly_participants,
            weekly_pot_vault,
            payer: payer.pubkey(),
            token_program: spl_token::id(),
            system_program: system_program::id(),
        }
        .to_account_metas(None),
        data: hail_last_play::instruction::ResolveWeekly { random_u64: random }.data(),
    };
    let blockhash = latest_blockhash(ctx).await;
    let tx = Transaction::new_signed_with_payer(
        &[ix],
        Some(&payer.pubkey()),
        &[payer, vrf_signer],
        blockhash,
    );
    ctx.banks_client.process_transaction(tx).await.map_err(Into::into)
}

async fn resolve_instant(
    ctx: &mut ProgramTestContext,
    mint: &Pubkey,
    vrf_signer: &Keypair,
    play_request: &Pubkey,
    player: &Pubkey,
    player_token: &Pubkey,
    random: u64,
) -> std::result::Result<(), TransportError> {
    let (global_state, _) = global_state_pda(mint);
    let (main_pot_vault, _) = main_pot_pda(mint);
    let ix = Instruction {
        program_id: program_id(),
        accounts: hail_last_play::accounts::ResolveInstant {
            vrf_callback_authority: vrf_signer.pubkey(),
            global_state,
            hail_mint: *mint,
            play_request: *play_request,
            player: *player,
            player_token: *player_token,
            main_pot_vault,
            token_program: spl_token::id(),
        }
        .to_account_metas(None),
        data: hail_last_play::instruction::ResolveInstant { random_u64: random }.data(),
    };
    let blockhash = latest_blockhash(ctx).await;
    let tx = Transaction::new_signed_with_payer(
        &[ix],
        Some(&ctx.payer.pubkey()),
        &[&ctx.payer, vrf_signer],
        blockhash,
    );
    ctx.banks_client.process_transaction(tx).await.map_err(Into::into)
}

async fn play_instant(
    ctx: &mut ProgramTestContext,
    mint: &Pubkey,
    player: &Keypair,
    player_token: &Pubkey,
    play_id: u64,
    stake: u64,
) -> Pubkey {
    let (global_state, _) = global_state_pda(mint);
    let (main_pot_vault, _) = main_pot_pda(mint);
    let (play_request, _) = play_request_pda(&player.pubkey(), play_id);
    let ix = Instruction {
        program_id: program_id(),
        accounts: hail_last_play::accounts::PlayInstant {
            player: player.pubkey(),
            player_token: *player_token,
            global_state,
            hail_mint: *mint,
            main_pot_vault,
            play_request,
            token_program: spl_token::id(),
            system_program: system_program::id(),
        }
        .to_account_metas(None),
        data: hail_last_play::instruction::PlayInstant {
            tier: hail_last_play::Tier::Short,
            stake,
            play_id,
        }
        .data(),
    };
    let blockhash = latest_blockhash(ctx).await;
    let tx = Transaction::new_signed_with_payer(
        &[ix],
        Some(&ctx.payer.pubkey()),
        &[&ctx.payer, player],
        blockhash,
    );
    ctx.banks_client.process_transaction(tx).await.unwrap();
    play_request
}

async fn fetch_account<T: AccountDeserialize>(ctx: &mut ProgramTestContext, key: &Pubkey) -> T {
    let account = ctx.banks_client.get_account(*key).await.unwrap().unwrap();
    T::try_deserialize(&mut account.data.as_slice()).unwrap()
}

fn make_weekly_round_account(resolved: bool, week_id: u64, bump: u8) -> Vec<u8> {
    let winners = [Pubkey::default(); MAX_WEEKLY_WINNERS];
    let round = WeeklyRound {
        bump,
        week_id,
        close_ts: 0,
        resolved,
        random_seed: 0,
        pot_snapshot: 0,
        payout_pool: 0,
        per_winner_amount: 0,
        winners_remaining: 0,
        winners,
        claimed_bitmap: 0,
    };
    let mut data = Vec::new();
    round.try_serialize(&mut data).unwrap();
    if data.len() < 8 + WeeklyRound::MAX_SIZE {
        data.resize(8 + WeeklyRound::MAX_SIZE, 0);
    }
    data
}

fn make_play_request_account(player: Pubkey, request_id: u64, bump: u8) -> Vec<u8> {
    let req = InstantPlayRequest {
        bump,
        request_id,
        player,
        tier: hail_last_play::Tier::Short,
        stake: 1_000_000,
        created_ts: 0,
        resolved: false,
        payout: 0,
    };
    let mut data = Vec::new();
    req.try_serialize(&mut data).unwrap();
    if data.len() < 8 + InstantPlayRequest::MAX_SIZE {
        data.resize(8 + InstantPlayRequest::MAX_SIZE, 0);
    }
    data
}

fn make_weekly_participants_locked_account(week_id: u64, bump: u8) -> Vec<u8> {
    let participants = [Pubkey::default(); MAX_WEEKLY_CANDIDATES];
    let acc = WeeklyParticipants {
        bump,
        week_id,
        count: 0,
        initialized: 1,
        locked: 1,
        participants,
    };
    let mut data = Vec::new();
    data.extend_from_slice(WeeklyParticipants::DISCRIMINATOR);
    data.extend_from_slice(bytemuck::bytes_of(&acc));
    if data.len() < 8 + WeeklyParticipants::MAX_SIZE {
        data.resize(8 + WeeklyParticipants::MAX_SIZE, 0);
    }
    data
}

#[tokio::test]
async fn unauthorized_vrf_resolve_instant_fails() {
    let program_test = program_test();
    let mut ctx = program_test.start_with_context().await;

    let mint = Keypair::new();
    let admin = Keypair::new();
    let mint_authority = Keypair::new();
    let vrf_authority = Keypair::new();
    let bad_vrf = Keypair::new();
    let player = Keypair::new();

    transfer_lamports(&mut ctx, &admin.pubkey(), 2_000_000_000).await;
    transfer_lamports(&mut ctx, &player.pubkey(), 2_000_000_000).await;

    create_mint(&mut ctx, &mint, &mint_authority.pubkey(), 6).await;
    initialize_program(&mut ctx, &admin, &mint.pubkey(), &vrf_authority.pubkey(), 2).await;
    let player_token =
        create_token_account_and_mint(&mut ctx, &mint.pubkey(), &player, &mint_authority, 5_000_000)
            .await;

    let play_request =
        play_instant(&mut ctx, &mint.pubkey(), &player, &player_token, 1, 1_000_000).await;
    let err = resolve_instant(
        &mut ctx,
        &mint.pubkey(),
        &bad_vrf,
        &play_request,
        &player.pubkey(),
        &player_token,
        1,
    )
    .await
    .unwrap_err();
    assert_custom_error(err, hail_error_code(hail_last_play::HailError::UnauthorizedVrf));
}

#[tokio::test]
async fn unauthorized_vrf_resolve_weekly_fails() {
    let program_test = program_test();
    let mut ctx = program_test.start_with_context().await;

    let mint = Keypair::new();
    let admin = Keypair::new();
    let mint_authority = Keypair::new();
    let vrf_authority = Keypair::new();
    let bad_vrf = Keypair::new();
    let player = Keypair::new();

    transfer_lamports(&mut ctx, &admin.pubkey(), 2_000_000_000).await;
    transfer_lamports(&mut ctx, &player.pubkey(), 2_000_000_000).await;

    create_mint(&mut ctx, &mint, &mint_authority.pubkey(), 6).await;
    initialize_program(&mut ctx, &admin, &mint.pubkey(), &vrf_authority.pubkey(), 2).await;
    let player_token =
        create_token_account_and_mint(&mut ctx, &mint.pubkey(), &player, &mint_authority, 5_000_000)
            .await;

    enter_weekly(&mut ctx, &mint.pubkey(), &player, &player_token, 1_000_000).await;
    let err = resolve_weekly(&mut ctx, &mint.pubkey(), &bad_vrf, &admin, 99)
        .await
        .unwrap_err();
    assert_custom_error(err, hail_error_code(hail_last_play::HailError::UnauthorizedVrf));
}

#[tokio::test]
async fn weekly_claim_before_resolve_fails() {
    let mint = Keypair::new();
    let admin = Keypair::new();
    let mint_authority = Keypair::new();
    let vrf_authority = Keypair::new();
    let player = Keypair::new();

    let (weekly_round, bump) = weekly_round_pda(0);
    let round_data = make_weekly_round_account(false, 0, bump);

    let mut program_test = program_test();
    program_test.add_account(
        weekly_round,
        Account {
            lamports: Rent::default().minimum_balance(round_data.len()),
            data: round_data,
            owner: program_id(),
            ..Account::default()
        },
    );

    let mut ctx = program_test.start_with_context().await;

    transfer_lamports(&mut ctx, &admin.pubkey(), 2_000_000_000).await;
    transfer_lamports(&mut ctx, &player.pubkey(), 2_000_000_000).await;

    create_mint(&mut ctx, &mint, &mint_authority.pubkey(), 6).await;
    initialize_program(&mut ctx, &admin, &mint.pubkey(), &vrf_authority.pubkey(), 2).await;
    let player_token =
        create_token_account_and_mint(&mut ctx, &mint.pubkey(), &player, &mint_authority, 5_000_000)
            .await;
    enter_weekly(&mut ctx, &mint.pubkey(), &player, &player_token, 1_000_000).await;

    let (global_state, _) = global_state_pda(&mint.pubkey());
    let (weekly_entry, _) = weekly_entry_pda(0, &player.pubkey());
    let (weekly_pot_vault, _) = weekly_pot_pda(&mint.pubkey());
    let ata = player_token;

    let ix = Instruction {
        program_id: program_id(),
        accounts: hail_last_play::accounts::ClaimWeeklyPrize {
            player: player.pubkey(),
            player_token: ata,
            global_state,
            hail_mint: mint.pubkey(),
            weekly_round,
            weekly_entry,
            weekly_pot_vault,
            token_program: spl_token::id(),
        }
        .to_account_metas(None),
        data: hail_last_play::instruction::ClaimWeeklyPrize { winner_index: 0 }.data(),
    };
    let blockhash = latest_blockhash(&mut ctx).await;
    let tx = Transaction::new_signed_with_payer(
        &[ix],
        Some(&ctx.payer.pubkey()),
        &[&ctx.payer, &player],
        blockhash,
    );
    let err = ctx.banks_client.process_transaction(tx).await.unwrap_err().into();
    assert_custom_error(err, hail_error_code(hail_last_play::HailError::NotResolved));
}

#[tokio::test]
async fn claim_invalid_winner_index_fails() {
    let program_test = program_test();
    let mut ctx = program_test.start_with_context().await;

    let mint = Keypair::new();
    let admin = Keypair::new();
    let mint_authority = Keypair::new();
    let vrf_authority = Keypair::new();
    let player = Keypair::new();
    let player2 = Keypair::new();

    transfer_lamports(&mut ctx, &admin.pubkey(), 2_000_000_000).await;
    transfer_lamports(&mut ctx, &player.pubkey(), 2_000_000_000).await;
    transfer_lamports(&mut ctx, &player2.pubkey(), 2_000_000_000).await;

    create_mint(&mut ctx, &mint, &mint_authority.pubkey(), 6).await;
    initialize_program(&mut ctx, &admin, &mint.pubkey(), &vrf_authority.pubkey(), 2).await;

    let player_token =
        create_token_account_and_mint(&mut ctx, &mint.pubkey(), &player, &mint_authority, 5_000_000)
            .await;
    let player2_token =
        create_token_account_and_mint(&mut ctx, &mint.pubkey(), &player2, &mint_authority, 5_000_000)
            .await;
    enter_weekly(&mut ctx, &mint.pubkey(), &player, &player_token, 1_000_000).await;
    enter_weekly(&mut ctx, &mint.pubkey(), &player2, &player2_token, 1_000_000).await;

    resolve_weekly(&mut ctx, &mint.pubkey(), &vrf_authority, &admin, 77)
        .await
        .unwrap();

    let (global_state, _) = global_state_pda(&mint.pubkey());
    let (weekly_round, _) = weekly_round_pda(0);
    let (weekly_entry, _) = weekly_entry_pda(0, &player.pubkey());
    let (weekly_pot_vault, _) = weekly_pot_pda(&mint.pubkey());
    let ata = player_token;
    let ix = Instruction {
        program_id: program_id(),
        accounts: hail_last_play::accounts::ClaimWeeklyPrize {
            player: player.pubkey(),
            player_token: ata,
            global_state,
            hail_mint: mint.pubkey(),
            weekly_round,
            weekly_entry,
            weekly_pot_vault,
            token_program: spl_token::id(),
        }
        .to_account_metas(None),
        data: hail_last_play::instruction::ClaimWeeklyPrize { winner_index: 2 }.data(),
    };
    let blockhash = latest_blockhash(&mut ctx).await;
    let tx = Transaction::new_signed_with_payer(
        &[ix],
        Some(&ctx.payer.pubkey()),
        &[&ctx.payer, &player],
        blockhash,
    );
    let err = ctx.banks_client.process_transaction(tx).await.unwrap_err().into();
    assert_custom_error(err, hail_error_code(hail_last_play::HailError::InvalidWinnerIndex));
}

#[tokio::test]
async fn resolve_weekly_insufficient_participants_fails() {
    let program_test = program_test();
    let mut ctx = program_test.start_with_context().await;

    let mint = Keypair::new();
    let admin = Keypair::new();
    let mint_authority = Keypair::new();
    let vrf_authority = Keypair::new();
    let player = Keypair::new();

    transfer_lamports(&mut ctx, &admin.pubkey(), 2_000_000_000).await;
    transfer_lamports(&mut ctx, &player.pubkey(), 2_000_000_000).await;

    create_mint(&mut ctx, &mint, &mint_authority.pubkey(), 6).await;
    initialize_program(&mut ctx, &admin, &mint.pubkey(), &vrf_authority.pubkey(), 2).await;
    let player_token =
        create_token_account_and_mint(&mut ctx, &mint.pubkey(), &player, &mint_authority, 5_000_000)
            .await;
    enter_weekly(&mut ctx, &mint.pubkey(), &player, &player_token, 1_000_000).await;

    let err = resolve_weekly(&mut ctx, &mint.pubkey(), &vrf_authority, &admin, 123)
        .await
        .unwrap_err();
    assert_custom_error(err, hail_error_code(hail_last_play::HailError::InsufficientCandidates));
}

#[tokio::test]
async fn enter_after_participants_locked_fails() {
    let mint = Keypair::new();
    let admin = Keypair::new();
    let mint_authority = Keypair::new();
    let vrf_authority = Keypair::new();
    let player = Keypair::new();

    let (participants_pda, bump) = weekly_participants_pda(0);
    let data = make_weekly_participants_locked_account(0, bump);

    let mut program_test = program_test();
    program_test.add_account(
        participants_pda,
        Account {
            lamports: Rent::default().minimum_balance(8 + WeeklyParticipants::MAX_SIZE),
            data,
            owner: program_id(),
            ..Account::default()
        },
    );
    let mut ctx = program_test.start_with_context().await;

    transfer_lamports(&mut ctx, &admin.pubkey(), 2_000_000_000).await;
    transfer_lamports(&mut ctx, &player.pubkey(), 2_000_000_000).await;

    create_mint(&mut ctx, &mint, &mint_authority.pubkey(), 6).await;
    initialize_program(&mut ctx, &admin, &mint.pubkey(), &vrf_authority.pubkey(), 2).await;
    let player_token =
        create_token_account_and_mint(&mut ctx, &mint.pubkey(), &player, &mint_authority, 5_000_000)
            .await;

    let err = {
        let week_id = 0u64;
        let (global_state, _) = global_state_pda(&mint.pubkey());
        let (weekly_pot_vault, _) = weekly_pot_pda(&mint.pubkey());
        let (weekly_entry, _) = weekly_entry_pda(week_id, &player.pubkey());
        let ata = player_token;
        let ix = Instruction {
            program_id: program_id(),
            accounts: hail_last_play::accounts::EnterWeekly {
                player: player.pubkey(),
                player_token: ata,
                global_state,
                hail_mint: mint.pubkey(),
                weekly_pot_vault,
                weekly_entry,
                weekly_participants: participants_pda,
                token_program: spl_token::id(),
                system_program: system_program::id(),
            }
            .to_account_metas(None),
            data: hail_last_play::instruction::EnterWeekly { stake: 1_000_000 }.data(),
        };
        let blockhash = latest_blockhash(&mut ctx).await;
        let tx = Transaction::new_signed_with_payer(
            &[ix],
            Some(&ctx.payer.pubkey()),
            &[&ctx.payer, &player],
            blockhash,
        );
        ctx.banks_client.process_transaction(tx).await.unwrap_err().into()
    };
    assert_custom_error(err, hail_error_code(hail_last_play::HailError::ParticipantsLocked));
}

#[tokio::test]
async fn pda_spoof_play_request_is_rejected() {
    let mint = Keypair::new();
    let admin = Keypair::new();
    let mint_authority = Keypair::new();
    let vrf_authority = Keypair::new();
    let player = Keypair::new();

    let fake_play = Keypair::new();
    let (expected_pda, bump) = play_request_pda(&player.pubkey(), 42);
    let fake_data = make_play_request_account(player.pubkey(), 42, bump);

    let mut program_test = program_test();
    program_test.add_account(
        fake_play.pubkey(),
        Account {
            lamports: Rent::default().minimum_balance(fake_data.len()),
            data: fake_data,
            owner: program_id(),
            ..Account::default()
        },
    );
    let mut ctx = program_test.start_with_context().await;

    transfer_lamports(&mut ctx, &admin.pubkey(), 2_000_000_000).await;
    transfer_lamports(&mut ctx, &player.pubkey(), 2_000_000_000).await;

    create_mint(&mut ctx, &mint, &mint_authority.pubkey(), 6).await;
    initialize_program(&mut ctx, &admin, &mint.pubkey(), &vrf_authority.pubkey(), 2).await;
    let player_token =
        create_token_account_and_mint(&mut ctx, &mint.pubkey(), &player, &mint_authority, 5_000_000)
            .await;

    let err = resolve_instant(
        &mut ctx,
        &mint.pubkey(),
        &vrf_authority,
        &fake_play.pubkey(),
        &player.pubkey(),
        &player_token,
        1,
    )
    .await
    .unwrap_err();
    assert_custom_error(err, anchor_lang::error::ErrorCode::ConstraintSeeds as u32);
    let _ = expected_pda;
}

#[tokio::test]
async fn pda_spoof_weekly_round_is_rejected() {
    let mint = Keypair::new();
    let admin = Keypair::new();
    let mint_authority = Keypair::new();
    let vrf_authority = Keypair::new();
    let player = Keypair::new();

    let fake_round = Keypair::new();
    let (expected_round, bump) = weekly_round_pda(0);
    let round_data = make_weekly_round_account(true, 0, bump);

    let mut program_test = program_test();
    program_test.add_account(
        fake_round.pubkey(),
        Account {
            lamports: Rent::default().minimum_balance(round_data.len()),
            data: round_data,
            owner: program_id(),
            ..Account::default()
        },
    );
    let mut ctx = program_test.start_with_context().await;

    transfer_lamports(&mut ctx, &admin.pubkey(), 2_000_000_000).await;
    transfer_lamports(&mut ctx, &player.pubkey(), 2_000_000_000).await;

    create_mint(&mut ctx, &mint, &mint_authority.pubkey(), 6).await;
    initialize_program(&mut ctx, &admin, &mint.pubkey(), &vrf_authority.pubkey(), 2).await;
    let player_token =
        create_token_account_and_mint(&mut ctx, &mint.pubkey(), &player, &mint_authority, 5_000_000)
            .await;
    enter_weekly(&mut ctx, &mint.pubkey(), &player, &player_token, 1_000_000).await;

    let (global_state, _) = global_state_pda(&mint.pubkey());
    let (weekly_entry, _) = weekly_entry_pda(0, &player.pubkey());
    let (weekly_pot_vault, _) = weekly_pot_pda(&mint.pubkey());
    let ata = player_token;
    let ix = Instruction {
        program_id: program_id(),
        accounts: hail_last_play::accounts::ClaimWeeklyPrize {
            player: player.pubkey(),
            player_token: ata,
            global_state,
            hail_mint: mint.pubkey(),
            weekly_round: fake_round.pubkey(),
            weekly_entry,
            weekly_pot_vault,
            token_program: spl_token::id(),
        }
        .to_account_metas(None),
        data: hail_last_play::instruction::ClaimWeeklyPrize { winner_index: 0 }.data(),
    };
    let blockhash = latest_blockhash(&mut ctx).await;
    let tx = Transaction::new_signed_with_payer(
        &[ix],
        Some(&ctx.payer.pubkey()),
        &[&ctx.payer, &player],
        blockhash,
    );
    let err = ctx.banks_client.process_transaction(tx).await.unwrap_err().into();
    assert_custom_error(err, anchor_lang::error::ErrorCode::ConstraintSeeds as u32);
    let _ = expected_round;
}

#[tokio::test]
async fn weekly_resolve_and_claim_once_succeeds_then_fails() {
    let program_test = program_test();
    let mut ctx = program_test.start_with_context().await;

    let mint = Keypair::new();
    let admin = Keypair::new();
    let mint_authority = Keypair::new();
    let vrf_authority = Keypair::new();
    let player = Keypair::new();
    let player2 = Keypair::new();

    transfer_lamports(&mut ctx, &admin.pubkey(), 2_000_000_000).await;
    transfer_lamports(&mut ctx, &player.pubkey(), 2_000_000_000).await;
    transfer_lamports(&mut ctx, &player2.pubkey(), 2_000_000_000).await;

    create_mint(&mut ctx, &mint, &mint_authority.pubkey(), 6).await;
    initialize_program(&mut ctx, &admin, &mint.pubkey(), &vrf_authority.pubkey(), 2).await;
    let player_token =
        create_token_account_and_mint(&mut ctx, &mint.pubkey(), &player, &mint_authority, 5_000_000)
            .await;
    let player2_token =
        create_token_account_and_mint(&mut ctx, &mint.pubkey(), &player2, &mint_authority, 5_000_000)
            .await;
    enter_weekly(&mut ctx, &mint.pubkey(), &player, &player_token, 1_000_000).await;
    enter_weekly(&mut ctx, &mint.pubkey(), &player2, &player2_token, 1_000_000).await;

    resolve_weekly(&mut ctx, &mint.pubkey(), &vrf_authority, &admin, 55)
        .await
        .unwrap();

    let (weekly_round, _) = weekly_round_pda(0);
    let round: WeeklyRound = fetch_account(&mut ctx, &weekly_round).await;
    let winner_index = round
        .winners
        .iter()
        .position(|k| *k == player.pubkey())
        .expect("player should be a winner");

    let (global_state, _) = global_state_pda(&mint.pubkey());
    let (weekly_entry, _) = weekly_entry_pda(0, &player.pubkey());
    let (weekly_pot_vault, _) = weekly_pot_pda(&mint.pubkey());
    let ata = player_token;
    let ix = Instruction {
        program_id: program_id(),
        accounts: hail_last_play::accounts::ClaimWeeklyPrize {
            player: player.pubkey(),
            player_token: ata,
            global_state,
            hail_mint: mint.pubkey(),
            weekly_round,
            weekly_entry,
            weekly_pot_vault,
            token_program: spl_token::id(),
        }
        .to_account_metas(None),
        data: hail_last_play::instruction::ClaimWeeklyPrize {
            winner_index: winner_index as u8,
        }
        .data(),
    };
    let blockhash = latest_blockhash(&mut ctx).await;
    let tx = Transaction::new_signed_with_payer(
        &[ix],
        Some(&ctx.payer.pubkey()),
        &[&ctx.payer, &player],
        blockhash,
    );
    ctx.banks_client.process_transaction(tx).await.unwrap();

    let blockhash = latest_blockhash(&mut ctx).await;
    let ix2 = Instruction {
        program_id: program_id(),
        accounts: hail_last_play::accounts::ClaimWeeklyPrize {
            player: player.pubkey(),
            player_token: ata,
            global_state,
            hail_mint: mint.pubkey(),
            weekly_round,
            weekly_entry,
            weekly_pot_vault,
            token_program: spl_token::id(),
        }
        .to_account_metas(None),
        data: hail_last_play::instruction::ClaimWeeklyPrize {
            winner_index: winner_index as u8,
        }
        .data(),
    };
    let tx2 = Transaction::new_signed_with_payer(
        &[ix2],
        Some(&ctx.payer.pubkey()),
        &[&ctx.payer, &player],
        blockhash,
    );
    let err = ctx.banks_client.process_transaction(tx2).await.unwrap_err().into();
    assert_custom_error(err, hail_error_code(hail_last_play::HailError::AlreadyClaimed));
}
