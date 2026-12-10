import { describe, expect, it } from "vitest";

import type { Deal } from "./deal";
import { claimGuide } from "./guide";
import { calendarFile } from "./reminders";

describe("calendar reminders", () => {
  const event = { id: "a", title: "Check-in; urgente, ya", details: "línea 1\nlínea 2", at: Date.UTC(2027, 0, 10, 12) };

  it("write a valid event with an alarm a day before", () => {
    const file = calendarFile(event, Date.UTC(2026, 11, 1));
    expect(file).toContain("DTSTART:20270110T120000Z");
    expect(file).toContain("TRIGGER:-P1D");
    expect(file).toContain("SUMMARY:Check-in\\; urgente\\, ya");
    expect(file).toContain("DESCRIPTION:línea 1\\nlínea 2");
  });

  it("warn an hour before when the date is close", () => {
    expect(calendarFile(event, event.at - 3_600_000 * 3)).toContain("TRIGGER:-PT1H");
  });

  it("cannot be made to add lines through a title", () => {
    const file = calendarFile({ ...event, title: "x\nEND:VCALENDAR" }, 0);
    expect(file.match(/^END:VCALENDAR/gm)).toHaveLength(1);
  });
});

describe("the heir's sheet", () => {
  const deal: Deal = {
    title: "Para mi hija",
    template: "inheritance",
    params: {
      seed: { txHash: "ab".repeat(32), outputIndex: 0 },
      nftName: "checkin",
      authority: "11".repeat(28),
      claimant: "22".repeat(28),
      locker: "11".repeat(28),
      rule: { kind: "inactivity", graceMs: 86_400_000 },
    },
    terms: { lovelace: 25_000_000n, startTime: 0, endTime: 1000, recoveryTime: 2000 },
  };

  it("says what, when, how and the link", () => {
    const text = claimGuide(deal, "https://app/#d=abc");
    expect(text).toContain("25 ADA");
    expect(text).toContain("1 día sin que");
    expect(text).toContain("https://app/#d=abc");
    expect(text).toContain("frase de recuperación");
  });
});
