//// The condition UTxO: holds the state the gate reads (attested milestones or
//// the last check-in). Only the authority can update it, only forward, and the
//// NFT that identifies it can never leave. See `spec/gate.md`.

use aiken/collection/dict
use aiken/collection/list
use aiken/crypto.{VerificationKeyHash}
use aiken/interval.{Finite}
use cardano/address.{Address}
use cardano/assets.{
  AssetName, PolicyId, add, from_asset, from_lovelace, quantity_of,
}
use cardano/transaction.{
  InlineDatum, Input, Output, OutputReference, Transaction, find_input,
  placeholder,
}
use vested_rewards/logic
use vested_rewards/types.{Attested, Condition, Heartbeat}

validator condition(
  authority: VerificationKeyHash,
  nft_policy: PolicyId,
  nft_name: AssetName,
) {
  spend(
    datum: Option<Condition>,
    _redeemer: Data,
    utxo: OutputReference,
    self: Transaction,
  ) {
    expect Some(old) = datum
    expect Some(own) = find_input(self.inputs, utxo)
    expect Finite(upper) = self.validity_range.upper_bound.bound_type
    // The condition must continue at its own address, exactly once.
    expect [next] = list.filter(
      self.outputs,
      fn(output) { output.address == own.output.address },
    )
    expect InlineDatum(data) = next.datum
    expect new: Condition = data
    list.has(self.extra_signatories, authority) && quantity_of(
      own.output.value,
      nft_policy,
      nft_name,
    ) == 1 && quantity_of(next.value, nft_policy, nft_name) == 1 && next.reference_script == None && logic.update_valid(
      old,
      new,
      upper,
    )
  }

  else(_) {
    fail
  }
}

/// One-shot policy for the NFT that identifies a condition UTxO. It mints a
/// single token and only while `utxo_ref` is spent, so it can happen once. It
/// has no burn path, so the condition cannot be destroyed.
validator condition_nft(utxo_ref: OutputReference, token_name: ByteArray) {
  mint(_redeemer: Data, policy_id: PolicyId, self: Transaction) {
    expect [Pair(name, quantity)] = self.mint
      |> assets.tokens(policy_id)
      |> dict.to_pairs
    name == token_name && quantity == 1 && list.any(
      self.inputs,
      fn(input) { input.output_reference == utxo_ref },
    )
  }

  else(_) {
    fail
  }
}

// ----------------------------------- TESTS ------------------------------------

const authority = #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"

const intruder = #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"

const test_nft_policy =
  #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc"

const test_nft_name = "condition"

fn test_ref(index: Int) -> OutputReference {
  OutputReference {
    transaction_id: #"0000000000000000000000000000000000000000000000000000000000000000",
    output_index: index,
  }
}

fn condition_address() -> Address {
  address.from_script(
    #"dddddddddddddddddddddddddddddddddddddddddddddddddddddddd",
  )
}

fn condition_output(
  state: Condition,
  address: Address,
  with_nft: Bool,
) -> Output {
  let base = from_lovelace(2_000_000)
  Output {
    address,
    value: if with_nft {
      base |> add(test_nft_policy, test_nft_name, 1)
    } else {
      base
    },
    datum: InlineDatum(state),
    reference_script: None,
  }
}

fn condition_utxo(state: Condition) -> Input {
  Input {
    output_reference: test_ref(0),
    output: condition_output(state, condition_address(), True),
  }
}

fn update_tx(
  state: Condition,
  outputs: List<Output>,
  signers: List<ByteArray>,
) -> Transaction {
  Transaction {
    ..placeholder,
    inputs: [condition_utxo(state)],
    outputs,
    extra_signatories: signers,
    validity_range: interval.between(1_000, 2_000),
  }
}

fn run_update(old: Condition, tx: Transaction) -> Bool {
  condition.spend(
    authority,
    test_nft_policy,
    test_nft_name,
    Some(old),
    "",
    test_ref(0),
    tx,
  )
}

fn good_update(old: Condition, new: Condition) -> Transaction {
  update_tx(
    old,
    [condition_output(new, condition_address(), True)],
    [authority],
  )
}

test authority_attests_a_milestone() {
  run_update(
    Attested { count: 1 },
    good_update(Attested { count: 1 }, Attested { count: 2 }),
  )
}

test authority_checks_in() {
  run_update(
    Heartbeat { last_checkin: 500 },
    good_update(
      Heartbeat { last_checkin: 500 },
      Heartbeat { last_checkin: 1_500 },
    ),
  )
}

test an_intruder_cannot_update() {
  let tx = update_tx(
    Attested { count: 1 },
    [condition_output(Attested { count: 9 }, condition_address(), True)],
    [intruder],
  )
  !run_update(Attested { count: 1 }, tx)
}

test nobody_signing_cannot_update() {
  let tx = update_tx(
    Attested { count: 1 },
    [condition_output(Attested { count: 9 }, condition_address(), True)],
    [],
  )
  !run_update(Attested { count: 1 }, tx)
}

test attestation_cannot_be_taken_back() {
  !run_update(
    Attested { count: 2 },
    good_update(Attested { count: 2 }, Attested { count: 1 }),
  )
}

test checkin_cannot_be_dated_after_the_transaction() {
  !run_update(
    Heartbeat { last_checkin: 500 },
    good_update(
      Heartbeat { last_checkin: 500 },
      Heartbeat { last_checkin: 9_000 },
    ),
  )
}

test the_nft_cannot_leave_the_condition() {
  let tx = update_tx(
    Attested { count: 1 },
    [condition_output(Attested { count: 2 }, condition_address(), False)],
    [authority],
  )
  !run_update(Attested { count: 1 }, tx)
}

test the_condition_cannot_move_to_another_address() fail {
  let elsewhere = address.from_verification_key(authority)
  let tx = update_tx(
    Attested { count: 1 },
    [condition_output(Attested { count: 2 }, elsewhere, True)],
    [authority],
  )
  run_update(Attested { count: 1 }, tx)
}

test the_condition_cannot_be_spent_without_continuing() fail {
  run_update(
    Attested { count: 1 },
    update_tx(Attested { count: 1 }, [], [authority]),
  )
}

test the_condition_cannot_be_split_in_two() fail {
  let out = condition_output(Attested { count: 2 }, condition_address(), True)
  run_update(
    Attested { count: 1 },
    update_tx(Attested { count: 1 }, [out, out], [authority]),
  )
}

test the_continuation_cannot_carry_a_reference_script() {
  let loaded = Output {
    ..condition_output(Attested { count: 2 }, condition_address(), True),
    reference_script: Some(#"00"),
  }
  !run_update(
    Attested { count: 1 },
    update_tx(Attested { count: 1 }, [loaded], [authority]),
  )
}

// ------------------------------ NFT MINTING POLICY ----------------------------

fn mint_tx(quantity: Int, spends: List<Input>) -> Transaction {
  Transaction {
    ..placeholder,
    inputs: spends,
    mint: from_asset(test_nft_policy, test_nft_name, quantity),
  }
}

fn run_mint(tx: Transaction) -> Bool {
  condition_nft.mint(test_ref(0), test_nft_name, "", test_nft_policy, tx)
}

test nft_is_minted_once_spending_its_utxo() {
  run_mint(mint_tx(1, [condition_utxo(Attested { count: 0 })]))
}

test nft_needs_its_utxo_spent() {
  let other = Input {
    output_reference: test_ref(7),
    output: condition_output(Attested { count: 0 }, condition_address(), False),
  }
  !run_mint(mint_tx(1, [other]))
}

test nft_cannot_be_minted_twice_in_one_transaction() {
  !run_mint(mint_tx(2, [condition_utxo(Attested { count: 0 })]))
}

test nft_cannot_be_burned() {
  !run_mint(mint_tx(-1, [condition_utxo(Attested { count: 0 })]))
}

test nft_name_is_fixed() fail {
  let tx = Transaction {
    ..placeholder,
    inputs: [condition_utxo(Attested { count: 0 })],
    mint: from_asset(test_nft_policy, "other", 1),
  }
  run_mint(tx)
}
