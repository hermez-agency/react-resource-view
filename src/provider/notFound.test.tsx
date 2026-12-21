import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, render, screen } from "@testing-library/react"
import { AdminLayout } from "@/admin/AdminLayout"
import { RoutedViews, startMemoryRouter } from "@/internal/test/memoryRouter"
import type { ResourceConfigInterface } from "@/ResourceConfig"
import type { ScopeInterface } from "@/scope/scopeInterface"
import { createViewResource } from "@/utils/createViewResource"

/**
 * An address that leads nowhere — a resource renamed since the link was
 * shared, an action that does not exist, a link cut in the middle of a `%` —
 * used to throw while rendering: without an error boundary, React took the
 * whole application down, menu included.
 */

const books = createViewResource("nf_books", {
  name: "Books",
  storage: "local",
  form: { inputs: { title: { label: "Title" } } },
})

const scope: ScopeInterface = {
  name: "nf",
  decoratorComponent: AdminLayout,
  resources: [books],
  menu: "auto",
}

let stopRouter = () => {}
let error: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  error = vi.spyOn(console, "error").mockImplementation(() => {})
  vi.spyOn(console, "warn").mockImplementation(() => {})
})

afterEach(() => {
  stopRouter()
  vi.restoreAllMocks()
  localStorage.clear()
})

async function open(
  url: string,
  configuration: ResourceConfigInterface = {},
  scopeOptions: Partial<ScopeInterface> = {}
) {
  stopRouter = startMemoryRouter(url)
  // A name of its own per set of options: a loaded scope is kept.
  const name = scopeOptions.name ?? "nf"
  await act(async () => {
    render(
      <RoutedViews
        configuration={{
          scopes: { [name]: async () => ({ ...scope, ...scopeOptions }) },
          defaultScope: name,
          ...configuration,
        }}
      />
    )
  })
}

const logged = () => error.mock.calls.map((call: unknown[]) => String(call[0]))

describe("an address that leads nowhere", () => {
  it.each([
    [
      "an unknown resource",
      "/?view=nf/nope/list",
      'Resource "nope" is not registered',
    ],
    ["an unknown action", "/?view=nf/nf_books/nope", 'has no "nope" view'],
    [
      "the name of an object's own method",
      "/?view=nf/nf_books/constructor",
      "has no",
    ],
    ["a malformed %", "/?view=nf/%25E0%25A4/list", "is not registered"],
    ["a malformed % in the path", "/nf/%E0%A4/list", "is not registered"],
  ])("draws a not found page inside the layout for %s", async (_, url, message) => {
    await open(url)

    expect(screen.getByText("Page not found")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Books" })).toBeInTheDocument()
    // The developer still reads what was asked, and what exists.
    expect(logged().some((line: string) => line.includes(message))).toBe(true)
  })

  it("leads back to a view from the menu", async () => {
    await open("/?view=nf/nope/list")

    await act(async () => screen.getByRole("link", { name: "Books" }).click())

    expect(await screen.findByRole("heading", { name: "Books" })).toBeInTheDocument()
    expect(screen.queryByText("Page not found")).toBeNull()
  })

  it("draws the configuration's fallback", async () => {
    await open("/?view=nf/nope/list", { notFoundFallback: <p>Lost?</p> })

    expect(screen.getByText("Lost?")).toBeInTheDocument()
    expect(screen.queryByText("Page not found")).toBeNull()
  })

  it("draws the scope's fallback first", async () => {
    await open(
      "/?view=nf_own/nope/list",
      { notFoundFallback: <p>Lost?</p> },
      { name: "nf_own", notFoundFallback: <p>Not on this shelf</p> }
    )

    expect(screen.getByText("Not on this shelf")).toBeInTheDocument()
    expect(screen.queryByText("Lost?")).toBeNull()
  })

  it("keeps the view on screen when the view opened over it does not exist", async () => {
    localStorage.setItem(
      "nf_books",
      JSON.stringify({
        "@id": "nf_books",
        "@type": "Collection",
        member: [{ "@id": "/books/1", "@type": "Book", id: "1", title: "Dune" }],
        totalItems: 1,
      })
    )
    await open("/?view=nf/nf_books/read/1/reviews/nf_books/nope/2")

    expect(await screen.findByRole("heading", { name: "Dune" })).toBeInTheDocument()
    // Told, and left out: drawn, its frame would throw once loaded.
    expect(console.warn).toHaveBeenCalledWith(
      expect.stringContaining('Resource "nf_books" has no "nope" view')
    )
    expect(screen.queryByRole("dialog")).toBeNull()
  })
})
