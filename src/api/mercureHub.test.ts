import { beforeEach, describe, expect, it, vi } from "vitest"
import {
  getDiscoveredMercureHub,
  noteMercureHub,
  onMercureHubDiscovered,
  parseMercureHub,
  resetMercureHub,
} from "@/api/mercureHub"

const linked = (link: string) => new Response(null, { headers: { link } })

describe("parseMercureHub", () => {
  it("reads the hub among the other links of API Platform", () => {
    expect(
      parseMercureHub(
        '<https://api.test/docs.jsonld>; rel="http://www.w3.org/ns/hydra/core#apiDocumentation", </.well-known/mercure>; rel="mercure"'
      )
    ).toBe("/.well-known/mercure")
  })

  it("accepts an unquoted rel and a rel with several values", () => {
    expect(parseMercureHub("<https://h.test/hub>; rel=mercure")).toBe(
      "https://h.test/hub"
    )
    expect(parseMercureHub('<https://h.test/hub>; rel="self mercure"')).toBe(
      "https://h.test/hub"
    )
  })

  it("returns nothing without a mercure link", () => {
    expect(parseMercureHub(null)).toBeUndefined()
    expect(parseMercureHub('<https://api.test/docs>; rel="next"')).toBeUndefined()
    expect(
      parseMercureHub('<https://api.test/mercure-docs>; rel="describedby"')
    ).toBeUndefined()
  })
})

describe("noteMercureHub", () => {
  beforeEach(resetMercureHub)

  it("resolves the hub against the API and tells the listeners", () => {
    const listener = vi.fn()
    onMercureHubDiscovered(listener)

    noteMercureHub(linked('</.well-known/mercure>; rel="mercure"'))

    expect(getDiscoveredMercureHub("https://api.test")).toBe(
      "https://api.test/.well-known/mercure"
    )
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it("keeps the hub when a response announces none", () => {
    const listener = vi.fn()
    noteMercureHub(linked('<https://hub.test/hub>; rel="mercure"'))
    onMercureHubDiscovered(listener)

    noteMercureHub(linked('<https://api.test/docs.jsonld>; rel="describedby"'))
    noteMercureHub(new Response(null))

    expect(getDiscoveredMercureHub("https://api.test")).toBe("https://hub.test/hub")
    expect(listener).not.toHaveBeenCalled()
  })
})
