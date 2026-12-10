// Several cards ask for the same things (every deal shares the vesting address),
// so answers are shared for a short while to stay under the provider's limit.

export function cached<A extends unknown[], T>(
  read: (...args: A) => Promise<T[]>,
  ttlMs: number,
  now: () => number = Date.now,
) {
  const entries = new Map<string, { at: number; value: Promise<T[]> }>();
  const get = (...args: A): Promise<T[]> => {
    const key = JSON.stringify(args);
    const hit = entries.get(key);
    if (hit && now() - hit.at < ttlMs) return hit.value;
    const value = read(...args);
    entries.set(key, { at: now(), value });
    // An empty list can mean "the request failed" (see reliable.ts): never keep it.
    const drop = () => {
      if (entries.get(key)?.value === value) entries.delete(key);
    };
    value.then((found) => found.length === 0 && drop(), drop);
    return value;
  };
  get.clear = () => entries.clear();
  return get;
}
