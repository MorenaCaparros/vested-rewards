// Calendar reminders, so a check-in or a deadline is not missed. A file the
// person adds to their own calendar: no server, no account, no email address.

const stamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

const escape = (text: string) => text.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/([,;])/g, "\\$1");

export function calendarFile(
  event: { id: string; title: string; details: string; at: number },
  now = Date.now(),
): string {
  // Warn a day before, or an hour before when the date is that close.
  const lead = event.at - now > 2 * 86_400_000 ? "-P1D" : "-PT1H";
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Vested Rewards//ES",
    "BEGIN:VEVENT",
    `UID:${event.id}@vested-rewards`,
    `DTSTAMP:${stamp(now)}`,
    `DTSTART:${stamp(event.at)}`,
    `DTEND:${stamp(event.at + 30 * 60_000)}`,
    `SUMMARY:${escape(event.title)}`,
    `DESCRIPTION:${escape(event.details)}`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${escape(event.title)}`,
    `TRIGGER:${lead}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}

/** Hand a text to the person as a file. */
export function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = Object.assign(document.createElement("a"), { href: url, download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
