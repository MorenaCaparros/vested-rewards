# vested-rewards

Funds on Cardano that unlock gradually, **and only if a condition holds**.

Built for the Cardano DevX Hackathon (10–13 December 2026).

**Demo video (2 minutes):** https://youtu.be/RiUSR1UDe9Y  
**Try it, no wallet needed:** https://morenacaparros.github.io/vested-rewards/

## License

Apache-2.0, see [`LICENSE`](LICENSE). The scaffold, contracts-library and the other tools listed in [What is new and what is not](#what-is-new-and-what-is-not) keep their own licences.

## Team

- **Morena Caparrós** ([@MorenaCaparros](https://github.com/MorenaCaparros)), solo participant

## Where to find each requirement

| Requirement | Where |
|---|---|
| Validators (Aiken) | [`on-chain/validators`](on-chain/validators): `gate`, `condition`, `condition_nft`, `committee` |
| Use of contracts-library | Its linear vesting holds the funds; [`vested.ts`](off-chain/src/vested.ts) sets our gate as the beneficiary |
| Preprod addresses, policy IDs and transactions | [Preprod deployment](#preprod-deployment) |
| Frontend, with your own provider key | [Run the app](#run-the-app-preprod): `just frontend` |
| Build and tests | [Build and test](#build-and-test): `just build`, `just test` |
| Pitch | [`docs/PITCH.pdf`](docs/PITCH.pdf) |
| What we learned about the tools | [Developer notes](docs/DEVELOPER-NOTES.md) |
| Pre-existing code | [What is new and what is not](#what-is-new-and-what-is-not) |

## What it does

A linear vesting answers *when* money can be claimed. It does not answer *whether*
it should be. This project adds that second question: the vesting from
[contracts-library](https://github.com/input-output-hk/contracts-library) is locked
with a **gate** script as its beneficiary, and the gate lets the claimant through
only while a rule holds against on-chain state.

One engine, two uses. The main product is **paying rewards and grants milestone by
milestone**; the inheritance is a second use of the same gate, showing that it also
supports a condition that is the *absence* of a signal.

| | Rewards campaign | Inheritance with check-ins |
|---|---|---|
| Who claims | A participant | An heir |
| Rule | Enough milestones attested | The owner has been silent longer than a grace period |
| Who updates the state | A verifier | The owner, by checking in |
| Why | Rewards stay with people who actually deliver | Family is not locked out, and nothing moves while you are around |

Whatever is not claimed returns to whoever funded it after the recovery time.

A deal locks ada and, optionally, up to three native tokens or NFTs. All of them
follow the same schedule; an NFT comes out whole at its end. Covered by a devnet
test and [run on preprod](#inheritance-with-a-token-and-an-nft).

An inheritance can also come with a sheet for the heir, with a note of what else
there is and where. The note only goes into the downloaded file, and the app
refuses what looks like a recovery phrase, a private key or a password.

### Paying by tranche, staking while locked, and receipts

- **Tranches.** A campaign with two to five milestones can pay each one its own
  share, instead of waiting for all of them. There is **no extra validator**: one
  gate per milestone reads the same condition, and the k-th gate opens when k
  milestones are attested, over its own equal share. Creating takes three
  signatures whatever the number of milestones, and each gate asks for a 2 ada
  deposit. For now: one verifier, ada only. Covered by a devnet test
  ([`tranches.integration.test.ts`](off-chain/src/tranches.integration.test.ts)) and
  [run on preprod](#campaign-paid-in-3-tranches-with-staking-and-a-receipt).
- **Staking while locked.** The funds can be locked at an address that carries the
  funder's stake key; the library keeps the whole address on every claim. If that
  wallet delegates to a pool, the rewards keep going to it. The app does not
  delegate for anyone and takes no share. Covered by a devnet test.
- **Receipts.** When a verifier attests a milestone they can leave a link to what
  was delivered, as a CIP-20 message in the same transaction. It is public and
  permanent, and explorers show it with the transaction.

## How it works

1. **Condition.** A one-shot NFT is minted and sent to the `condition` script with
   its state (milestone count, or time of the last check-in). Only the authority can
   update it, only forwards, and the NFT never leaves.
2. **Gate.** A withdraw-0 script, parameterised by claimant, NFT and rule. It reads
   the condition as a reference input and requires the claimant's signature.
3. **Vesting.** The contracts-library linear vesting, with the gate as beneficiary.

The full specification, with invariants and known limits, is in
[`spec/gate.md`](spec/gate.md).

```mermaid
flowchart LR
    A[Authority<br/>verifier or owner] -->|attests or checks in| C[(Condition UTxO<br/>NFT + state)]
    F[Funder] -->|locks| V[(Vesting UTxO<br/>contracts-library)]
    H[Claimant] -->|claims| T{{Claim transaction}}
    V -->|spent by| T
    C -.->|read as reference input| G[Gate<br/>withdraw-0]
    G -->|approves or refuses| T
    T -->|vested amount| H
    T -->|unvested remainder| V
```

A campaign can name several verifiers and require a minimum of their signatures
for each milestone (the `committee` validator). Milestones carry a name and what
has to be delivered, shown before anyone accepts the deal.

The same gate serves both uses; only the rule it is parameterised with changes:

```mermaid
stateDiagram-v2
    direction LR
    state "Campaign" as campaign {
        [*] --> Closed
        Closed --> Open: enough milestones attested
    }
    state "Inheritance" as inheritance {
        [*] --> Quiet
        Quiet --> Claimable: no check-in for the grace period
        Claimable --> Quiet: owner checks in
    }
```

## Try it online

<https://morenacaparros.github.io/vested-rewards/> simulates both uses in the
browser, in English or Spanish. It is built without a provider key and does not touch
the chain. To use it on preprod without installing anything, paste your own
[Demeter](https://demeter.run) key under **Use preprod with your own key**: it is kept
only in your browser and used only to talk to Demeter. Or run the app as below.

## Run the app (preprod)

Requirements: [`just`](https://just.systems), [Aiken](https://aiken-lang.org) 1.1.24,
Node.js, and a CIP-30 wallet (tested with Eternl) set to preprod, with test ADA and
collateral.

```bash
cp frontend/.env.example frontend/.env.local   # then add ONE provider key
just frontend                                  # http://localhost:5173
```

The key can be a [Demeter](https://demeter.run) API key, a [Koios](https://koios.rest)
token, or an existing Blockfrost project id (Blockfrost is shutting down and accepts
no new accounts).

If the provider rate-limits, add `VITE_DATA_PROVIDER=koios` to switch to Koios,
which needs no token. Its requests go through the app's own server, because Koios
does not allow direct calls from a browser. The preprod runs below used Koios.

The **Probar sin wallet** tab simulates both uses with a time slider, with no
wallet or provider key. It does not touch the chain.

A built app (`just -f frontend/Justfile build`, then `npx vite preview` in
`frontend/`) can be installed as a PWA. It only stores its own files: nothing about
the chain is ever answered from a cache.

The app has no server. A deal travels as an invite link, which carries public data
only, and is remembered in the browser.

## Build and test

```bash
just build   # validators, off-chain library and frontend
just test    # all tests, including the end-to-end tests on a local devnet
```

The devnet is [Yaci DevKit](https://devkit.yaci.xyz): either the `yaci-devkit` npm
command, or its Docker distribution installed in `~/.yaci-devkit`. Without one, the
end-to-end tests are **skipped**; set `CARDANO_INIT_REQUIRE_DEVNET=1` to make that
an error.

## Terms and privacy

The app has plain-language terms of use and a privacy policy, linked at the foot of every page
(source: [`frontend/src/Legal.tsx`](frontend/src/Legal.tsx), in English and Spanish). In short: no
accounts, no server, no cookies and no analytics; what the app remembers stays in your browser; the
chain is public and permanent. They are a draft for a testnet prototype, not legal advice.

## Service fee

When a deal of 100 ada or more is created, the app adds a fee of 0.5 % (minimum 2 ada) as one
more output of the transaction that locks the funds, and shows it before signing. It goes to
the address in `VITE_FEE_ADDRESS`; with no address set, nothing is charged. The contracts do not
enforce it, so whoever uses the libraries directly does not pay: it pays for the service, not the
protocol. Enforcing it in the gate would be a change of the contracts, left for a later version.

## Tests: what is ours

| Layer | Ours | From the template |
|---|---|---|
| Aiken checks | 51 (`condition` 16, `logic` 27, `committee` 8) | 7 (`giftcard`) |
| Off-chain and devnet tests | everything about the gate, condition, tranches, staking, recovery, tokens and committee | the gift card test |
| Frontend | all of it | none |

Only the first column was written for this hackathon.

## Threat model

What the contracts refuse, and what they do not cover. The refusals are checked by
a devnet test that sends each attempt to a live node.

| Who | Cannot |
|---|---|
| Anyone but the claimant | Claim the funds |
| Anyone but the verifier | Move the attested count |
| The verifier | Take an attestation back (the count only goes up), or move the condition elsewhere |
| The claimant | Claim before the rule holds, or take another tranche's funds |
| The funder | Recover before the recovery time |

Output of that test on a devnet (`just test` prints it). Who refuses matters: the
contract scripts refuse the first and fourth rows; in the second and fifth the
transaction cannot even be completed because the required signature is missing, which
a node would also refuse; the sixth is checked by the contracts-library builder before
sending.

| Attempt | Who | Result | Refused by |
|---|---|---|---|
| Claim before any milestone is attested | the participant | refused | gate script |
| Attest a milestone | a stranger | refused | missing signature |
| Attest milestone 1 | the verifier | accepted | |
| Take the attestation back (lower the count) | the verifier | refused | condition script |
| Claim the participant's funds | a stranger | refused | missing signature |
| Recover before the recovery time | the funder | refused | library builder |
| Claim what is released | the participant | accepted | |

What they do **not** cover:

- **The verifier is trusted.** It can attest a milestone that was not met (even several
  at once), or never attest. The text of the milestones is not on chain.
- The inheritance starts to vest when it is locked, not when the owner goes silent,
  and the owner cannot withdraw before the recovery time.
- Not audited; contracts-library is not either. Testnets only.

## Security review

We attacked the contracts, the transactions and the app with unit tests and a local
devnet. The serious finding, a condition accepted at any address, is fixed. The
remaining design limits are listed in [`spec/gate.md`](spec/gate.md#known-limits);
the main one to know is that an inheritance vests from the day it is locked, so an
heir who claims after the calendar ends receives everything at once. This was not
an external audit, and contracts-library is unaudited.

## Preprod deployment

Our validators are parameterised, so each deal has its own policy ID and script
addresses. These belong to the two deals we ran on preprod.

The vesting script is shared by every deal (contracts-library):
`addr_test1wq3dukum8kmu960hemu584wg5mnxwxf3zsege9nkya4ghvg0mmkaq`

### Rewards campaign (1 milestone)

| | |
|---|---|
| Condition NFT policy ID | `3d891b164291af84f54ffa22d0c5e11ae1596e78e8dbd02d744143f8` |
| Condition NFT asset name | `milestones` |
| Condition script address | `addr_test1wp8gg9gezjuqprk9dwwwqshs6tslaknqf7tp7hawvma7sucmu3azq` |
| Gate script hash | `f09d0ba4d4906a6dd0f80da5d6c6fb2f87bfaefc9d59e6bb4aa29d9a` |
| Gate reward address | `stake_test17rcf6zay6jgx5mwslqx6t4kxlvhc00awljw4ne4mf23fmxsxjuelk` |

| Step | Transaction |
|---|---|
| Create condition | [`ccbceafb…`](https://preprod.cardanoscan.io/transaction/ccbceafbd6dd45043a0dc37fa125755a77b465eb9e4cbadcd6ca4ce5ba838633) |
| Lock 20 ADA | [`9a1253fc…`](https://preprod.cardanoscan.io/transaction/9a1253fc4718d128ea74fbdedc1fe252db1aeb84c074c3c792ac0866eabe0e08) |
| Verifier attests the milestone | [`29a84be4…`](https://preprod.cardanoscan.io/transaction/29a84be478c42b03a313aa9c8606c53a98cc9baebe1adaf0803726c068f4dc6f) |
| Participant claims | [`b893015f…`](https://preprod.cardanoscan.io/transaction/b893015f88538dd39aadcc530506bc1ff776d33498b4656e7fefdee50b0f06ac) |
| Recover the unclaimed remainder | [`503496b1…`](https://preprod.cardanoscan.io/transaction/503496b19d05e204e83e12dafc77b818347586749fc8720ae4ecba6f5ccc6ffc) |

### Inheritance (3 minutes of silence)

| | |
|---|---|
| Condition NFT policy ID | `28216db433eede19f13646571ca856b8cc2a9c11956287ee77e0bfcc` |
| Condition NFT asset name | `checkin` |
| Condition script address | `addr_test1wq63hrapssfrhpxduswxujvyvgtsqu8v0uq7hhs3phrf3cgkmrjy3` |
| Gate script hash | `c5fa509e1bd7392df9f8d8c65c8c45128cf95bb54152dc73ef8dd101` |
| Gate reward address | `stake_test17rzl55y7r0tnjt0elrvvvhyvg5fge72mk4q49hrna7xazqg0354v4` |

| Step | Transaction |
|---|---|
| Create condition | [`ad89843e…`](https://preprod.cardanoscan.io/transaction/ad89843eedc53c8ca99a8cf371a66fbf53de5809c357d5d4167a645fa0ec99c7) |
| Lock 20 ADA | [`fa36224b…`](https://preprod.cardanoscan.io/transaction/fa36224bdca10fc68e8485eff51d63970489c7c3817f7fdae0d43d8779c720e3) |
| Heir claims after the grace period | [`9b17201d…`](https://preprod.cardanoscan.io/transaction/9b17201dfc5cc343780f53be9a258c597fb42d6320fb317047470dd06eccd24c) |
| Owner checks in, closing the gate | [`606dd9ef…`](https://preprod.cardanoscan.io/transaction/606dd9ef1331144854386e12c3206aa7a7869cb56f184d7a6d8c0ee080b91ba3) |

### Campaign with a committee (1 of 2 verifiers)

Uses the `committee` validator instead of `condition`. The second member is a
throwaway address that never signs.

| | |
|---|---|
| Condition NFT policy ID | `28aef2b9615e42aeef47af75f3f95a0711b4367869c38b966a9030fe` |
| Condition NFT asset name | `milestones` |
| Committee script address | `addr_test1wqtf80efvulm5dlj3ap9gwdldxn40hzztndk4th7g6pv3mcgpdvt9` |
| Gate script hash | `43eae0cc8cd81ba45b36f2845feb08ae11a5463512353ee059b84d9f` |
| Gate reward address | `stake_test17pp74cxv3nvphfzmxmegghltpzhprf2xx5fr20hqtxuym8cxdp2xm` |

| Step | Transaction |
|---|---|
| Create condition | [`9ff0ef08…`](https://preprod.cardanoscan.io/transaction/9ff0ef08bcd9c6e6c5e50336e17f75934c06724328dc25223757f1cca1640d61) |
| Lock 20 ADA | [`fa8aa8f4…`](https://preprod.cardanoscan.io/transaction/fa8aa8f49328648ae86ffd329b39bdf733b3721866ac8d53690a7bac67d9a183) |
| Committee attests the milestone | [`b138df18…`](https://preprod.cardanoscan.io/transaction/b138df186aad1accc8a6cf46c600f11a83c876d62fa21eada62d2eda5ddaf5a3) |

### Campaign with a committee (2 of 2 verifiers)

Each verifier signed from a separate wallet account, passing the transaction
as a code inside the app.

| | |
|---|---|
| Condition NFT policy ID | `9277b90b45cc7397403974b2026720ae17bbaa9dd9c713147aad4814` |
| Condition NFT asset name | `milestones` |
| Committee script address | `addr_test1wpqleqheqq273cczda4n0qplxt6vwv7fz4nuhcjrxjuy57g43q9fm` |
| Gate script hash | `e63b44ca3c7b908265cbfb7370fef6dcf2d088eae1139ffea6bd9528` |

| Step | Transaction |
|---|---|
| Create condition | [`ae3b8978…`](https://preprod.cardanoscan.io/transaction/ae3b8978e28747b1fb4b9867d8c9706dc6efa1996c0bbf736417d05f56694be4) |
| Lock 20 ADA | [`e25a9a8d…`](https://preprod.cardanoscan.io/transaction/e25a9a8db864f7f243827c623ebad57f002dfe70cd80f8af2eac6c560e8190e4) |
| Both verifiers attest the milestone | [`4a90d9f4…`](https://preprod.cardanoscan.io/transaction/4a90d9f4df3bce21aec020ac19d8de52a942db065afc3912a7a41f1336fd30ab) |

### Campaign claimed by a separate account

One account funded and attested; another opened the invitation link, saved the
deal and claimed.

| Step | Transaction |
|---|---|
| Create condition | [`8e095062…`](https://preprod.cardanoscan.io/transaction/8e0950622a08c14038a9711982ab6d448844e7b5426b1da2a63202273330abc5) |
| Lock 20 ADA | [`ea442d1f…`](https://preprod.cardanoscan.io/transaction/ea442d1f678e016f04cb2cc5e70c113f4b789b345625e45007c84e60e277984c) |
| Attest the milestone | [`8cddf598…`](https://preprod.cardanoscan.io/transaction/8cddf5988c7d774964892ac1d970e512b2a3b2f80b7b4f27bd667fe0833b1e62) |
| The participant claims 20 ADA | [`02a692ca…`](https://preprod.cardanoscan.io/transaction/02a692caec258d73147dd093187f6ca17611ac3de692b46a39fc39d2f9bd5729) |

### Inheritance with a token and an NFT

10 ADA, 500 units of a test token and one test NFT, claimed by a separate account
in two parts.

| | |
|---|---|
| Condition NFT policy ID | `b34d94268986f05ae9270a12705dfb947be7e76c8a5723219aa26197` |
| Condition script address | `addr_test1wrxrguen0xz7ntcg4lumjvn4q6zdms0l05wy06tevc4ckeq53gx93` |
| Gate script hash | `4d19c90acd1452b2cae0ab56f5e88e396df719bf8bab505d242305a0` |

| Step | Transaction |
|---|---|
| Mint the test token and NFT | [`4c419340…`](https://preprod.cardanoscan.io/transaction/4c419340d999449ce31d8c09e18fcde4750255c777abefc48b25aaf6ab6b898e) |
| Create condition | [`94ce8d72…`](https://preprod.cardanoscan.io/transaction/94ce8d724ec70c012b183e5496e9082156fd346578a23757d88719bc262fe0b9) |
| Lock ADA, tokens and NFT | [`031a6735…`](https://preprod.cardanoscan.io/transaction/031a67358978be5cb6f1401b42a0ab6a9792e9c6a5fc9cfe5a0d8b724ed474b2) |
| Heir claims part | [`c760a65f…`](https://preprod.cardanoscan.io/transaction/c760a65fe61a48464e3a482066ea7ab9a6864dc8db48e261fcd722e1389b31c0) |
| Heir claims the rest, with the NFT | [`abf0e1d0…`](https://preprod.cardanoscan.io/transaction/abf0e1d032a59d89cf04d20cc1aed5d23b7eef596eddbfb59bf90e77ca9295f3) |

Apart from the second verifier, and the participant or heir in the runs that say
so, a single wallet account played every role.

## Repository layout

| Directory | Contents |
|---|---|
| `on-chain/` | Aiken validators: `gate`, `condition`, `condition_nft`, `committee` (and the template's `giftcard.ak` example, not part of this product) |
| `off-chain/` | MeshJS transaction builders ([`vested.ts`](off-chain/src/vested.ts)) |
| `frontend/` | React + Vite app |
| `devnet/` | Yaci DevKit scripts |
| `spec/` | Protocol specification |

[`BITACORA.md`](BITACORA.md) is the work log (in Spanish), and [`AGENTS.md`](AGENTS.md)
holds the guidance given to the AI coding assistant used during development.

### Campaign paid in 3 tranches, with staking and a receipt

30 ada split into three tranches of 10, one per milestone, locked at an address that
carries the funder's stake key.

| | |
|---|---|
| Condition NFT policy ID | `103b7f7c32718c779160a2b4d3b64f8fa74a74c469312c23e6e02dbb` |
| Condition NFT asset name | `milestones` |
| Condition script address | `addr_test1wzu3ycfsv3yqvae42lky8mp775y7snklzpntzufvyff0puget76r4` |
| Gate reward address, tranche 1 (opens at 1 milestone) | `stake_test17r0w9y8fy73lc3l347ey9ey4uj87y29dwjr9w4d780j3thqvnuhxa` |
| Gate reward address, tranche 2 (opens at 2) | `stake_test17z4n7pcllnptx77zcuqklm6sctgfq69gnyla5ettnsca3jq52a7uy` |
| Gate reward address, tranche 3 (opens at 3) | `stake_test17zru75wwflnyp5fy00947q8d7fwhm3emlduvat2hta95drqj0z82m` |
| Funds address (the funder's stake key, `addr_test1z…`) | `addr_test1zq3dukum8kmu960hemu584wg5mnxwxf3zsege9nkya4ghvfu3xfaglp9q4wrtrzxfhd8sw498089435hqz9sqg0pft6q2sutcx` |

| Step | Transaction |
|---|---|
| Create condition | [`8e009a39…`](https://preprod.cardanoscan.io/transaction/8e009a398f75c02e75f8260eb23401e3ec7a17daa69e7ab3502ba0a2851a1296) |
| Register the three gates, in one transaction | [`a64cc8c3…`](https://preprod.cardanoscan.io/transaction/a64cc8c3f176224972c255f5cbc40cd56ac80732e5f21ad9d8b0936cab849ad9) |
| Lock the three tranches, in one transaction (three outputs of 10 ada) | [`edc5b1e4…`](https://preprod.cardanoscan.io/transaction/edc5b1e4a99ec736c20b4d326df83b8d6f054c506a1a191c31b7afd9b819464a) |
| Verifier attests milestone 1 (only tranche 1 opens) | [`5b62fa40…`](https://preprod.cardanoscan.io/transaction/5b62fa40de82a03854e4720f57a804e3474e0c981c5ac96fc0bb9755ee30357c) |
| Verifier attests milestone 2 | [`65839836…`](https://preprod.cardanoscan.io/transaction/65839836e4dbb38f337c84885495c49868f9857bb45a0b4d72ce3c6176015db8) |
| Participant claims what tranche 1 has released, and nothing of the others | [`c02f2478…`](https://preprod.cardanoscan.io/transaction/c02f2478a5bf0bbbbffb150a1fa122ee9cd85da82b74addcd19ac8635523d6d9) |
| Verifier attests milestone 3, with a receipt (CIP-20 message with the link, in metadata label 674) | [`ea734eb8…`](https://preprod.cardanoscan.io/transaction/ea734eb8010840ca8a74998f6d568b466b9165385937ae62ceef44dcb790955d) |

The creation took three signatures, however many tranches there are. The claim was
made from a separate participant account through an invitation link.

## What is new and what is not

Written during the hackathon: the four validators and their tests, `vested.ts` and
its tests, the frontend, the specification, and the changes that let the devnet tests
run with the Docker devkit.

Pre-existing, and not ours:

- The project scaffold generated by
  [cardano-init](https://github.com/input-output-hk/cardano-init) (first commit),
  including its **gift card + Settings** example (`giftcard.ak`, `contract.ts`,
  `settings.ts`, `cli.ts` and their tests), which is not part of this product.
- [contracts-library](https://github.com/input-output-hk/contracts-library): linear
  vesting and the `withdraw_zero` helper.
- Aiken, MeshJS, Yaci DevKit, React and Vite.

## Known limits

- **Not audited.** Neither is contracts-library. Testnets only.
- The authority is trusted: a verifier can attest a milestone that was not met.
- There is no early forfeiture: unclaimed funds return only at the recovery time.
- Tranches work with one verifier and ada only for now; a committee or tokens use the
  single-gate form.
- Check-in reminders are a calendar file the person adds themselves; the app sends nothing.
