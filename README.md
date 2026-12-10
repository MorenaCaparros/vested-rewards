# vested-rewards

Funds on Cardano that unlock gradually, **and only if a condition holds**.

Built for the Cardano DevX Hackathon (10–13 December 2026).

## Team

- **Morena Caparrós** ([@MorenaCaparros](https://github.com/MorenaCaparros)), solo participant

## What it does

A linear vesting answers *when* money can be claimed. It does not answer *whether*
it should be. This project adds that second question: the vesting from
[contracts-library](https://github.com/input-output-hk/contracts-library) is locked
with a **gate** script as its beneficiary, and the gate lets the claimant through
only while a rule holds against on-chain state.

One engine, two uses:

| | Rewards campaign | Inheritance in instalments |
|---|---|---|
| Who claims | A participant | An heir |
| Rule | Enough milestones attested | The owner has been silent longer than a grace period |
| Who updates the state | A verifier | The owner, by checking in |
| Why | Rewards stay with people who actually deliver | Family is not locked out, and nothing moves while you are around |

Whatever is not claimed returns to whoever funded it after the recovery time.

## How it works

1. **Condition.** A one-shot NFT is minted and sent to the `condition` script with
   its state (milestone count, or time of the last check-in). Only the authority can
   update it, only forwards, and the NFT never leaves.
2. **Gate.** A withdraw-0 script, parameterised by claimant, NFT and rule. It reads
   the condition as a reference input and requires the claimant's signature.
3. **Vesting.** The contracts-library linear vesting, with the gate as beneficiary.

The full specification, with invariants and known limits, is in
[`spec/gate.md`](spec/gate.md).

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
does not allow direct calls from a browser. The preprod runs below used Demeter,
except the heir's last claim, signed and submitted through Koios.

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

## Preprod deployment

Our validators are parameterised, so each deal has its own policy ID and script
addresses. These belong to the two deals we ran on preprod.

The vesting script is shared by every deal (contracts-library):
`addr_test1wq3dukum8kmu960hemu584wg5mnxwxf3zsege9nkya4ghvg0mmkaq`

### Rewards campaign (1 milestone)

| | |
|---|---|
| Condition NFT policy ID | `95283948ab4a370be7551abdecf81c96730a7217ff65c05cfc564558` |
| Condition NFT asset name | `milestones` |
| Condition script address | `addr_test1wq4zsqu9649q3x7j7vhn6uf5qpgn2lak25dkmcwzkxge0xglndz80` |
| Gate script hash | `e17e918b71b098ca602e97ff5cadbf5b7e1c2707d675d92296b14b75` |
| Gate reward address | `stake_test17rshayvtwxcf3jnq96tl7h9dhadhu8p8qlt8tkfzj6c5kag8n64h5` |

| Step | Transaction |
|---|---|
| Create condition | [`231692bf…`](https://preprod.cardanoscan.io/transaction/231692bfc73980cb2d7df7156509adf27c51098bf703289f17b9e42bf53d444d) |
| Lock 20 ADA | [`32d58426…`](https://preprod.cardanoscan.io/transaction/32d58426a1ec86505e897832b8a41c51bbec21ae43fd5c5b17b4144fb1ce15d0) |
| Recover the unclaimed remainder | [`593b77ee…`](https://preprod.cardanoscan.io/transaction/593b77ee0edf33f79cb4906dfc7f1930bc3c49fed3c395a0524c21ad45f34f06) |

### Inheritance (3 minutes of silence)

| | |
|---|---|
| Condition NFT policy ID | `8ea9be88317f2cc1f2524b7513d290ada9e1cfc5da955e1228404937` |
| Condition NFT asset name | `checkin` |
| Condition script address | `addr_test1wrwzft3gnnk7rgnumxwtghyv3te2ngvseyh284z6gcntnkq6yuf37` |
| Gate script hash | `5248b1326ee0fb2a7960e4ab79b2cfae9b2a621a7ffa998a3b84231c` |
| Gate reward address | `stake_test17pfy3vfjdms0k2nevrj2k7dje7hfk2nzrfll4xv28wzzx8qzt2ny3` |

| Step | Transaction |
|---|---|
| Lock 20 ADA | [`a65b063b…`](https://preprod.cardanoscan.io/transaction/a65b063b45724513a5707e433d021dac0a5cec9dd6e7400b0344a9c2c7c533a3) |
| Heir claims after the grace period | [`8a03e361…`](https://preprod.cardanoscan.io/transaction/8a03e36198f45ade6767fac727a3858ca61d61089bd0c39b70847f2d7ea80747) |
| Owner checks in, closing the gate | [`d2d554d8…`](https://preprod.cardanoscan.io/transaction/d2d554d8815b66929d294ac64e0d62eee19b28c3445924b43df6729119a2fcb6) |
| Heir claims the rest (via Koios) | [`ec895012…`](https://preprod.cardanoscan.io/transaction/ec895012c4512bed25cc0b78826c367253f98a5483b28371c3ea399907aea849) |

In these runs a single wallet account played every role.

## Repository layout

| Directory | Contents |
|---|---|
| `on-chain/` | Aiken validators: `gate`, `condition`, `condition_nft` |
| `off-chain/` | MeshJS transaction builders ([`vested.ts`](off-chain/src/vested.ts)) |
| `frontend/` | React + Vite app |
| `devnet/` | Yaci DevKit scripts |
| `spec/` | Protocol specification |

[`BITACORA.md`](BITACORA.md) is the work log (in Spanish), and [`AGENTS.md`](AGENTS.md)
holds the guidance given to the AI coding assistant used during development.

## What is new and what is not

Written during the hackathon: the three validators and their tests, `vested.ts` and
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
- Check-in reminders happen outside the chain and are not built.
