import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { configureClient } from "jsonld-api-client"
import { createViewResource } from "@/utils/createViewResource"
import { resetApiConfig } from "@/api/apiConfig"
import { resetMercureHub } from "@/api/mercureHub"
import { subscribeMercure } from "@/api/realtime"

/** The JSON-LD client takes hold of `fetch` when it is loaded: stand-in first. */
vi.hoisted(() => {
  globalThis.fetch = (async () =>
    new Response(JSON.stringify({ member: [], totalItems: 0 }), {
      status: 200,
      headers: {
        "content-type": "application/ld+json",
        link: '<https://api.test/docs.jsonld>; rel="http://www.w3.org/ns/hydra/core#apiDocumentation", <https://hub.test/.well-known/mercure>; rel="mercure"',
      },
    })) as typeof fetch
})

class FakeEventSource {
  static instances: FakeEventSource[] = []
  onopen = null
  onmessage = null
  onerror = null
  readyState = 0
  constructor(public url: URL) {
    FakeEventSource.instances.push(this)
  }
  close() {
    this.readyState = 2
  }
}

describe("the Mercure hub announced by API Platform", () => {
  const original = globalThis.EventSource

  beforeEach(() => {
    resetMercureHub()
    FakeEventSource.instances = []
    globalThis.EventSource = FakeEventSource as never
    configureClient({ baseUrl: "https://api.test", mercurePath: "/configured/hub" })
  })

  afterEach(() => {
    globalThis.EventSource = original
    resetApiConfig()
  })

  it("is read off a JSON-LD response and opened by the channel already listening", async () => {
    subscribeMercure("https://api.test/api/books/{id}", vi.fn())
    expect(FakeEventSource.instances.at(-1)!.url.origin).toBe("https://api.test")

    await createViewResource("books", { path: "/api/books" }).getCollection()

    const source = FakeEventSource.instances.at(-1)!
    expect(source.url.origin + source.url.pathname).toBe(
      "https://hub.test/.well-known/mercure"
    )
    expect(source.url.searchParams.get("topic")).toBe(
      "https://api.test/api/books/{id}"
    )
  })
})
