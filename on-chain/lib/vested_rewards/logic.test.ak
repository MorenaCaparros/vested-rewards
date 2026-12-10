use aiken/interval
use cardano/address
use cardano/assets.{add, from_lovelace}
use cardano/transaction.{
  InlineDatum, Input, NoDatum, Output, OutputReference, Transaction, placeholder,
}
use vested_rewards/logic
use vested_rewards/types.{
  Attested, Condition, Heartbeat, Inactivity, Milestones, Rule,
}

const claimant = #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"

const other_key = #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"

const nft_policy = #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc"

const nft_name = "condition"

const condition_script =
  #"dddddddddddddddddddddddddddddddddddddddddddddddddddddddd"

fn ref(index: Int) -> OutputReference {
  OutputReference {
    transaction_id: #"0000000000000000000000000000000000000000000000000000000000000000",
    output_index: index,
  }
}

fn condition_input(condition: Condition, index: Int, with_nft: Bool) -> Input {
  let base = from_lovelace(2_000_000)
  Input {
    output_reference: ref(index),
    output: Output {
      address: address.from_script(condition_script),
      value: if with_nft {
        base |> add(nft_policy, nft_name, 1)
      } else {
        base
      },
      datum: InlineDatum(condition),
      reference_script: None,
    },
  }
}

fn claim_tx(
  condition: Condition,
  signers: List<ByteArray>,
  now: Int,
) -> Transaction {
  Transaction {
    ..placeholder,
    reference_inputs: [condition_input(condition, 0, True)],
    extra_signatories: signers,
    validity_range: interval.after(now),
  }
}

fn passes(rule: Rule, tx: Transaction) -> Bool {
  logic.gate_satisfied(
    claimant,
    condition_script,
    nft_policy,
    nft_name,
    rule,
    tx,
  )
}

// ------------------------- milestones (rewards campaign) ----------------------

test milestones_met_and_claimant_signed() {
  passes(
    Milestones { required: 2 },
    claim_tx(Attested { count: 2 }, [claimant], 1_000),
  )
}

test milestones_exceeded() {
  passes(
    Milestones { required: 2 },
    claim_tx(Attested { count: 5 }, [claimant], 1_000),
  )
}

test milestones_not_met() {
  !passes(
    Milestones { required: 3 },
    claim_tx(Attested { count: 2 }, [claimant], 1_000),
  )
}

test no_milestones_attested_yet() {
  !passes(
    Milestones { required: 1 },
    claim_tx(Attested { count: 0 }, [claimant], 1_000),
  )
}

// ----------------------------- who signs --------------------------------------

test claimant_did_not_sign() {
  !passes(
    Milestones { required: 1 },
    claim_tx(Attested { count: 1 }, [], 1_000),
  )
}

test someone_else_signed() {
  !passes(
    Milestones { required: 1 },
    claim_tx(Attested { count: 1 }, [other_key], 1_000),
  )
}

test claimant_signed_among_others() {
  passes(
    Milestones { required: 1 },
    claim_tx(Attested { count: 1 }, [other_key, claimant], 1_000),
  )
}

// ----------------------- inactivity (inheritance) -----------------------------

test inheritance_opens_after_grace() {
  passes(
    Inactivity { grace_ms: 100 },
    claim_tx(Heartbeat { last_checkin: 1_000 }, [claimant], 1_101),
  )
}

test inheritance_closed_at_exact_grace_end() {
  !passes(
    Inactivity { grace_ms: 100 },
    claim_tx(Heartbeat { last_checkin: 1_000 }, [claimant], 1_100),
  )
}

test inheritance_closed_before_grace() {
  !passes(
    Inactivity { grace_ms: 100 },
    claim_tx(Heartbeat { last_checkin: 1_000 }, [claimant], 1_050),
  )
}

test a_fresh_checkin_closes_the_gate_again() {
  // Heirs could claim at t=1_200 against the old check-in, but the owner
  // checked in at t=1_150, so the same grace no longer elapsed.
  let rule = Inactivity { grace_ms: 100 }
  passes(rule, claim_tx(Heartbeat { last_checkin: 1_000 }, [claimant], 1_200)) && !passes(
    rule,
    claim_tx(Heartbeat { last_checkin: 1_150 }, [claimant], 1_200),
  )
}

// ----------------------- rule and condition must match ------------------------

test milestone_rule_does_not_read_a_heartbeat() {
  !passes(
    Milestones { required: 0 },
    claim_tx(Heartbeat { last_checkin: 1_000 }, [claimant], 9_999),
  )
}

test inactivity_rule_does_not_read_attestations() {
  !passes(
    Inactivity { grace_ms: 0 },
    claim_tx(Attested { count: 9 }, [claimant], 9_999),
  )
}

// ------------------- the condition must be the real one -----------------------

test no_condition_reference_input() fail {
  let tx = Transaction {
    ..claim_tx(Attested { count: 1 }, [claimant], 1),
    reference_inputs: [],
  }
  passes(Milestones { required: 1 }, tx)
}

test condition_without_the_nft_is_ignored() fail {
  let tx = Transaction {
    ..claim_tx(Attested { count: 99 }, [claimant], 1),
    reference_inputs: [condition_input(Attested { count: 99 }, 0, False)],
  }
  passes(Milestones { required: 1 }, tx)
}

test two_inputs_carrying_the_nft_are_refused() fail {
  let tx = Transaction {
    ..claim_tx(Attested { count: 1 }, [claimant], 1),
    reference_inputs: [
      condition_input(Attested { count: 1 }, 0, True),
      condition_input(Attested { count: 9 }, 1, True),
    ],
  }
  passes(Milestones { required: 1 }, tx)
}

fn condition_held_at(holder: address.Address) -> Input {
  let real = condition_input(Attested { count: 99 }, 0, True)
  Input { ..real, output: Output { ..real.output, address: holder } }
}

test condition_held_by_a_wallet_is_refused() fail {
  // Whoever mints the NFT can keep it and write any datum: never trust it there.
  let tx = Transaction {
    ..claim_tx(Attested { count: 99 }, [claimant], 1),
    reference_inputs: [
      condition_held_at(address.from_verification_key(claimant)),
    ],
  }
  passes(Milestones { required: 1 }, tx)
}

test condition_held_by_another_script_is_refused() fail {
  let tx = Transaction {
    ..claim_tx(Attested { count: 99 }, [claimant], 1),
    reference_inputs: [condition_held_at(address.from_script(other_key))],
  }
  passes(Milestones { required: 1 }, tx)
}

test condition_without_inline_datum_is_refused() fail {
  let bare = Input {
    output_reference: ref(0),
    output: Output {
      address: address.from_script(condition_script),
      value: from_lovelace(2_000_000) |> add(nft_policy, nft_name, 1),
      datum: NoDatum,
      reference_script: None,
    },
  }
  let tx = Transaction {
    ..claim_tx(Attested { count: 1 }, [claimant], 1),
    reference_inputs: [bare],
  }
  passes(Milestones { required: 1 }, tx)
}

test open_lower_bound_is_refused() fail {
  // Without a finite lower bound there is no safe "now".
  let tx = Transaction {
    ..claim_tx(Attested { count: 1 }, [claimant], 1),
    validity_range: interval.before(5_000),
  }
  passes(Milestones { required: 1 }, tx)
}

// ------------------------------ updates ---------------------------------------

test attested_can_go_up() {
  logic.update_valid(Attested { count: 1 }, Attested { count: 2 }, 0)
}

test attested_can_stay() {
  logic.update_valid(Attested { count: 1 }, Attested { count: 1 }, 0)
}

test attested_cannot_go_down() {
  !logic.update_valid(Attested { count: 2 }, Attested { count: 1 }, 0)
}

test checkin_can_move_forward() {
  logic.update_valid(
    Heartbeat { last_checkin: 1_000 },
    Heartbeat { last_checkin: 2_000 },
    2_500,
  )
}

test checkin_cannot_go_back() {
  !logic.update_valid(
    Heartbeat { last_checkin: 2_000 },
    Heartbeat { last_checkin: 1_000 },
    2_500,
  )
}

test checkin_cannot_be_dated_in_the_future() {
  !logic.update_valid(
    Heartbeat { last_checkin: 1_000 },
    Heartbeat { last_checkin: 9_000 },
    2_500,
  )
}

test condition_cannot_change_kind() {
  !logic.update_valid(Attested { count: 1 }, Heartbeat { last_checkin: 5 }, 10) && !logic.update_valid(
    Heartbeat { last_checkin: 5 },
    Attested { count: 1 },
    10,
  )
}
