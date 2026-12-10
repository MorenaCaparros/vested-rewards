//// A condition that several verifiers share: `threshold` of `members` must
//// sign each attestation. It is an alternative to `condition` for campaigns;
//// the gate reads either one the same way. See `spec/gate.md`.

use aiken/collection/list
use aiken/crypto.{VerificationKeyHash}
use cardano/address.{Address}
use cardano/assets.{AssetName, PolicyId, add, from_lovelace, quantity_of}
use cardano/transaction.{
  InlineDatum, Input, Output, OutputReference, Transaction, find_input,
  placeholder,
}
use vested_rewards/types.{Attested, Condition, Heartbeat}

validator committee(
  members: List<VerificationKeyHash>,
  threshold: Int,
  nft_policy: PolicyId,
  nft_name: AssetName,
) {
  spend(
    datum: Option<Condition>,
    _redeemer: Data,
    utxo: OutputReference,
    self: Transaction,
  ) {
    expect Some(Attested { count: before }) = datum
    expect Some(own) = find_input(self.inputs, utxo)
    expect [next] = list.filter(
      self.outputs,
      fn(output) { output.address == own.output.address },
    )
    expect InlineDatum(data) = next.datum
    expect new: Condition = data
    // A member listed twice still counts once.
    let signed = list.count(
      list.unique(members),
      fn(member) { list.has(self.extra_signatories, member) },
    )
    // One milestone at a time: whoever co-signs knows exactly what they approve.
    threshold >= 1 && signed >= threshold && new == Attested {
      count: before + 1,
    } && quantity_of(own.output.value, nft_policy, nft_name) == 1 && quantity_of(
      next.value,
      nft_policy,
      nft_name,
    ) == 1 && next.reference_script == None
  }

  else(_) {
    fail
  }
}

// ----------------------------------- TESTS ------------------------------------

const ana = #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"

const beto = #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"

const caro = #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc"

const policy = #"dddddddddddddddddddddddddddddddddddddddddddddddddddddddd"

fn at_script(state: Condition) -> Output {
  Output {
    address: address.from_script(
      #"eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee",
    ),
    value: from_lovelace(2_000_000) |> add(policy, "m", 1),
    datum: InlineDatum(state),
    reference_script: None,
  }
}

fn attempt(
  members: List<ByteArray>,
  threshold: Int,
  old: Condition,
  new: Condition,
  signers: List<ByteArray>,
) -> Bool {
  let ref = OutputReference {
    transaction_id: #"0000000000000000000000000000000000000000000000000000000000000000",
    output_index: 0,
  }
  let tx = Transaction {
    ..placeholder,
    inputs: [Input { output_reference: ref, output: at_script(old) }],
    outputs: [at_script(new)],
    extra_signatories: signers,
  }
  committee.spend(members, threshold, policy, "m", Some(old), "", ref, tx)
}

const one = Attested { count: 1 }

const two = Attested { count: 2 }

test two_of_three_can_attest() {
  attempt([ana, beto, caro], 2, one, two, [ana, caro])
}

test one_of_three_is_not_enough() {
  !attempt([ana, beto, caro], 2, one, two, [ana])
}

test outsiders_do_not_count() {
  !attempt([ana, beto], 2, one, two, [ana, caro])
}

test a_repeated_member_counts_once() {
  !attempt([ana, ana], 2, one, two, [ana])
}

test a_zero_threshold_is_refused() {
  !attempt([ana], 0, one, two, [])
}

test milestones_cannot_be_skipped() {
  !attempt([ana, beto], 2, one, Attested { count: 99 }, [ana, beto])
}

test milestones_cannot_go_back() {
  !attempt([ana, beto], 2, two, one, [ana, beto])
}

test a_heartbeat_is_not_accepted() fail {
  attempt([ana], 1, Heartbeat { last_checkin: 1 }, two, [ana])
}
