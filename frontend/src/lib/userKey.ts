// A Demeter key pasted on the page, kept only in this browser, so the published
// site can be used on preprod without rebuilding it. It goes nowhere except into
// the provider's own address, and only a plain host name is accepted so that it
// cannot point the app at another server.

const KEY = "vested-rewards.provider-key";

/** A DNS label: letters, digits and hyphens only. */
export const isValidKey = (value: string): boolean => /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/i.test(value.trim());

export function savedKey(storage: Storage = localStorage): string {
  try {
    const value = storage.getItem(KEY) ?? "";
    return isValidKey(value) ? value.trim() : "";
  } catch {
    return "";
  }
}

export function saveKey(value: string, storage: Storage = localStorage): void {
  if (!isValidKey(value)) throw new Error("invalid key");
  storage.setItem(KEY, value.trim());
}

export function forgetKey(storage: Storage = localStorage): void {
  try {
    storage.removeItem(KEY);
  } catch {
    // Nothing to remove.
  }
}
