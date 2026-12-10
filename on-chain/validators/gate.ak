//// The gate: a withdraw-0 script that stands in as the `beneficiary` of a
//// contracts-library linear vesting. The vesting only lets a claim through when
//// this script also runs in the same transaction, and this script only approves
//// when the claimant signs and the rule holds. See `spec/gate.md`.

use aiken/crypto.{ScriptHash, VerificationKeyHash}
use cardano/address.{Credential}
use cardano/assets.{AssetName, PolicyId}
use cardano/certificate.{Certificate}
use cardano/transaction.{Transaction}
use contracts_library/withdraw_zero
use vested_rewards/logic
use vested_rewards/types.{Rule}

validator gate(
  claimant: VerificationKeyHash,
  condition_hash: ScriptHash,
  nft_policy: PolicyId,
  nft_name: AssetName,
  rule: Rule,
) {
  withdraw(_redeemer: Data, _account: Credential, self: Transaction) {
    logic.gate_satisfied(
      claimant,
      condition_hash,
      nft_policy,
      nft_name,
      rule,
      self,
    )
  }

  // Registering the stake credential is what makes the withdraw-0 possible.
  publish(_redeemer: Data, certificate: Certificate, _self: Transaction) {
    withdraw_zero.accept_registration(certificate)
  }

  else(_) {
    fail
  }
}
