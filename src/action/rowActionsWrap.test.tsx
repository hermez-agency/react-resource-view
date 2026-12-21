import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { render, screen } from "@testing-library/react"
import ResourceViewProvider from "@/provider/ResourceViewProvider"
import { layout } from "@/layout/layout"
import { createViewResource } from "@/utils/createViewResource"

/**
 * Three actions with long names are wider than a phone, and than a card on a
 * wide screen: in a list of items they covered the title, in a card they ran
 * past its edge. jsdom lays nothing out, so what is checked here is what lets
 * the browser wrap them.
 */

const STORAGE = "wrap_books"

const books = createViewResource(STORAGE, {
  storage: "local",
  form: { inputs: { title: { label: "Title" }, cover: { label: "Cover" } } },
  views: {
    list: {
      rowActions: ["read", "update", "delete"],
      layouts: [
        layout.items(),
        layout.cards({ columns: 3 }),
        layout.gallery({ imageField: "cover" }),
        layout.table(),
      ],
    },
    read: { buttonLabel: "Consulter la fiche" },
    update: { buttonLabel: "Modifier la fiche" },
    delete: { buttonLabel: "Supprimer définitivement" },
  },
})

beforeEach(() => {
  localStorage.setItem(
    STORAGE,
    JSON.stringify({
      "@id": STORAGE,
      "@type": "Collection",
      member: [{ "@id": "/books/1", "@type": "Book", id: "1", title: "Dune" }],
      totalItems: 1,
    })
  )
})

afterEach(() => localStorage.clear())

async function actionsOf(viewVariantId: string) {
  render(
    <ResourceViewProvider
      viewResourceContextParams={{
        resource: books,
        resourceAction: "list",
        viewVariantId,
      }}
    />
  )
  const button = await screen.findByText("Supprimer définitivement")

  return button.closest<HTMLElement>("[data-slot=button-group]")!
}

describe("the actions of a row, wider than what holds them", () => {
  it.each(["items", "cards", "gallery"])("go to the next line in %s", async (id) => {
    const actions = await actionsOf(id)

    expect(actions).toHaveClass("flex-wrap", "max-w-full")
    // One name longer than the whole line is written on two.
    expect(actions).toHaveClass("*:max-w-full", "*:whitespace-normal")
    expect(actions.children).toHaveLength(3)
  })

  it("go under the title of an item instead of over it", async () => {
    const actions = (await actionsOf("items")).parentElement!
    const line = actions.parentElement!

    expect(actions).not.toHaveClass("shrink-0")
    expect(line).toHaveClass("flex-wrap")
    // The width the title keeps before the actions leave its line.
    expect(line.firstElementChild).toHaveClass("basis-48", "min-w-0")
  })

  it("stay on one line in a table, whose column follows their width", async () => {
    expect(await actionsOf("table")).not.toHaveClass("flex-wrap")
  })
})
