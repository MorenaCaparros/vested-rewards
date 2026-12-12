import {
  applyParamsToScript,
  builtinByteString,
  BuiltTx,
  certificate,
  conStr0,
  conStr1,
  deserializeDatum,
  guard,
  IFetcher,
  integer,
  ISubmitter,
  mConStr0,
  metadata,
  mConStr1,
  mint,
  NetworkInput,
  output,
  outputReference,
  referenceInput,
  resolveScriptHash,
  deserializeAddress,
  list,
  serializeData,
  serializePlutusScript,
  serializeRewardAddress,
  spend,
  stringToHex,
  TxBuilder,
  TxWallet,
  UTxO,
  validity,
} from "@meshsdk/core";
import {
  cancelParts,
  claimParts,
  lockParts,
  requiredRemainder,
  sortVestingBundle,
  vestingDatumToData,
  vestingScript,
  vestingScriptAddress,
  type VestingDatum,
} from "@contracts-library/meshjs";

import { bundledBlueprint } from "./blueprint.generated.js";
import { findValidator, LANGUAGE_VERSION } from "./contract.js";

// Off-chain bindings for the conditional vesting gate (see ../../spec/gate.md).
//
// One engine, two uses:
//   - a rewards campaign: the claimant can only claim while a verifier has
//     attested enough milestones (`milestones` rule);
//   - an inheritance: the heir can only claim once the owner has been silent
//     for longer than a grace period (`inactivity` rule).
//
// The vesting itself is the contracts-library linear vesting. The gate is the
// script that stands in as its beneficiary. Like contract.ts, this module has no
// Node-only dependencies, so a browser frontend can import it.

/** When the gate lets the claimant through. Times are in milliseconds. */
export type Rule =
  | { kind: "milestones"; required: number }
  | { kind: "inactivity"; graceMs: number };

/** What the condition UTxO holds. */
export type ConditionState =
  | { kind: "attested"; count: number }
  | { kind: "heartbeat"; lastCheckin: number };

/** Where the vesting, the gate and the condition are tied together. */
export type VestedParams = {
  /**
   * Stake key hash the locked funds are delegated with, usually the funder's, so
   * their ada keeps earning for them while locked. The library's vesting keeps
   * the whole address, stake part included, on every claim.
   */
  stake?: string;
  /** The wallet UTxO the condition NFT is minted against (one-shot). */
  seed: { txHash: string; outputIndex: number };
  /** Name of the condition NFT, as plain text. */
  nftName: string;
  /** Key hash of whoever updates the condition (verifier or owner). */
  authority: string;
  /** Key hash of whoever claims (participant or heir). */
  claimant: string;
  /** Key hash of whoever locked the funds and recovers the remainder. */
  locker: string;
  rule: Rule;
  /**
   * Several verifiers instead of one: `threshold` of `members` must sign each
   * attestation. Only for milestone rules; `authority` is then unused on chain.
   */
  committee?: { members: string[]; threshold: number };
};

/** The vesting terms. Times are POSIX milliseconds. */
/** A native token or NFT locked along with the ada. Both ids are hex. */
export type VestedToken = { policyId: string; assetName: string; total: bigint };

export type VestingTerms = {
  lovelace: bigint;
  /** Released over the same schedule. An NFT (total 1) comes out whole at `endTime`. */
  tokens?: VestedToken[];
  startTime: number;
  endTime: number;
  /** Must be strictly after `endTime`. */
  recoveryTime: number;
};

/** Everything derived from the params. Pure: no wallet, no network. */
export type VestedScripts = {
  nftScript: string;
  nftPolicyId: string;
  /** Full asset unit (policy id + hex name) of the condition NFT. */
  nftUnit: string;
  nftNameHex: string;
  conditionScript: string;
  conditionAddress: string;
  gateScript: string;
  gateHash: string;
  gateRewardAddress: string;
  vestingAddress: string;
};

/** Rule as the Plutus data the gate is parameterised with. */
export function ruleToJson(rule: Rule) {
  return rule.kind === "milestones"
    ? conStr0([integer(rule.required)])
    : conStr1([integer(rule.graceMs)]);
}

/** Condition as the datum the condition UTxO holds. */
export function conditionToData(state: ConditionState) {
  return state.kind === "attested"
    ? mConStr0([state.count])
    : mConStr1([state.lastCheckin]);
}

/** Read a condition datum back from a UTxO's inline datum. */
export function conditionFromUtxo(utxo: UTxO): ConditionState {
  const datum = deserializeDatum<{ constructor: bigint; fields: { int: bigint }[] }>(
    utxo.output.plutusData!,
  );
  const value = Number(datum.fields[0]!.int);
  // Mesh gives the constructor index as a bigint.
  return Number(datum.constructor) === 0
    ? { kind: "attested", count: value }
    : { kind: "heartbeat", lastCheckin: value };
}

/**
 * The vesting datum that ties the pieces together: the gate is the
 * beneficiary, the locker is a key.
 */
export function vestingDatumFor(
  params: VestedParams,
  scripts: VestedScripts,
  terms: VestingTerms,
): VestingDatum {
  return {
    beneficiary: { kind: "script", hash: scripts.gateHash },
    locker: { kind: "key", hash: params.locker },
    vesting: bundleOf(terms),
    startTime: terms.startTime,
    endTime: terms.endTime,
    recoveryTime: terms.recoveryTime,
  };
}

/** What a deal locks, in the order the library requires. */
const bundleOf = (terms: VestingTerms): VestingDatum["vesting"] =>
  sortVestingBundle([
    { policyId: "", assetName: "", total: terms.lovelace },
    ...(terms.tokens ?? []),
  ]);

/**
 * The ada a UTxO holding tokens needs to exist: more than the library's default
 * of 1.5 ada, and more for each token. Undefined keeps the default.
 */
export const minAdaFor = (datum: VestingDatum): bigint | undefined =>
  datum.vesting.length > 1 ? 2_000_000n + 500_000n * BigInt(datum.vesting.length - 1) : undefined;

/** Plutus data of a datum in a comparable form, whatever its CBOR encoding. */
const normalized = (cbor: string) =>
  JSON.stringify(deserializeDatum(cbor), (_key, value) =>
    typeof value === "bigint" ? value.toString() : value,
  );

/** How much of one vested asset a UTxO holds. */
export const holdingOf = (utxo: UTxO, asset: { policyId: string; assetName: string }): bigint => {
  const unit = asset.policyId === "" ? "lovelace" : asset.policyId + asset.assetName;
  return BigInt(utxo.output.amount.find((a) => a.unit === unit)?.quantity ?? "0");
};

/**
 * The vesting UTxOs of one deal. Anyone can lock funds that name a gate, so the
 * whole datum has to match. Among exact copies, those that do not exceed the
 * deal's totals come first, the fullest one ahead (tokens before ada), so a dust
 * copy cannot take its place.
 */
export function matchVestingUtxos(utxos: UTxO[], datum: VestingDatum): UTxO[] {
  const expected = normalized(serializeData(vestingDatumToData(datum)));
  const matches = (utxo: UTxO) => {
    try {
      return normalized(utxo.output.plutusData ?? "") === expected;
    } catch {
      return false;
    }
  };
  // Ada sorts first in the bundle; compare it last.
  const assets = [...datum.vesting].reverse();
  const over = (utxo: UTxO) => (assets.some((x) => holdingOf(utxo, x) > x.total) ? 1 : 0);
  const fuller = (a: UTxO, b: UTxO) => {
    for (const x of assets) {
      const difference = holdingOf(b, x) - holdingOf(a, x);
      if (difference !== 0n) return difference > 0n ? 1 : -1;
    }
    return 0;
  };
  return utxos.filter(matches).sort((a, b) => over(a) - over(b) || fuller(a, b));
}

/** A flat payment to the service, added to the locking transaction. The contracts never see it. */
export type ServiceFee = { address: string; lovelace: bigint };

const feeOutput = (fee?: ServiceFee) =>
  fee && fee.lovelace > 0n ? [output({ address: fee.address, value: { lovelace: fee.lovelace } })] : [];

export type Tranche = { params: VestedParams; terms: VestingTerms };

/**
 * A campaign paid in tranches: one gate per milestone over the same condition,
 * the k-th opening at k milestones, each holding an equal share of the ada. The
 * last one takes what the division leaves over.
 */
export function tranchesOf(params: VestedParams, terms: VestingTerms): Tranche[] {
  if (params.rule.kind !== "milestones" || params.rule.required < 2) {
    throw new Error("Tranches need a campaign with at least two milestones.");
  }
  if (terms.tokens?.length) throw new Error("Tranches only split ada, not tokens.");
  const n = params.rule.required;
  const share = terms.lovelace / BigInt(n);
  return Array.from({ length: n }, (_, i) => ({
    params: { ...params, rule: { kind: "milestones" as const, required: i + 1 } },
    terms: { ...terms, lovelace: i === n - 1 ? terms.lovelace - share * BigInt(n - 1) : share },
  }));
}

/** Text cut into pieces of at most 64 bytes, as transaction metadata requires. */
export function messageLines(text: string): string[] {
  const encoder = new TextEncoder();
  const lines: string[] = [""];
  for (const char of text) {
    if (encoder.encode(lines.at(-1) + char).length > 64) lines.push(char);
    else lines[lines.length - 1] += char;
  }
  return lines;
}

/** The ledger's complaint when a stake credential is registered twice. */
export const isAlreadyRegistered = (error: unknown) =>
  /StakeKeyRegistered|StakeKeyAlreadyRegistered|already\s*registered/i.test(
    error instanceof Error ? `${error.message} ${JSON.stringify(error)}` : JSON.stringify(error),
  );

/**
 * A claim must leave locked what has not vested yet. A UTxO holding no more
 * than that has nothing to pay, and building the claim anyway would make up
 * the difference from the claimant's own wallet.
 */
export function assertClaimable(vestingUtxo: UTxO, terms: VestingTerms, atMs: number): void {
  const vesting = bundleOf(terms);
  const required = requiredRemainder(
    { vesting, startTime: terms.startTime, endTime: terms.endTime } as VestingDatum,
    Math.floor(atMs),
  );
  const unvested = vesting.map((asset) => ({
    held: holdingOf(vestingUtxo, asset),
    must: required.find((r) => r.policyId === asset.policyId && r.assetName === asset.assetName)?.total ?? 0n,
  }));
  if (unvested.some((x) => x.held < x.must) || unvested.every((x) => x.held === x.must)) {
    throw new Error("Nothing to claim: this UTxO holds no more than what is still unvested.");
  }
}

export type VestedProvider = IFetcher & ISubmitter;

export type VestedRewardsInput = {
  provider: VestedProvider;
  /** "preview", "preprod", "mainnet", or a devnet's `customNetwork(...)`. */
  network: NetworkInput;
  /** 0 for test networks, 1 for mainnet. */
  networkId: 0 | 1;
  /** The wallet that pays, gets the change and signs. */
  wallet: TxWallet;
};

/** Is `blueprint` bundled? The gate needs it to derive its scripts. */
function code(suffix: string): string {
  if (bundledBlueprint === null) {
    throw new Error(
      "No blueprint was bundled into this build. Run the on-chain `just build` first.",
    );
  }
  return findValidator(bundledBlueprint, suffix);
}

export class VestedRewards {
  private readonly provider: VestedProvider;
  private readonly wallet: TxWallet;
  private readonly networkId: 0 | 1;
  private readonly builder: TxBuilder;

  constructor(input: VestedRewardsInput) {
    this.provider = input.provider;
    this.wallet = input.wallet;
    this.networkId = input.networkId;
    this.builder = new TxBuilder({ network: input.network, provider: input.provider });
  }

  /** One wallet UTxO to mint the condition NFT against. */
  selectSeed = async (): Promise<{ txHash: string; outputIndex: number }> => {
    const { utxos } = await this.builder.readPayer(this.wallet);
    const seed = utxos[0];
    if (seed === undefined) throw new Error("No UTxOs found in wallet");
    return { txHash: seed.txHash, outputIndex: seed.outputIndex };
  };

  /** Derive every script, hash and address from the params. Pure. */
  getScripts(params: VestedParams): VestedScripts {
    const nftNameHex = stringToHex(params.nftName);
    const nftScript = applyParamsToScript(
      code("condition_nft.mint"),
      [
        outputReference(params.seed.txHash, params.seed.outputIndex),
        builtinByteString(nftNameHex),
      ],
      "JSON",
    );
    const nftPolicyId = resolveScriptHash(nftScript, LANGUAGE_VERSION);
    const { committee } = params;
    const conditionScript = applyParamsToScript(
      code(committee ? "committee.spend" : "condition.spend"),
      [
        ...(committee
          ? [list(committee.members.map(builtinByteString)), integer(committee.threshold)]
          : [builtinByteString(params.authority)]),
        builtinByteString(nftPolicyId),
        builtinByteString(nftNameHex),
      ],
      "JSON",
    );
    const conditionHash = resolveScriptHash(conditionScript, LANGUAGE_VERSION);
    const gateScript = applyParamsToScript(
      code("gate.withdraw"),
      [
        builtinByteString(params.claimant),
        builtinByteString(conditionHash),
        builtinByteString(nftPolicyId),
        builtinByteString(nftNameHex),
        ruleToJson(params.rule),
      ],
      "JSON",
    );
    const gateHash = resolveScriptHash(gateScript, LANGUAGE_VERSION);
    return {
      nftScript,
      nftPolicyId,
      nftUnit: nftPolicyId + nftNameHex,
      nftNameHex,
      conditionScript,
      conditionAddress: this.builder.scriptAddress({
        code: conditionScript,
        version: LANGUAGE_VERSION,
      }),
      gateScript,
      gateHash,
      gateRewardAddress: serializeRewardAddress(gateHash, true, this.networkId),
      vestingAddress: params.stake
        ? serializePlutusScript(vestingScript(), params.stake, this.networkId).address
        : vestingScriptAddress(this.networkId),
    };
  }

  /**
   * 1. Create the condition: spend the seed, mint the NFT, and pay it to the
   * condition script with its initial state.
   */
  createCondition = async (
    params: VestedParams,
    initial: ConditionState,
  ): Promise<BuiltTx> => {
    const s = this.getScripts(params);
    const { utxos } = await this.builder.readPayer(this.wallet);
    const seed = utxos.find(
      (u) => u.txHash === params.seed.txHash && u.outputIndex === params.seed.outputIndex,
    );
    if (seed === undefined) throw new Error("The seed UTxO is no longer in the wallet");
    return this.builder.build(
      [
        spend.pubKey({ utxo: seed, label: "seed" }),
        mint.plutus({
          script: { code: s.nftScript, version: LANGUAGE_VERSION },
          redeemer: { data: mConStr0([]) },
          assets: { [s.nftNameHex]: 1n },
        }),
        output({
          address: s.conditionAddress,
          value: { [s.nftUnit]: 1n },
          datum: { type: "inline", data: conditionToData(initial) },
          label: "condition",
        }),
      ],
      { payer: this.wallet },
    );
  };

  /**
   * 2. Register the gate's stake credential, so it can later be invoked as a
   * withdraw-0. The gate's `publish` handler approves it.
   */
  registerGate = async (params: VestedParams): Promise<BuiltTx> => this.registerGates([params]);

  /** Several gates in one transaction, as a campaign paid in tranches needs. */
  registerGates = async (list: VestedParams[]): Promise<BuiltTx> =>
    this.builder.build(
      list.map((params) => {
        const s = this.getScripts(params);
        return certificate.stakeRegistration({
          stake: s.gateRewardAddress,
          witness: {
            plutus: { code: s.gateScript, version: LANGUAGE_VERSION },
            redeemer: { data: mConStr0([]) },
          },
        });
      }),
      { payer: this.wallet },
    );

  /** 3. Lock the funds in the library vesting, with the gate as beneficiary. */
  lock = async (params: VestedParams, terms: VestingTerms, fee?: ServiceFee): Promise<BuiltTx> =>
    this.builder.build([...this.lockOutputs(params, terms), ...feeOutput(fee)], { payer: this.wallet });

  /** Several locks in one transaction: either all of them happen or none. */
  lockMany = async (list: Tranche[], fee?: ServiceFee): Promise<BuiltTx> =>
    this.builder.build(
      [...list.flatMap(({ params, terms }) => this.lockOutputs(params, terms)), ...feeOutput(fee)],
      { payer: this.wallet },
    );

  private lockOutputs(params: VestedParams, terms: VestingTerms) {
    const s = this.getScripts(params);
    const datum = vestingDatumFor(params, s, terms);
    // Also checks the schedule and the bundle.
    const parts = lockParts({ datum, networkId: this.networkId, minUtxoLovelace: minAdaFor(datum) });
    if (!params.stake) return parts;
    // Same value and datum, at the address that carries the stake key.
    const value = datum.vesting.map((a) => ({
      unit: a.policyId === "" ? "lovelace" : a.policyId + a.assetName,
      quantity: a.total.toString(),
    }));
    return [
      output({ address: s.vestingAddress, value, datum: { type: "inline", data: vestingDatumToData(datum) } }),
    ];
  }

  /**
   * 4. Update the condition (attest a milestone, or check in). The authority
   * signs; the validity range is short so a check-in cannot be dated far ahead.
   */
  updateCondition = async (
    params: VestedParams,
    conditionUtxo: UTxO,
    next: ConditionState,
    window: { untilMs: number; fromMs?: number },
    /** For a committee: the members who are going to sign, this wallet first. */
    signers: string[] = [params.authority],
    /** A public, permanent note, such as where the delivered work can be seen. */
    receipt = "",
  ): Promise<BuiltTx> => {
    const s = this.getScripts(params);
    return this.builder.build(
      [
        spend.plutus({
          utxo: conditionUtxo,
          script: { code: s.conditionScript, version: LANGUAGE_VERSION },
          redeemer: { data: mConStr0([]) },
          label: "condition",
        }),
        output({
          address: s.conditionAddress,
          value: { [s.nftUnit]: 1n },
          datum: { type: "inline", data: conditionToData(next) },
          label: "condition-next",
        }),
        ...signers.map((keyHash) => guard.pubKey({ keyHash })),
        // CIP-20 message, which explorers show with the transaction.
        ...(receipt.trim()
          ? [metadata({ metadataLabel: 674, value: { msg: messageLines(receipt.trim()) } })]
          : []),
        validity(
          window.fromMs === undefined
            ? { until: window.untilMs }
            : { from: window.fromMs, until: window.untilMs },
        ),
      ],
      { payer: this.wallet },
    );
  };

  /**
   * Add this wallet's signature to a committee attestation another member
   * started. Before signing, check that the signature can do nothing else: it spends this deal's condition,
   * none of this wallet's funds and no other script, and it neither mints,
   * certifies nor withdraws. The committee script itself only accepts the count
   * going up by one.
   */
  coSignAttestation = async (
    params: VestedParams,
    conditionUtxo: UTxO,
    txCbor: string,
  ): Promise<BuiltTx> => {
    const refuse = (why: string): never => {
      throw new Error(`Refusing to sign: ${why}.`);
    };
    if (!params.committee) refuse("this deal has a single verifier");
    const built = await this.builder.fromCbor(txCbor.trim());
    const { body } = built.prototype;
    if (body.mint || body.certs?.length || body.withdrawals || body.voting_procedures?.length ||
      body.voting_proposals?.length || body.donation) {
      refuse("it does more than attest");
    }
    const ref = (txHash: string, index: number) => `${txHash}#${index}`;
    const mine = new Set(
      (await this.builder.readPayer(this.wallet)).utxos.map((u) => ref(u.txHash, u.outputIndex)),
    );
    const condition = ref(conditionUtxo.input.txHash, conditionUtxo.input.outputIndex);
    // A wallet may leave its collateral out of the UTxOs it lists, so what is
    // spent is also checked against every key it has an address for.
    const addresses = this.wallet as unknown as {
      getChangeAddress(): Promise<string>;
      getUsedAddresses(): Promise<string[]>;
    };
    const myKeys = new Set(
      [await addresses.getChangeAddress(), ...(await addresses.getUsedAddresses())].map(
        (address) => deserializeAddress(address).pubKeyHash,
      ),
    );
    let spendsCondition = false;
    for (const input of [...body.inputs, ...(body.collateral ?? [])]) {
      const id = ref(input.transaction_id, input.index);
      if (mine.has(id)) refuse("it spends funds from your wallet");
      if (id === condition) {
        spendsCondition = true;
        continue;
      }
      const utxo = (await this.provider.fetchUTxOs(input.transaction_id, input.index))[0];
      const owner = utxo && deserializeAddress(utxo.output.address).pubKeyHash;
      if (!owner) refuse("it spends another contract's funds");
      else if (myKeys.has(owner)) refuse("it spends funds from your wallet");
    }
    if (!spendsCondition) refuse("it is not for the current state of this deal");
    // A transaction read from CBOR has no payer: say which wallet signs.
    // Both kinds of wallet this class takes can sign; Mesh's types only say so
    // for one of them.
    await built.sign({ signers: this.wallet as never });
    return built;
  };

  /**
   * 5. Claim what has vested. The gate runs as a withdraw-0, the claimant
   * signs, and the condition UTxO is a reference input.
   */
  claim = async (
    params: VestedParams,
    terms: VestingTerms,
    vestingUtxo: UTxO,
    conditionUtxo: UTxO,
    validFromMs: number,
  ): Promise<BuiltTx> => {
    const s = this.getScripts(params);
    const datum = vestingDatumFor(params, s, terms);
    assertClaimable(vestingUtxo, terms, validFromMs);
    return this.builder.build(
      [
        ...claimParts({
          vestingUtxo,
          datum,
          minUtxoLovelace: minAdaFor(datum),
          validFrom: validFromMs,
          authorizer: { scriptCbor: s.gateScript, redeemer: mConStr0([]) },
        }),
        referenceInput({ utxo: conditionUtxo, label: "condition" }),
        guard.pubKey({ keyHash: params.claimant }),
      ],
      { payer: this.wallet },
    );
  };

  /** 6. After `recoveryTime`, the locker recovers whatever is left. */
  recover = async (
    params: VestedParams,
    terms: VestingTerms,
    vestingUtxo: UTxO,
    validFromMs: number,
  ): Promise<BuiltTx> => {
    const s = this.getScripts(params);
    const datum = vestingDatumFor(params, s, terms);
    return this.builder.build(
      cancelParts({ vestingUtxo, datum, validFrom: validFromMs }),
      { payer: this.wallet },
    );
  };

  /** The UTxO that holds the condition NFT, or undefined if not on chain. */
  findConditionUtxo = async (params: VestedParams): Promise<UTxO | undefined> => {
    const s = this.getScripts(params);
    const utxos = await this.provider.fetchAddressUTxOs(s.conditionAddress, s.nftUnit);
    return utxos.find((u) => u.output.plutusData !== undefined);
  };

  /** The vesting UTxOs of this deal (see {@link matchVestingUtxos}). */
  findVestingUtxos = async (params: VestedParams, terms: VestingTerms): Promise<UTxO[]> => {
    const s = this.getScripts(params);
    const utxos = await this.provider.fetchAddressUTxOs(s.vestingAddress);
    return matchVestingUtxos(utxos, vestingDatumFor(params, s, terms));
  };
}
