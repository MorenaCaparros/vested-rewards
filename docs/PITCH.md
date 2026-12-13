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

## Who pays, and how

The buyer is an organisation that already pays by milestone and loses money to unfinished work:
grant programs, accelerators, DAOs. Three layers, from free to paid:

1. **The contract is open and free.** Anyone can read and reuse it. That is why an organisation can trust it.
2. **A service fee when a deal is created: 0.5 % of the amount locked, minimum 2 ada, free under
   100 ada.** It is in the app today and shown before signing. It is one more output of the same
   transaction that locks the funds, so there is no extra signature. The contract does not enforce it:
   whoever uses the libraries directly does not pay, so the fee pays for the service, not the protocol.
3. **A subscription for the panel (hypothesis, not built):** several campaigns, a downloadable report
   of every approval and receipt for accounting, and reminders.

Example, with assumptions and not data: a program that pays 200,000 ada a year in milestone campaigns
pays 1,000 ada in fees. At an assumed 3 % yearly staking rate, that is about two months of what the
locked ada keeps earning for the funder, who keeps all of it.

| Customer | Use | Revenue |
|---|---|---|
| Grant programs, accelerators, DAOs | Grants and bounties paid by milestone, with receipts | Service fee (in the app), panel subscription (hypothesis) |
| Teams and treasuries | Continuity: if whoever holds the keys goes silent, a backup collects | Yearly fee per plan (hypothesis) |
| Training programs, scholarships | Pay as students advance | Subscription per program (hypothesis) |

Inheritance with check-ins is a second use of the same gate. None of these prices has been tested with
a customer yet.

## What works today

- **On preprod, with a real wallet:** both uses end to end (lock, attest, claim, check in, recover); three
  tranches in one campaign with a staking address and a receipt; several verifiers signing together;
  tokens and NFTs locked with the ada; a separate claimant account.
- The service fee, verified on preprod: 2 ada reached the project address in the same transaction that locked the funds.
- Validator, transaction and app tests, plus end-to-end tests on a local devnet and in Linux CI, including a test that sends cheating attempts (claiming early, attesting without being the verifier, taking an attestation back) and checks they are refused.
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
