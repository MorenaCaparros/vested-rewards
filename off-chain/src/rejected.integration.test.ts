import { describe, expect, it } from "vitest";

import { hasBundledBlueprint } from "./contract.js";
import { indexerUrl, testkit, wait } from "./devnet.testkit.js";

// Cheating attempts against a live devnet, with honest transactions in between to
// show the contract is not just refusing everything. Run `just demo-rejected` to
// see the table this prints.

type Row = { step: string; who: string; result: string; detail: string };

const firstLine = (error: unknown): string => {
  const text = error instanceof Error ? error.message : String(error);
  return text.replace(/\s+/g, " ").trim().slice(0, 110);
};

(indexerUrl !== "" && hasBundledBlueprint() ? describe : describe.skip)(
  "Cheating attempts on a Yaci devnet",
  () => {
    const { actor, send, campaign, terms: makeTerms } = testkit();

    it("refuses every cheat and accepts the honest steps in between", async () => {
      const rows: Row[] = [];
      const honest = async (step: string, who: string, action: () => Promise<string>) => {
        const hash = await action();
        rows.push({ step, who, result: "ACCEPTED", detail: `tx ${hash.slice(0, 12)}…` });
      };
      const cheat = async (step: string, who: string, action: () => Promise<unknown>) => {
        let failure: unknown;
        try {
          await action();
        } catch (error) {
          failure = error;
        }
        expect(failure, `${step} should have been refused`).toBeDefined();
        rows.push({ step, who, result: "REFUSED", detail: firstLine(failure) });
      };

      const { owner, verifier, participant, params } = await campaign(1);
      const stranger = await actor();
      await send(await owner.rewards.registerGate(params));
      // Already vested in full, so only the gate and the condition decide.
      const terms = makeTerms(-5_000, 600_000, 30_000_000n);
      await send(await owner.rewards.lock(params, terms));

      const condition = () => participant.rewards.findConditionUtxo(params).then((c) => c!);
      const funds = () => participant.rewards.findVestingUtxos(params, terms).then((f) => f[0]!);
      const claimWith = async (who: typeof participant) =>
        send(await who.rewards.claim(params, terms, await funds(), await condition(), Date.now() - 3_000));
      const attest = async (who: typeof verifier, count: number) =>
        send(
          await who.rewards.updateCondition(
            params, await condition(), { kind: "attested", count }, { untilMs: Date.now() + 300_000 },
          ),
        );

      await cheat("Claim before any milestone is attested", "participant", () => claimWith(participant));
      await cheat("Attest a milestone", "a stranger, not the verifier", () => attest(stranger, 1));
      await honest("Attest milestone 1", "the verifier", () => attest(verifier, 1));
      await wait(2_000);
      await cheat("Take the attestation back (lower the count)", "the verifier", () => attest(verifier, 0));
      await cheat("Claim the participant's funds", "a stranger", () => claimWith(stranger));
      await cheat("Recover before the recovery time", "the funder", async () =>
        owner.rewards.recover(params, terms, await funds(), Date.now() - 3_000));
      await honest("Claim what is released", "the participant", () => claimWith(participant));

      const width = (key: keyof Row) => Math.max(key.length, ...rows.map((r) => r[key].length));
      const cell = (row: Row, key: keyof Row) => row[key].padEnd(width(key));
      const line = (row: Row) => `| ${(["step", "who", "result", "detail"] as const).map((k) => cell(row, k)).join(" | ")} |`;
      const head: Row = { step: "Attempt", who: "Who", result: "Result", detail: "What the chain or library said" };
      const rule = `|${(["step", "who", "result", "detail"] as const).map((k) => "-".repeat(width(k) + 2)).join("|")}|`;
      console.log(["", line(head), rule, ...rows.map(line), ""].join("\n"));

      expect(rows.filter((r) => r.result === "REFUSED")).toHaveLength(5);
      expect(rows.filter((r) => r.result === "ACCEPTED")).toHaveLength(2);
    }, 600_000);
  },
);
