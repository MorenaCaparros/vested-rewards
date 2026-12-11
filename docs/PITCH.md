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

- **One engine, two uses.** Milestones and a dead-man check-in are two rules for the same gate.
- **Inheritance without handing over keys.** The heir gets nothing while the owner keeps checking in.
- **Reuses the standard vesting as it is.** The condition is added from outside, so the library's
  contract is not forked.

## Who would use it, and who pays

| Customer | Use | Revenue |
|---|---|---|
| DAOs, accelerators, grant programs | Grants and bounties paid by milestone | Setup fee per campaign, or a percentage of what is distributed |
| Training programs and scholarships | Pay as students advance | Subscription per program |
| People who hold their own funds | Inheritance with check-ins | Yearly fee per active plan |

The first market is campaigns: the buyer is an organisation that already loses money
to unfinished work. Inheritance is the second, and needs more trust to be earned.

## What works today (preprod)

- Named milestones and, optionally, several verifiers who sign together (tested on preprod).
- Tokens and NFTs can be locked along with the ada (tested on preprod).
- Both uses, end to end, with a real wallet: lock, attest, claim, check in, recover.
- Validator tests, and end-to-end tests on a local devnet.
- An adversarial review of contracts, transactions and app, with its fixes.

## Honest limits

- The verifier is trusted; the funder chooses it and the app shows who it is.
- An inheritance vests from the day it is locked, not from the owner's silence.
- No external audit, and contracts-library is a pre-release.

## Next

1. Partial unlock per milestone.
2. Evidence attached to each milestone, and automatic notices before a check-in expires.
3. External audit before mainnet.

## Team

Morena Caparrós.
