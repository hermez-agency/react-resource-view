/**
 * API Platform announces its Mercure hub on every response:
 * `Link: <https://api.test/.well-known/mercure>; rel="mercure"`. The hub read
 * there wins over the `mercurePath` of the client config, so a hub served from
 * another host or path needs no configuration.
 *
 * Every response goes through `noteMercureHub`, so it only keeps the header:
 * reading it is left to the realtime channel, loaded with the views.
 */
let announced: string | undefined
const listeners = new Set<() => void>()

/**
 * Keeps the `Link` header of a response that names a Mercure hub, and tells the
 * open channels, which move only when the hub is not the one they use.
 */
export function noteMercureHub(response: Response): void {
  const link = response.headers.get("link")
  if (!link?.includes("mercure")) return
  announced = link
  listeners.forEach((listener) => listener())
}

/** The hub of a `Link` header: the target whose `rel` has `mercure`. */
export function parseMercureHub(
  link: string | null | undefined
): string | undefined {
  for (const [, target, params] of (link ?? "").matchAll(/<([^>]*)>([^<]*)/g))
    if (/;\s*rel\s*=\s*"?([^",;]*\s)?mercure(?=[\s",;])/i.test(params + ";"))
      return target
  return undefined
}

/**
 * The hub last announced, resolved against `baseUrl` — the API that answered,
 * `configureApi` passing its own on to the JSON-LD client.
 */
export function getDiscoveredMercureHub(baseUrl: string): string | undefined {
  const target = parseMercureHub(announced)
  if (!target) return undefined
  try {
    return new URL(target, new URL(baseUrl, globalThis.location?.href)).href
  } catch {
    return undefined
  }
}

/** Calls `listener` when a response announces a hub. Returns the unsubscribe. */
export function onMercureHubDiscovered(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Forgets the announced hub — for tests. */
export function resetMercureHub(): void {
  announced = undefined
  listeners.clear()
}
