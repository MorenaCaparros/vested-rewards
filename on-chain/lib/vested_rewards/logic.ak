//// Pure logic behind the `gate`, `condition` and `condition_nft` validators.
//// Kept out of the validators so every rule can be tested on its own.

use aiken/collection/list
use aiken/crypto.{ScriptHash, VerificationKeyHash}
use aiken/interval.{Finite}
use cardano/address.{Script}
use cardano/assets.{AssetName, PolicyId, quantity_of}
use cardano/transaction.{InlineDatum, Input, Transaction}
use vested_rewards/types.{
  Attested, Condition, Heartbeat, Inactivity, Milestones, Rule,
}

/// Does `condition` satisfy `rule` at time `now`? A rule only understands its
/// own kind of condition: any other pairing is refused.
pub fn rule_satisfied(rule: Rule, condition: Condition, now: Int) -> Bool {
  when (rule, condition) is {
    (Milestones { required }, Attested { count }) -> count >= required
    (Inactivity { grace_ms }, Heartbeat { last_checkin }) ->
      now > last_checkin + grace_ms
    _ -> False
  }
}

/// Reads the condition from the single reference input that carries the NFT.
/// Zero or several such inputs, an input outside the `condition` script, a
/// missing inline datum, or a datum that is not a `Condition` all abort the
/// transaction.
///
/// The address check matters: the minting policy does not say where the NFT
/// goes, and only the `condition` script guarantees that nobody but the
/// authority writes the datum.
pub fn read_condition(
  reference_inputs: List<Input>,
  condition_hash: ScriptHash,
  nft_policy: PolicyId,
  nft_name: AssetName,
) -> Condition {
  expect [input] = list.filter(
    reference_inputs,
    fn(input) { quantity_of(input.output.value, nft_policy, nft_name) == 1 },
  )
  expect input.output.address.payment_credential == Script(condition_hash)
  expect InlineDatum(data) = input.output.datum
  expect condition: Condition = data
  condition
}

/// The gate approves when the claimant signs and the rule holds against the
/// condition. `now` is the lower bound of the validity range, so a claim can
/// never be backdated: the real inclusion time is at or after it.
pub fn gate_satisfied(
  claimant: VerificationKeyHash,
  condition_hash: ScriptHash,
  nft_policy: PolicyId,
  nft_name: AssetName,
  rule: Rule,
  tx: Transaction,
) -> Bool {
  let Transaction { reference_inputs, extra_signatories, validity_range, .. } = tx
  expect Finite(now) = validity_range.lower_bound.bound_type
  let condition = read_condition(
    reference_inputs,
    condition_hash,
    nft_policy,
    nft_name,
  )
  list.has(extra_signatories, claimant) && rule_satisfied(rule, condition, now)
}

/// A condition only moves forward and keeps its kind. A check-in cannot be
/// dated after the upper bound of the update transaction. The authority picks
/// that bound, so this limits how far ahead a heartbeat can be set to what the
/// ledger accepts as a validity range, not to the present.
pub fn update_valid(old: Condition, new: Condition, upper: Int) -> Bool {
  when (old, new) is {
    (Attested { count: before }, Attested { count: after }) -> after >= before
    (Heartbeat { last_checkin: before }, Heartbeat { last_checkin: after }) ->
      after >= before && after <= upper
    _ -> False
  }
}
