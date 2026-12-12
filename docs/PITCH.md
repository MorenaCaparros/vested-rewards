# Vested Rewards

**Money that is released over time, and only while a condition holds.**

## The problem

- Programs that pay rewards, scholarships or grants up front lose them to people who
  never deliver. Paying at the end leaves participants carrying all the risk.
- Whoever holds crypto alone leaves their family two bad options: share the keys
  today, or risk that the funds are lost for good.

## The solution

Funds are locked in a vesting from Cardano's contracts-library, behind a **gate**.
The gate lets the claimant through only while a rule holds on chain.

| | Rewards campaign | Inheritance |
|---|---|---|
| Rule | A verifier attested enough milestones | The owner stopped checking in |
| What stays safe | The unearned part returns to the funder | The owner's check-in closes the gate again |

Nobody holds the funds for the users, and the app has no server.

## What makes it different

- **Paid per milestone, not all or nothing.** Each milestone opens its own share. One gate per
  milestone reads the same condition: no new validator, and three signatures to create it.
- **The locked ada keeps staking for the funder.** The funds sit at an address with the funder's
  stake key; the app takes no share.
- **A public receipt for every approval.** The verifier can attach a link to what was delivered,
  recorded in the transaction itself.
- **One engine, two uses.** Milestones and a dead-man check-in are two rules for the same gate.
- **Reuses the standard vesting as it is.** The library's contract is not forked.

## Who would use it, and who pays

| Customer | Use | Revenue (hypothesis) |
|---|---|---|
| DAOs, accelerators, grant programs | Grants and bounties paid by milestone, with receipts | Setup fee per campaign, or a percentage distributed |
| Teams and treasuries | Continuity: if whoever holds the keys goes silent, a backup collects | Yearly fee per active plan |
| Training programs, scholarships | Pay as students advance | Subscription per program |
| People who hold their own funds | Inheritance with check-ins | Yearly fee per active plan |

The first market is campaigns: the buyer is an organisation that already loses money to unfinished
work. None of these prices has been tested with a customer yet.

## What works today

- **On preprod, with a real wallet:** both uses end to end (lock, attest, claim, check in, recover); three
  tranches in one campaign with a staking address and a receipt; several verifiers signing together;
  tokens and NFTs locked with the ada; a separate claimant account.
- Validator, transaction and app tests, plus end-to-end tests on a local devnet and in Linux CI.
- App in English and Spanish, installable, with a demo that needs no wallet.

## Honest limits

- The verifier is trusted; the funder chooses it and the app shows who it is.
- An inheritance vests from the day it is locked, not from the owner's silence.
- Tranches: one verifier and ada only, for now. No external audit; contracts-library is a pre-release.

## Next

1. Tranches with a committee and with tokens. Share what nobody collects among those who delivered.
2. Notices before a check-in expires. External audit before mainnet.

## Team

Morena Caparrós.
