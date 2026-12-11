# Developer notes

What we ran into while building on cardano-init, contracts-library, MeshJS and
Yaci DevKit during the hackathon. These are observations from our own runs, with
what we did about each. Versions: Aiken 1.1.24, `@meshsdk/core` 2.0.1,
`@contracts-library/meshjs` 0.2.0.

## What worked well

- **Composing without forking.** The library's linear vesting takes a script as
  its beneficiary, so our rule lives in a separate gate that is invoked with a
  zero withdrawal. The vesting contract is used as published.
- **One devnet script for two setups.** The generated `devnet-test.sh` runs with
  the npm package or the Docker distribution. The latter is what made an Intel
  Mac usable, since the npm package does not support it.
- `just build` and `just test` from a fresh clone were enough to check the whole
  project.

## Friction, and what we did

| What happened | What we did |
|---|---|
| On the devnet, a validity upper bound one hour ahead was refused (`TimeTranslationPastHorizon`), although preprod accepts it. | Tests use five minutes; the app uses six hours for co-signing on preprod. |
| A transaction rebuilt from CBOR (`builder.fromCbor`) was not signed until `sign({ signers })` was called. | Co-signing passes the signer explicitly, and a devnet test covers two wallets. |
| Mesh decodes a datum's constructor index as a `bigint`, so a comparison with a number silently failed and every condition read as the same kind. | Compare after converting, with a test. Only a real wallet run showed it. |
| When the provider answered 429, the UTxO query came back as an empty list, which the app showed as "no funds". | Confirm an empty answer before believing it; share and space out reads. |
| Koios did not let the browser read its responses (no CORS header). | The dev server forwards the requests. |
| The gate's reward address must be registered before the first claim, and registering twice is an error. | The app registers during creation and treats "already registered" as done. |
| A CIP-30 wallet may leave its collateral out of the UTxOs it lists. | The co-sign check also compares the key behind every input and collateral. |
| Anyone can send small UTxOs that look like a vesting to the shared script address. | Match the whole datum, and take the one holding the deal's total first. |

## What we would have liked

- A note in the template about the devnet's short validity horizon.
- An example of a transaction signed by two separate wallets.
