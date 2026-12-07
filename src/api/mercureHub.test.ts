import { beforeEach, describe, expect, it, vi } from "vitest"
import {
  getDiscoveredMercureHub,
  noteMercureHub,
  onMercureHubDiscovered,
  parseMercureHub,
  resetMercureHub,
} from "@/api/mercureHub"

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
  })
})

describe("noteMercureHub", () => {
  beforeEach(resetMercureHub)

  it("resolves the hub against the request and tells the listeners once", () => {
    const listener = vi.fn()
    onMercureHubDiscovered(listener)
    const headers = new Headers({ link: '</.well-known/mercure>; rel="mercure"' })

    noteMercureHub(headers, "https://api.test/api/tasks")
    noteMercureHub(headers, "https://api.test/api/tasks")

    expect(getDiscoveredMercureHub()).toBe("https://api.test/.well-known/mercure")
    expect(listener).toHaveBeenCalledTimes(1)
  })
})
