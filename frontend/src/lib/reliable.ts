// Mesh's `fetchAddressUTxOs` answers with an empty list when the request fails,
// for instance when the provider rate-limits (HTTP 429). "Nothing there" and "no
// answer" must not look the same, so an empty list is only believed once the
// provider has shown that it is answering.

import { t } from "./i18n";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** HTTP status of an error thrown by a Mesh provider, if it carries one. */
export function statusOf(error: unknown): number | undefined {
  const text = error instanceof Error ? error.message : String(error);
  const match = /"status"\s*:\s*(\d{3})/.exec(text);
  return match ? Number(match[1]) : undefined;
}

export const noAnswer = (): string =>
  t(
    "El proveedor de datos no está respondiendo (puede ser por demasiados pedidos). Tus fondos no cambian: probá de nuevo en un minuto.",
    "The data provider is not answering (possibly too many requests). Your funds are not affected: try again in a minute.",
  );

/**
 * @param read  the query that may silently come back empty
 * @param probe a request to the same address that throws when it fails
 */
export async function readOrFail<T>(
  read: () => Promise<T[]>,
  probe: () => Promise<unknown>,
  delays: number[] = [3000, 8000],
): Promise<T[]> {
  for (let attempt = 0; ; attempt++) {
    const found = await read();
    if (found.length > 0) return found;
    try {
      await probe();
      return await read();
    } catch (error) {
      // 404 is how a Blockfrost-style API says "this address holds nothing".
      if (statusOf(error) === 404) return [];
      const delay = delays[attempt];
      if (delay === undefined) throw new Error(noAnswer());
      await wait(delay);
    }
  }
}

let queue: Promise<unknown> = Promise.resolve();

/**
 * Run provider reads one at a time with a pause between them, so a page with
 * several deals does not send them all in one burst.
 */
export function inTurn<T>(task: () => Promise<T>, pauseMs = 1500): Promise<T> {
  const result = queue.then(task);
  queue = result.catch(() => undefined).then(() => wait(pauseMs));
  return result;
}
