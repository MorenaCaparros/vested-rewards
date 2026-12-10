//// Shared types for the conditional-vesting gate. See `spec/gate.md`.

/// State kept in the condition UTxO. That UTxO is identified by an NFT, never
/// by its address alone, so nobody can fake it.
pub type Condition {
  /// Rewards campaign: how many milestones the verifier has attested so far.
  Attested { count: Int }
  /// Inheritance: POSIX milliseconds of the owner's last check-in.
  Heartbeat { last_checkin: Int }
}

/// When the gate lets the claimant through. The rule is fixed when the gate is
/// applied, so it is part of the gate's script hash and cannot change later.
pub type Rule {
  /// The claim needs at least `required` attested milestones.
  Milestones { required: Int }
  /// The claim needs the owner to have been silent for more than `grace_ms`.
  Inactivity { grace_ms: Int }
}
