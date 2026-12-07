/**
 * API Platform announces its Mercure hub on every response:
 * `Link: <https://api.test/.well-known/mercure>; rel="mercure"`. The hub read
 * there wins over the `mercurePath` of the client config, so a hub served from
 * another host or path needs no configuration.
 */
let discovered: string | undefined
const listeners = new Set<(hub: string) => void>()

/** The hub of a `Link` header: the target whose `rel` has `mercure`. */
export function parseMercureHub(
  link: string | null | undefined
): string | undefined {
  if (!link) return undefined
  for (const part of link.split(/,(?=\s*<)/)) {
    const match = /^\s*<([^>]*)>(.*)$/.exec(part)
    if (!match) continue
    const rel = /;\s*rel\s*=\s*(?:"([^"]*)"|([^\s;,]+))/i.exec(match[2])
    const rels = (rel?.[1] ?? rel?.[2] ?? "").toLowerCase().split(/\s+/)
    if (rels.includes("mercure")) return match[1]
  }
  return undefined
}

/**
 * Remembers the hub a response announces, relative to the URL it answers, and
 * tells the channels already open when it is not the one they use.
 */
export function noteMercureHub(headers: Headers, requestUrl: string): void {
  const target = parseMercureHub(headers.get("link"))
  if (!target) return
  let hub: string
  try {
    const page = globalThis.location?.href ?? "http://localhost"
    hub = new URL(target, new URL(requestUrl, page)).toString()
  } catch {
    return
  }
  if (hub === discovered) return
  discovered = hub
  listeners.forEach((listener) => listener(hub))
}

export function getDiscoveredMercureHub(): string | undefined {
  return discovered
}

/** Calls `listener` when a response announces another hub. Returns the unsubscribe. */
export function onMercureHubDiscovered(listener: (hub: string) => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Forgets the discovered hub — for tests. */
export function resetMercureHub(): void {
  discovered = undefined
  listeners.clear()
}
