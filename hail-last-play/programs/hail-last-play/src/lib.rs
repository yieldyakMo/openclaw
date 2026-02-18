use anchor_lang::prelude::*;
use anchor_spl::token::{self, Burn, Mint, Token, TokenAccount, Transfer};

declare_id!("CZ4ZTHC1oLBHYqetb5RX2Lq6bPbpMVgTPoJ3nqzDy4S4");

const BPS_DENOMINATOR: u64 = 10_000;
const BURN_BPS: u64 = 3_300;
const DEFAULT_BUFFER_BPS: u16 = 2_000; // 20%
const DEFAULT_MAIN_CAP_BPS: u16 = 400; // 4%
const DEFAULT_WEEKLY_CAP_BPS: u16 = 500; // 5%
const DEFAULT_MAX_WEEKLY_ENTRIES: u8 = 5;
const DEFAULT_WEEKLY_WINNERS: u8 = 10;
const DEFAULT_WEEKLY_PAYOUT_BPS: u16 = 6_000; // 60%
const MAX_WEEKLY_WINNERS: usize = 10;
const MAX_WEEKLY_CANDIDATES: usize = 64;
const SECONDS_PER_WEEK: i64 = 7 * 24 * 60 * 60;


fn split_burn_and_pot(stake: u64) -> Result<(u64, u64)> {
    let burn_amount = stake
        .checked_mul(BURN_BPS)
        .ok_or(HailError::MathOverflow)?
        / BPS_DENOMINATOR;
    let pot_amount = stake.checked_sub(burn_amount).ok_or(HailError::MathOverflow)?;
    Ok((burn_amount, pot_amount))
}

fn calc_available_pot(pot: u64, buffer_bps: u16) -> Result<u64> {
    let unlocked_bps = (BPS_DENOMINATOR as u64)
        .checked_sub(buffer_bps as u64)
        .ok_or(HailError::MathOverflow)?;
    let v = pot
        .checked_mul(unlocked_bps)
        .ok_or(HailError::MathOverflow)?;
    Ok(v / BPS_DENOMINATOR)
}

fn calc_main_win_extra(desired_extra: u64, pot: u64, buffer_bps: u16, main_cap_bps: u16) -> Result<u64> {
    let available = calc_available_pot(pot, buffer_bps)?;
    let cap = pot
        .checked_mul(main_cap_bps as u64)
        .ok_or(HailError::MathOverflow)?
        / BPS_DENOMINATOR;
    Ok(desired_extra.min(available).min(cap))
}


fn validate_winner_set(winners: &[Pubkey; MAX_WEEKLY_WINNERS], active_count: u8) -> Result<()> {
    let n = active_count as usize;
    require!(n > 0 && n <= MAX_WEEKLY_WINNERS, HailError::InvalidConfig);
    for i in 0..n {
        require!(winners[i] != Pubkey::default(), HailError::InvalidWinnerSet);
        for j in (i + 1)..n {
            require!(winners[i] != winners[j], HailError::InvalidWinnerSet);
        }
    }
    Ok(())
}

fn winner_bit(index: u8) -> Result<u16> {
    1u16
        .checked_shl(index as u32)
        .ok_or(HailError::MathOverflow.into())
}


fn score_candidate(seed: u64, candidate: &Pubkey) -> u64 {
    let mut score = seed;
    for b in candidate.as_ref().iter() {
        score = score.rotate_left(7) ^ (*b as u64);
        score = score.wrapping_mul(0x9E37_79B1_85EB_CA87);
    }
    score
}

fn derive_winners_from_candidates(
    random_u64: u64,
    candidates: &[Pubkey; MAX_WEEKLY_CANDIDATES],
    candidate_count: u8,
    winner_count: u8,
) -> Result<[Pubkey; MAX_WEEKLY_WINNERS]> {
    let n = winner_count as usize;
    require!(n > 0 && n <= MAX_WEEKLY_WINNERS, HailError::InvalidConfig);

    let mut seen: Vec<Pubkey> = Vec::with_capacity(MAX_WEEKLY_CANDIDATES);
    let mut scored: Vec<(u64, Pubkey)> = Vec::with_capacity(MAX_WEEKLY_CANDIDATES);

    for i in 0..(candidate_count as usize).min(MAX_WEEKLY_CANDIDATES) {
        let pk = &candidates[i];
        if *pk == Pubkey::default() {
            continue;
        }
        if seen.iter().any(|s| s == pk) {
            continue;
        }
        seen.push(*pk);
        scored.push((score_candidate(random_u64, pk), *pk));
    }

    require!(scored.len() >= n, HailError::InsufficientCandidates);

    scored.sort_by(|a, b| b.0.cmp(&a.0));

    let mut winners = [Pubkey::default(); MAX_WEEKLY_WINNERS];
    for i in 0..n {
        winners[i] = scored[i].1;
    }

    Ok(winners)
}

#[program]
pub mod hail_last_play {
    use super::*;

    pub fn initialize(
        ctx: Context<Initialize>,
        args: InitializeArgs,
    ) -> Result<()> {
        require!(args.buffer_bps < BPS_DENOMINATOR as u16, HailError::InvalidConfig);
        require!(args.main_cap_bps < BPS_DENOMINATOR as u16, HailError::InvalidConfig);
        require!(args.weekly_cap_bps < BPS_DENOMINATOR as u16, HailError::InvalidConfig);
        require!(args.weekly_winner_count as usize <= MAX_WEEKLY_WINNERS, HailError::InvalidConfig);
        require!(args.weekly_close_ts >= 0, HailError::InvalidConfig);

        let state = &mut ctx.accounts.global_state;
        state.bump = ctx.bumps.global_state;
        state.hail_mint = ctx.accounts.hail_mint.key();
        state.admin = ctx.accounts.admin.key();
        state.vrf_authority = args.vrf_authority;
        state.main_pot_vault = ctx.accounts.main_pot_vault.key();
        state.weekly_pot_vault = ctx.accounts.weekly_pot_vault.key();
        state.total_burned = 0;
        state.buffer_bps = args.buffer_bps;
        state.main_cap_bps = args.main_cap_bps;
        state.weekly_cap_bps = args.weekly_cap_bps;
        state.weekly_payout_bps = args.weekly_payout_bps;
        state.max_weekly_entries = args.max_weekly_entries;
        state.weekly_winner_count = args.weekly_winner_count;
        state.weekly_close_ts = args.weekly_close_ts;
        state.current_week_id = 0;

        emit!(Initialized {
            hail_mint: state.hail_mint,
            admin: state.admin,
            vrf_authority: state.vrf_authority,
            weekly_close_ts: state.weekly_close_ts,
        });

        Ok(())
    }

    pub fn set_config(ctx: Context<SetConfig>, args: SetConfigArgs) -> Result<()> {
        let state = &mut ctx.accounts.global_state;

        if let Some(v) = args.buffer_bps {
            require!(v < BPS_DENOMINATOR as u16, HailError::InvalidConfig);
            state.buffer_bps = v;
        }
        if let Some(v) = args.main_cap_bps {
            require!(v < BPS_DENOMINATOR as u16, HailError::InvalidConfig);
            state.main_cap_bps = v;
        }
        if let Some(v) = args.weekly_cap_bps {
            require!(v < BPS_DENOMINATOR as u16, HailError::InvalidConfig);
            state.weekly_cap_bps = v;
        }
        if let Some(v) = args.weekly_payout_bps {
            require!(v <= BPS_DENOMINATOR as u16, HailError::InvalidConfig);
            state.weekly_payout_bps = v;
        }
        if let Some(v) = args.max_weekly_entries {
            require!(v > 0, HailError::InvalidConfig);
            state.max_weekly_entries = v;
        }
        if let Some(v) = args.weekly_winner_count {
            require!(v > 0 && (v as usize) <= MAX_WEEKLY_WINNERS, HailError::InvalidConfig);
            state.weekly_winner_count = v;
        }
        if let Some(v) = args.weekly_close_ts {
            require!(v >= 0, HailError::InvalidConfig);
            state.weekly_close_ts = v;
        }
        if let Some(v) = args.vrf_authority {
            state.vrf_authority = v;
        }

        Ok(())
    }

    pub fn play_instant(ctx: Context<PlayInstant>, tier: Tier, stake: u64, play_id: u64) -> Result<()> {
        require!(stake > 0, HailError::InvalidStake);

        let play = &mut ctx.accounts.play_request;
        play.bump = ctx.bumps.play_request;
        play.player = ctx.accounts.player.key();
        play.request_id = play_id;
        play.tier = tier;
        play.stake = stake;
        play.created_ts = Clock::get()?.unix_timestamp;
        play.resolved = false;
        play.payout = 0;

        token::transfer(
            CpiContext::new(
                ctx.accounts.token_program.to_account_info(),
                Transfer {
                    from: ctx.accounts.player_token.to_account_info(),
                    to: ctx.accounts.main_pot_vault.to_account_info(),
                    authority: ctx.accounts.player.to_account_info(),
                },
            ),
            stake,
        )?;

        emit!(InstantPlaySubmitted {
            player: play.player,
            tier,
            stake,
            created_ts: play.created_ts,
        });

        Ok(())
    }

    pub fn resolve_instant(
        ctx: Context<ResolveInstant>,
        random_u64: u64,
    ) -> Result<()> {
        let play = &mut ctx.accounts.play_request;
        require!(!play.resolved, HailError::AlreadyResolved);

        let state = &mut ctx.accounts.global_state;
        require_keys_eq!(ctx.accounts.vrf_callback_authority.key(), state.vrf_authority, HailError::UnauthorizedVrf);
        let tier = play.tier;
        let roll = (random_u64 % 10_000) as u16;

        let (outcome, multiplier_bps): (InstantOutcome, u64) = match tier {
            Tier::Short => {
                if roll < 2_500 {
                    (InstantOutcome::Win, 11_500)
                } else if roll < 9_000 {
                    (InstantOutcome::Push, 10_000)
                } else {
                    (InstantOutcome::Lose, 0)
                }
            }
            Tier::Deep => {
                if roll < 1_500 {
                    (InstantOutcome::Win, 16_000)
                } else if roll < 5_000 {
                    (InstantOutcome::Push, 10_000)
                } else {
                    (InstantOutcome::Lose, 0)
                }
            }
        };

        let stake = play.stake;
        let mut payout = 0_u64;
        let mut extra = 0_u64;
        let mut desired_extra = 0_u64;

        match outcome {
            InstantOutcome::Win => {
                let multiplier_minus = multiplier_bps
                    .checked_sub(10_000)
                    .ok_or(HailError::MathOverflow)?;
                desired_extra = (stake
                    .checked_mul(multiplier_minus)
                    .ok_or(HailError::MathOverflow)?)
                    / 10_000;

                let pot = ctx.accounts.main_pot_vault.amount;
                extra = calc_main_win_extra(desired_extra, pot, state.buffer_bps, state.main_cap_bps)?;
                payout = stake.checked_add(extra).ok_or(HailError::MathOverflow)?;
            }
            InstantOutcome::Push => {
                payout = stake;
            }
            InstantOutcome::Lose => {
                let (burn_amount, pot_amount) = split_burn_and_pot(stake)?;

                let seeds: &[&[u8]] = &[
                    b"global-state",
                    state.hail_mint.as_ref(),
                    &[state.bump],
                ];

                token::burn(
                    CpiContext::new_with_signer(
                        ctx.accounts.token_program.to_account_info(),
                        Burn {
                            mint: ctx.accounts.hail_mint.to_account_info(),
                            from: ctx.accounts.main_pot_vault.to_account_info(),
                            authority: state.to_account_info(),
                        },
                        &[seeds],
                    ),
                    burn_amount,
                )?;

                state.total_burned = state
                    .total_burned
                    .checked_add(burn_amount)
                    .ok_or(HailError::MathOverflow)?;

                require!(pot_amount > 0, HailError::MathOverflow);
            }
        }

        if payout > 0 {
            let seeds: &[&[u8]] = &[
                b"global-state",
                state.hail_mint.as_ref(),
                &[state.bump],
            ];
            token::transfer(
                CpiContext::new_with_signer(
                    ctx.accounts.token_program.to_account_info(),
                    Transfer {
                        from: ctx.accounts.main_pot_vault.to_account_info(),
                        to: ctx.accounts.player_token.to_account_info(),
                        authority: state.to_account_info(),
                    },
                    &[seeds],
                ),
                payout,
            )?;
        }

        play.resolved = true;
        play.payout = payout;

        emit!(InstantPlayResolved {
            player: play.player,
            tier,
            stake,
            payout,
            outcome,
            extra,
            capped: matches!(outcome, InstantOutcome::Win) && extra < desired_extra,
        });

        Ok(())
    }

    pub fn enter_weekly(ctx: Context<EnterWeekly>, stake: u64) -> Result<()> {
        require!(stake > 0, HailError::InvalidStake);

        let state = &mut ctx.accounts.global_state;
        let entry = &mut ctx.accounts.weekly_entry;
        let mut participants = if ctx.accounts.weekly_participants.load().is_ok() {
            ctx.accounts.weekly_participants.load_mut()?
        } else {
            ctx.accounts.weekly_participants.load_init()?
        };

        require!(entry.entries_count < state.max_weekly_entries, HailError::WeeklyEntryLimitReached);

        if participants.initialized == 0 {
            participants.bump = ctx.bumps.weekly_participants;
            participants.week_id = state.current_week_id;
            participants.count = 0;
            participants.initialized = 1;
            participants.locked = 0;
            participants.participants.fill(Pubkey::default());
        }
        require!(participants.week_id == state.current_week_id, HailError::WrongWeek);
        require!(participants.locked == 0, HailError::ParticipantsLocked);

        token::transfer(
            CpiContext::new(
                ctx.accounts.token_program.to_account_info(),
                Transfer {
                    from: ctx.accounts.player_token.to_account_info(),
                    to: ctx.accounts.weekly_pot_vault.to_account_info(),
                    authority: ctx.accounts.player.to_account_info(),
                },
            ),
            stake,
        )?;

        let (burn_amount, net_to_pot) = split_burn_and_pot(stake)?;

        let seeds: &[&[u8]] = &[
            b"global-state",
            state.hail_mint.as_ref(),
            &[state.bump],
        ];

        token::burn(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.to_account_info(),
                Burn {
                    mint: ctx.accounts.hail_mint.to_account_info(),
                    from: ctx.accounts.weekly_pot_vault.to_account_info(),
                    authority: state.to_account_info(),
                },
                &[seeds],
            ),
            burn_amount,
        )?;

        state.total_burned = state
            .total_burned
            .checked_add(burn_amount)
            .ok_or(HailError::MathOverflow)?;

        if entry.entries_count == 0 {
            entry.bump = ctx.bumps.weekly_entry;
            entry.player = ctx.accounts.player.key();
            entry.week_id = state.current_week_id;
            entry.claimable = 0;
            entry.claimed = false;
        }

        entry.entries_count = entry.entries_count.checked_add(1).ok_or(HailError::MathOverflow)?;
        entry.total_stake = entry.total_stake.checked_add(stake).ok_or(HailError::MathOverflow)?;

        let mut exists = false;
        for i in 0..participants.count as usize {
            if participants.participants[i] == entry.player {
                exists = true;
                break;
            }
        }
        if !exists {
            require!((participants.count as usize) < MAX_WEEKLY_CANDIDATES, HailError::TooManyParticipants);
            let idx = participants.count as usize;
            participants.participants[idx] = entry.player;
            participants.count = participants.count.checked_add(1).ok_or(HailError::MathOverflow)?;
        }

        emit!(WeeklyEntryCreated {
            week_id: state.current_week_id,
            player: entry.player,
            stake,
            burn_amount,
            net_to_pot,
            entries_count: entry.entries_count,
        });

        Ok(())
    }

    pub fn trigger_weekly_resolve(ctx: Context<TriggerWeeklyResolve>) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        require!(now >= ctx.accounts.global_state.weekly_close_ts, HailError::WeeklyStillOpen);
        Ok(())
    }

    pub fn resolve_weekly(ctx: Context<ResolveWeekly>, random_u64: u64) -> Result<()> {
        let state = &mut ctx.accounts.global_state;
        require_keys_eq!(ctx.accounts.vrf_callback_authority.key(), state.vrf_authority, HailError::UnauthorizedVrf);
        let round = &mut ctx.accounts.weekly_round;
        let mut participants = ctx.accounts.weekly_participants.load_mut()?;

        require!(!round.resolved, HailError::AlreadyResolved);
        require!(participants.week_id == state.current_week_id, HailError::WrongWeek);
        require!(participants.count >= state.weekly_winner_count, HailError::InsufficientCandidates);

        let pot = ctx.accounts.weekly_pot_vault.amount;
        let payout_pool = pot
            .checked_mul(state.weekly_payout_bps as u64)
            .ok_or(HailError::MathOverflow)?
            / BPS_DENOMINATOR;
        let per_winner = payout_pool
            .checked_div(state.weekly_winner_count as u64)
            .ok_or(HailError::MathOverflow)?;

        let winners = derive_winners_from_candidates(random_u64, &participants.participants, participants.count, state.weekly_winner_count)?;
        validate_winner_set(&winners, state.weekly_winner_count)?;

        round.bump = ctx.bumps.weekly_round;
        round.week_id = state.current_week_id;
        round.close_ts = state.weekly_close_ts;
        round.resolved = true;
        round.random_seed = random_u64;
        round.pot_snapshot = pot;
        round.payout_pool = payout_pool;
        round.per_winner_amount = per_winner;
        round.winners_remaining = state.weekly_winner_count;
        round.winners = winners;
        round.claimed_bitmap = 0;
        participants.locked = 1;

        state.current_week_id = state.current_week_id.checked_add(1).ok_or(HailError::MathOverflow)?;
        state.weekly_close_ts = state
            .weekly_close_ts
            .checked_add(SECONDS_PER_WEEK)
            .ok_or(HailError::MathOverflow)?;

        emit!(WeeklyResolved {
            week_id: round.week_id,
            payout_pool,
            per_winner,
            random_seed: random_u64,
        });

        Ok(())
    }

    pub fn claim_weekly_prize(ctx: Context<ClaimWeeklyPrize>, winner_index: u8) -> Result<()> {
        let state = &ctx.accounts.global_state;
        let round = &mut ctx.accounts.weekly_round;
        let entry = &mut ctx.accounts.weekly_entry;

        require!(round.resolved, HailError::NotResolved);
        require!(!entry.claimed, HailError::AlreadyClaimed);
        require!(round.winners_remaining > 0, HailError::NoWinnersRemaining);
        require!(entry.week_id == round.week_id, HailError::WrongWeek);

        require!((winner_index as usize) < state.weekly_winner_count as usize, HailError::InvalidWinnerIndex);
        require!(round.winners[winner_index as usize] == entry.player, HailError::NotWinner);
        let bit = winner_bit(winner_index)?;
        require!(round.claimed_bitmap & bit == 0, HailError::AlreadyClaimed);

        let cap = round
            .payout_pool
            .checked_mul(state.weekly_cap_bps as u64)
            .ok_or(HailError::MathOverflow)?
            / BPS_DENOMINATOR;
        let payout = round.per_winner_amount.min(cap);

        let seeds: &[&[u8]] = &[
            b"global-state",
            state.hail_mint.as_ref(),
            &[state.bump],
        ];
        token::transfer(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.to_account_info(),
                Transfer {
                    from: ctx.accounts.weekly_pot_vault.to_account_info(),
                    to: ctx.accounts.player_token.to_account_info(),
                    authority: ctx.accounts.global_state.to_account_info(),
                },
                &[seeds],
            ),
            payout,
        )?;

        entry.claimed = true;
        entry.claimable = payout;
        round.winners_remaining = round.winners_remaining.saturating_sub(1);
        round.claimed_bitmap |= bit;

        emit!(WeeklyClaimed {
            week_id: round.week_id,
            player: entry.player,
            amount: payout,
        });

        Ok(())
    }
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq)]
pub enum Tier {
    Short,
    Deep,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq)]
pub enum InstantOutcome {
    Win,
    Push,
    Lose,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct InitializeArgs {
    pub buffer_bps: u16,
    pub main_cap_bps: u16,
    pub weekly_cap_bps: u16,
    pub weekly_payout_bps: u16,
    pub max_weekly_entries: u8,
    pub weekly_winner_count: u8,
    pub weekly_close_ts: i64,
    pub vrf_authority: Pubkey,
}

impl Default for InitializeArgs {
    fn default() -> Self {
        Self {
            buffer_bps: DEFAULT_BUFFER_BPS,
            main_cap_bps: DEFAULT_MAIN_CAP_BPS,
            weekly_cap_bps: DEFAULT_WEEKLY_CAP_BPS,
            weekly_payout_bps: DEFAULT_WEEKLY_PAYOUT_BPS,
            max_weekly_entries: DEFAULT_MAX_WEEKLY_ENTRIES,
            weekly_winner_count: DEFAULT_WEEKLY_WINNERS,
            weekly_close_ts: 0,
            vrf_authority: Pubkey::default(),
        }
    }
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Default)]
pub struct SetConfigArgs {
    pub buffer_bps: Option<u16>,
    pub main_cap_bps: Option<u16>,
    pub weekly_cap_bps: Option<u16>,
    pub weekly_payout_bps: Option<u16>,
    pub max_weekly_entries: Option<u8>,
    pub weekly_winner_count: Option<u8>,
    pub weekly_close_ts: Option<i64>,
    pub vrf_authority: Option<Pubkey>,
}

#[derive(Accounts)]
#[instruction(args: InitializeArgs)]
pub struct Initialize<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    pub hail_mint: Account<'info, Mint>,

    #[account(
        init,
        payer = admin,
        space = 8 + GlobalState::MAX_SIZE,
        seeds = [b"global-state", hail_mint.key().as_ref()],
        bump
    )]
    pub global_state: Account<'info, GlobalState>,

    #[account(
        init,
        payer = admin,
        token::mint = hail_mint,
        token::authority = global_state,
        seeds = [b"main-pot", hail_mint.key().as_ref()],
        bump
    )]
    pub main_pot_vault: Account<'info, TokenAccount>,

    #[account(
        init,
        payer = admin,
        token::mint = hail_mint,
        token::authority = global_state,
        seeds = [b"weekly-pot", hail_mint.key().as_ref()],
        bump
    )]
    pub weekly_pot_vault: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
    pub rent: Sysvar<'info, Rent>,
}

#[derive(Accounts)]
pub struct SetConfig<'info> {
    #[account(mut, address = global_state.admin)]
    pub admin: Signer<'info>,
    #[account(mut)]
    pub global_state: Account<'info, GlobalState>,
}

#[derive(Accounts)]
#[instruction(tier: Tier, stake: u64, play_id: u64)]
pub struct PlayInstant<'info> {
    #[account(mut)]
    pub player: Signer<'info>,
    #[account(
        mut,
        constraint = player_token.owner == player.key() @ HailError::InvalidTokenAccountOwner,
        constraint = player_token.mint == hail_mint.key() @ HailError::InvalidMint
    )]
    pub player_token: Account<'info, TokenAccount>,

    #[account(mut, has_one = hail_mint)]
    pub global_state: Account<'info, GlobalState>,
    #[account(mut)]
    pub hail_mint: Account<'info, Mint>,

    #[account(
        mut,
        constraint = main_pot_vault.key() == global_state.main_pot_vault @ HailError::InvalidVault
    )]
    pub main_pot_vault: Account<'info, TokenAccount>,

    #[account(
        init,
        payer = player,
        space = 8 + InstantPlayRequest::MAX_SIZE,
        seeds = [b"instant-play", player.key().as_ref(), &play_id.to_le_bytes()],
        bump
    )]
    pub play_request: Account<'info, InstantPlayRequest>,

    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct ResolveInstant<'info> {
    /// CHECK: will be restricted to VRF authority in next milestone.
    pub vrf_callback_authority: Signer<'info>,

    #[account(mut, has_one = hail_mint)]
    pub global_state: Account<'info, GlobalState>,
    #[account(mut)]
    pub hail_mint: Account<'info, Mint>,

    #[account(
        mut,
        seeds = [b"instant-play", play_request.player.as_ref(), &play_request.request_id.to_le_bytes()],
        bump = play_request.bump
    )]
    pub play_request: Account<'info, InstantPlayRequest>,

    #[account(mut, address = play_request.player)]
    pub player: SystemAccount<'info>,

    #[account(
        mut,
        constraint = player_token.owner == player.key() @ HailError::InvalidTokenAccountOwner,
        constraint = player_token.mint == hail_mint.key() @ HailError::InvalidMint
    )]
    pub player_token: Account<'info, TokenAccount>,

    #[account(
        mut,
        constraint = main_pot_vault.key() == global_state.main_pot_vault @ HailError::InvalidVault
    )]
    pub main_pot_vault: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
}

#[derive(Accounts)]
pub struct EnterWeekly<'info> {
    #[account(mut)]
    pub player: Signer<'info>,
    #[account(
        mut,
        constraint = player_token.owner == player.key() @ HailError::InvalidTokenAccountOwner,
        constraint = player_token.mint == hail_mint.key() @ HailError::InvalidMint
    )]
    pub player_token: Account<'info, TokenAccount>,

    #[account(mut, has_one = hail_mint)]
    pub global_state: Account<'info, GlobalState>,
    #[account(mut)]
    pub hail_mint: Account<'info, Mint>,

    #[account(
        mut,
        constraint = weekly_pot_vault.key() == global_state.weekly_pot_vault @ HailError::InvalidVault
    )]
    pub weekly_pot_vault: Account<'info, TokenAccount>,

    #[account(
        init_if_needed,
        payer = player,
        space = 8 + WeeklyEntry::MAX_SIZE,
        seeds = [b"weekly-entry", global_state.current_week_id.to_le_bytes().as_ref(), player.key().as_ref()],
        bump
    )]
    pub weekly_entry: Account<'info, WeeklyEntry>,

    #[account(
        init_if_needed,
        payer = player,
        space = 8 + WeeklyParticipants::MAX_SIZE,
        seeds = [b"weekly-participants", global_state.current_week_id.to_le_bytes().as_ref()],
        bump
    )]
    pub weekly_participants: AccountLoader<'info, WeeklyParticipants>,

    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct TriggerWeeklyResolve<'info> {
    pub global_state: Account<'info, GlobalState>,
}

#[derive(Accounts)]
pub struct ResolveWeekly<'info> {
    /// CHECK: will be restricted to VRF authority in next milestone.
    pub vrf_callback_authority: Signer<'info>,

    #[account(mut, has_one = hail_mint)]
    pub global_state: Account<'info, GlobalState>,
    pub hail_mint: Account<'info, Mint>,

    #[account(
        init,
        payer = payer,
        space = 8 + WeeklyRound::MAX_SIZE,
        seeds = [b"weekly-round", global_state.current_week_id.to_le_bytes().as_ref()],
        bump
    )]
    pub weekly_round: Box<Account<'info, WeeklyRound>>,

    #[account(
        mut,
        seeds = [b"weekly-participants", global_state.current_week_id.to_le_bytes().as_ref()],
        bump
    )]
    pub weekly_participants: AccountLoader<'info, WeeklyParticipants>,

    #[account(mut, constraint = weekly_pot_vault.key() == global_state.weekly_pot_vault @ HailError::InvalidVault)]
    pub weekly_pot_vault: Account<'info, TokenAccount>,

    #[account(mut)]
    pub payer: Signer<'info>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct ClaimWeeklyPrize<'info> {
    #[account(mut)]
    pub player: Signer<'info>,
    #[account(
        mut,
        constraint = player_token.owner == player.key() @ HailError::InvalidTokenAccountOwner,
        constraint = player_token.mint == hail_mint.key() @ HailError::InvalidMint
    )]
    pub player_token: Account<'info, TokenAccount>,

    #[account(has_one = hail_mint)]
    pub global_state: Account<'info, GlobalState>,
    pub hail_mint: Account<'info, Mint>,

    #[account(
        mut,
        seeds = [b"weekly-round", weekly_round.week_id.to_le_bytes().as_ref()],
        bump = weekly_round.bump
    )]
    pub weekly_round: Box<Account<'info, WeeklyRound>>,

    #[account(
        mut,
        seeds = [b"weekly-entry", weekly_round.week_id.to_le_bytes().as_ref(), player.key().as_ref()],
        bump = weekly_entry.bump
    )]
    pub weekly_entry: Account<'info, WeeklyEntry>,

    #[account(mut, constraint = weekly_pot_vault.key() == global_state.weekly_pot_vault @ HailError::InvalidVault)]
    pub weekly_pot_vault: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
}

#[account]
pub struct GlobalState {
    pub bump: u8,
    pub hail_mint: Pubkey,
    pub admin: Pubkey,
    pub vrf_authority: Pubkey,
    pub main_pot_vault: Pubkey,
    pub weekly_pot_vault: Pubkey,
    pub total_burned: u64,
    pub buffer_bps: u16,
    pub main_cap_bps: u16,
    pub weekly_cap_bps: u16,
    pub weekly_payout_bps: u16,
    pub max_weekly_entries: u8,
    pub weekly_winner_count: u8,
    pub weekly_close_ts: i64,
    pub current_week_id: u64,
}

impl GlobalState {
    pub const MAX_SIZE: usize = 1 + 32 + 32 + 32 + 32 + 32 + 8 + 2 + 2 + 2 + 2 + 1 + 1 + 8 + 8;
}

#[account]
pub struct InstantPlayRequest {
    pub bump: u8,
    pub request_id: u64,
    pub player: Pubkey,
    pub tier: Tier,
    pub stake: u64,
    pub created_ts: i64,
    pub resolved: bool,
    pub payout: u64,
}

impl InstantPlayRequest {
    pub const MAX_SIZE: usize = 1 + 8 + 32 + 1 + 8 + 8 + 1 + 8;
}

#[account]
pub struct WeeklyEntry {
    pub bump: u8,
    pub week_id: u64,
    pub player: Pubkey,
    pub total_stake: u64,
    pub entries_count: u8,
    pub claimable: u64,
    pub claimed: bool,
}

impl WeeklyEntry {
    pub const MAX_SIZE: usize = 1 + 8 + 32 + 8 + 1 + 8 + 1;
}


#[account(zero_copy(unsafe))]
#[repr(C)]
pub struct WeeklyParticipants {
    pub bump: u8,
    pub week_id: u64,
    pub count: u8,
    pub initialized: u8,
    pub locked: u8,
    pub participants: [Pubkey; MAX_WEEKLY_CANDIDATES],
}

impl WeeklyParticipants {
    pub const MAX_SIZE: usize = std::mem::size_of::<WeeklyParticipants>();
}

#[account]
pub struct WeeklyRound {
    pub bump: u8,
    pub week_id: u64,
    pub close_ts: i64,
    pub resolved: bool,
    pub random_seed: u64,
    pub pot_snapshot: u64,
    pub payout_pool: u64,
    pub per_winner_amount: u64,
    pub winners_remaining: u8,
    pub winners: [Pubkey; MAX_WEEKLY_WINNERS],
    pub claimed_bitmap: u16,
}

impl WeeklyRound {
    pub const MAX_SIZE: usize = 1 + 8 + 8 + 1 + 8 + 8 + 8 + 8 + 1 + (32 * MAX_WEEKLY_WINNERS) + 2;
}

#[event]
pub struct Initialized {
    pub hail_mint: Pubkey,
    pub admin: Pubkey,
    pub vrf_authority: Pubkey,
    pub weekly_close_ts: i64,
}

#[event]
pub struct InstantPlaySubmitted {
    pub player: Pubkey,
    pub tier: Tier,
    pub stake: u64,
    pub created_ts: i64,
}

#[event]
pub struct InstantPlayResolved {
    pub player: Pubkey,
    pub tier: Tier,
    pub stake: u64,
    pub payout: u64,
    pub outcome: InstantOutcome,
    pub extra: u64,
    pub capped: bool,
}

#[event]
pub struct WeeklyEntryCreated {
    pub week_id: u64,
    pub player: Pubkey,
    pub stake: u64,
    pub burn_amount: u64,
    pub net_to_pot: u64,
    pub entries_count: u8,
}

#[event]
pub struct WeeklyResolved {
    pub week_id: u64,
    pub payout_pool: u64,
    pub per_winner: u64,
    pub random_seed: u64,
}

#[event]
pub struct WeeklyClaimed {
    pub week_id: u64,
    pub player: Pubkey,
    pub amount: u64,
}

#[error_code]
pub enum HailError {
    #[msg("Invalid configuration values")]
    InvalidConfig,
    #[msg("Stake must be greater than zero")]
    InvalidStake,
    #[msg("Math overflow")]
    MathOverflow,
    #[msg("Already resolved")]
    AlreadyResolved,
    #[msg("Invalid vault")]
    InvalidVault,
    #[msg("Weekly draw is still open")]
    WeeklyStillOpen,
    #[msg("Weekly entry limit reached")]
    WeeklyEntryLimitReached,
    #[msg("Weekly round not resolved")]
    NotResolved,
    #[msg("Already claimed")]
    AlreadyClaimed,
    #[msg("No winners remaining")]
    NoWinnersRemaining,
    #[msg("Wrong week entry")]
    WrongWeek,
    #[msg("Not a winner for this round")]
    NotWinner,
    #[msg("Unauthorized VRF callback authority")]
    UnauthorizedVrf,
    #[msg("Invalid token account owner")]
    InvalidTokenAccountOwner,
    #[msg("Invalid mint for token account")]
    InvalidMint,
    #[msg("Invalid weekly winner set")]
    InvalidWinnerSet,
    #[msg("Invalid winner index")]
    InvalidWinnerIndex,
    #[msg("Insufficient weekly candidates to derive winners")]
    InsufficientCandidates,
    #[msg("Too many weekly participants for configured bound")]
    TooManyParticipants,
    #[msg("Weekly participants are locked for this round")]
    ParticipantsLocked,
}


#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn split_is_exact_33_67_with_rounding_down() {
        let (burn, pot) = split_burn_and_pot(100).unwrap();
        assert_eq!(burn, 33);
        assert_eq!(pot, 67);

        let (burn2, pot2) = split_burn_and_pot(1_000_001).unwrap();
        assert_eq!(burn2 + pot2, 1_000_001);
    }

    #[test]
    fn extra_payout_is_buffer_and_cap_limited() {
        let extra = calc_main_win_extra(1_000_000, 10_000_000, 2_000, 400).unwrap();
        // available = 8_000_000, cap = 400_000 => cap wins
        assert_eq!(extra, 400_000);

        let extra2 = calc_main_win_extra(100_000, 10_000_000, 2_000, 400).unwrap();
        assert_eq!(extra2, 100_000);
    }

    #[test]
    fn weekly_payout_pool_is_60_percent_default() {
        let pot = 5_000_000u64;
        let payout_pool = pot * DEFAULT_WEEKLY_PAYOUT_BPS as u64 / BPS_DENOMINATOR;
        assert_eq!(payout_pool, 3_000_000);
    }

    #[test]
    fn winner_set_rejects_duplicates() {
        let p = Pubkey::new_unique();
        let mut winners = [Pubkey::default(); MAX_WEEKLY_WINNERS];
        winners[0] = p;
        winners[1] = p;
        assert!(validate_winner_set(&winners, 2).is_err());
    }

    #[test]
    fn winner_bitmap_bit_math() {
        assert_eq!(winner_bit(0).unwrap(), 1);
        assert_eq!(winner_bit(9).unwrap(), 512);
    }

    #[test]
    fn derive_winners_is_deterministic_and_unique() {
        let mut cands = [Pubkey::default(); MAX_WEEKLY_CANDIDATES];
        for i in 0..12 {
            cands[i] = Pubkey::new_unique();
        }
        let w1 = derive_winners_from_candidates(42, &cands, 12, 10).unwrap();
        let w2 = derive_winners_from_candidates(42, &cands, 12, 10).unwrap();
        assert_eq!(w1, w2);
        for i in 0..10 {
            assert_ne!(w1[i], Pubkey::default());
            for j in (i + 1)..10 {
                assert_ne!(w1[i], w1[j]);
            }
        }
    }

    #[test]
    fn derive_winners_are_from_candidate_set() {
        let mut cands = [Pubkey::default(); MAX_WEEKLY_CANDIDATES];
        for i in 0..20 {
            cands[i] = Pubkey::new_unique();
        }
        let winners = derive_winners_from_candidates(7, &cands, 20, 10).unwrap();
        for i in 0..10 {
            assert!(cands[..20].contains(&winners[i]));
        }
    }

    #[test]
    fn derive_winners_fails_with_insufficient_candidates() {
        let mut cands = [Pubkey::default(); MAX_WEEKLY_CANDIDATES];
        for i in 0..3 {
            cands[i] = Pubkey::new_unique();
        }
        assert!(derive_winners_from_candidates(7, &cands, 3, 5).is_err());
    }

    #[test]
    fn split_burn_and_pot_never_exceeds_stake() {
        for stake in [1u64, 2, 3, 10, 999, 10_001, 1_000_000] {
            let (burn, pot) = split_burn_and_pot(stake).unwrap();
            assert_eq!(burn + pot, stake);
        }
    }

    #[test]
    fn main_win_extra_never_exceeds_available_or_cap() {
        let extra = calc_main_win_extra(2_000_000, 5_000_000, 2_000, 400).unwrap();
        // available = 4_000_000, cap = 200_000
        assert_eq!(extra, 200_000);
    }
}
