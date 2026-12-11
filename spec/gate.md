# Conditional vesting gate

A vesting that only pays out while a condition holds. One mechanism, two uses:

- **Rewards that you earn to keep.** A campaign locks rewards in a contracts-library linear vesting. A participant can only claim while a verifier has attested the milestones the rule asks for. What is never claimed returns to the campaign.
- **Inheritance in instalments.** An owner locks funds for their heirs, vesting on a calendar that starts at the lock. The heirs can only claim once the owner has stopped checking in for longer than a grace period. A new check-in closes the gate again.

The vesting itself is the contracts-library `linear` vesting, unchanged. This project adds the gate that decides *when a claim is allowed*.

## Why a gate and not a modified vesting

The library vesting has a single, fixed rule: the beneficiary can claim what has vested so far, and the locker can recover the remainder after `recovery_time`. Its datum is immutable and it has no early cancellation. What it does allow is a **script as the beneficiary**: a script credential is satisfied when that script runs in the same transaction, through a zero-ADA withdrawal. The gate is that script, so the library stays untouched and keeps its own tests and invariants.

## Actors

| Actor | In a campaign | In an inheritance |
|---|---|---|
| Locker | The campaign owner, who funds the vesting and recovers the unclaimed remainder after `recovery_time` | The owner, who recovers the remainder after `recovery_time` |
| Claimant | The participant | An heir |
| Authority | The verifier, who attests milestones | The owner, who checks in |

## Assets

- **Vesting UTxO**: locked at the library's linear vesting script, with `beneficiary = Script(gate hash)`.
- **Condition UTxO**: holds the state the gate reads. It sits at the `condition` script and carries one **condition NFT** that identifies it. Its inline datum is a `Condition`:
  - `Attested { count }`: milestones attested so far.
  - `Heartbeat { last_checkin }`: the owner's last check-in, in POSIX milliseconds.
- **Condition NFT**: minted once by `condition_nft`.

## Validators

### `gate` (withdraw, publish)

Parameters: `claimant`, `condition_hash` (the hash of this deal's `condition` script), `nft_policy`, `nft_name`, `rule`. They are baked into the script hash, so each campaign or inheritance has its own gate and the rule cannot change after the vesting is locked.

`withdraw` approves when all of these hold:

1. `claimant` signed the transaction.
2. Exactly one reference input carries the condition NFT, it sits at the `condition_hash` script, and it has an inline datum that decodes as a `Condition`.
3. The rule holds against that condition at `now`:
   - `Milestones { required }` with `Attested { count }`: `count >= required`.
   - `Inactivity { grace_ms }` with `Heartbeat { last_checkin }`: `now > last_checkin + grace_ms` (strictly after).
   - Any other pairing of rule and condition is refused.

`now` is the finite lower bound of the validity range, so a claim cannot be backdated. A transaction without a finite lower bound is refused.

`publish` only accepts registering the stake credential (the library's `withdraw_zero.accept_registration`). It refuses deregistration, so nobody can unregister the credential and block every claim.

### `condition` (spend)

Parameters: `authority`, `nft_policy`, `nft_name`. A spend is accepted when:

1. `authority` signed.
2. The input carries the NFT, and there is exactly one output at the same address, carrying the NFT, with an inline datum that decodes as a `Condition` and no reference script.
3. The update only moves forward and keeps its kind:
   - `Attested`: `count` does not decrease.
   - `Heartbeat`: `last_checkin` does not decrease and is not later than the upper bound of the update transaction.

There is no path that spends the condition without continuing it, so the NFT never leaves.

### `committee` (spend), optional

An alternative to `condition` for campaigns with several verifiers. Parameters: `members`, `threshold`, `nft_policy`, `nft_name`. A spend is accepted when at least `threshold` distinct `members` signed (`threshold` of at least 1), the condition continues at its own address carrying the NFT and no reference script, and the new datum is `Attested` with **exactly one more** milestone than before. The one-step rule means a co-signer knows what they approve without trusting whoever built the transaction. It has no `Heartbeat` path.

The gate is the same: it is parameterised with whichever condition script the deal uses.

### `condition_nft` (mint)

Parameters: `utxo_ref`, `token_name`. Mints exactly one token named `token_name`, and only in a transaction that spends `utxo_ref`, so it can happen once. There is no burn path.

## Transactions

1. **Create condition.** Spend `utxo_ref`, mint the NFT, pay it to the `condition` script with the initial datum.
2. **Register the gate.** A certificate registering the gate's stake credential.
3. **Lock.** Pay the rewards to the library vesting script with a datum whose `beneficiary` is `Script(gate hash)` and whose `locker` is the owner.
4. **Update the condition.** The authority spends the condition UTxO and recreates it with the new datum.
5. **Claim.** The claimant spends the vesting UTxO with `Claim`, withdraws zero from the gate, signs, and references the condition UTxO. The library enforces how much has vested and that the remainder stays locked.
6. **Recover.** After `recovery_time` the locker spends the vesting UTxO with `Cancel`.

## Invariants

- A claim never goes through without the claimant's signature.
- A claim never goes through while the rule is not met, and a stale or fake condition cannot help: only the UTxO that carries the NFT **and** sits at the `condition` script counts, and the NFT is minted once. The address check is needed because `condition_nft` does not restrict where the NFT goes: without it, whoever minted it could keep it in a wallet and write any datum.
- The condition never moves backwards and never changes kind.
- The condition NFT never leaves the `condition` script.
- The gate's rule is part of its hash, so it cannot be changed after locking.

## Known limits

- **Milestone descriptions are not on chain.** Names and criteria travel in the invite link; the contract only counts. A verifier has the last word.
- **A committee can stall.** If fewer than `threshold` members are willing to sign, nothing more is attested and the funds return to the locker at `recovery_time`.

- **No early forfeiture.** The library vesting only lets the locker recover the remainder after `recovery_time`, which must be after the end of the vesting. Missing a milestone therefore stops further claims immediately, but the unclaimed funds only return to the locker at `recovery_time`.
- **Trust in the authority.** The campaign owner chooses the verifier, and the inheritance owner is their own authority. A claimant should check who the authority is before accepting a reward.
- **The calendar runs from the lock, not from the owner's silence.** An heir who claims gets everything vested by then, including what vested while the owner was alive; after `end_time` that is the whole amount in one claim. Instalments only happen while the calendar is still running.
- **The locker can take unclaimed funds after `recovery_time`**, even ones already earned and vested. A verifier who attests late leaves the claimant little time.
- **The condition is only protected once it is on chain.** Whoever mints the NFT chooses the first datum, and until the NFT reaches the `condition` script they can still rewrite it. A claimant, or anyone else relying on a deal, should look at the condition UTxO first.
- **A check-in can be dated somewhat ahead.** The authority chooses the upper bound of its own transaction, so it can push the heartbeat as far forward as the ledger accepts a validity bound (we understand about a day and a half; not tested). It only delays the heir.
- **Anyone can lock funds that name a gate.** The app only shows vesting UTxOs whose whole datum matches the deal.
- **A condition UTxO is permanent.** Its few ADA stay locked for good.
- The contracts-library is a pre-release and has not been audited.

## Tokens and NFTs

The vesting bundle may hold up to three native assets besides ada. The gate does
not look at amounts, so no validator changed. Off chain:

- The bundle is ordered as the library requires, and a claim leaves at least
  2 ada plus 0.5 ada per extra asset on the continuing output.
- A claim is refused when the UTxO holds less of any asset than is still
  unvested, so the claimant never makes up the difference.

