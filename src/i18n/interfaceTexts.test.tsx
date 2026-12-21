import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { act, fireEvent, render, screen, within } from "@testing-library/react"
import { setTranslation } from "react-mini-i18n"
import { AdminLayout } from "@/admin/AdminLayout"
import { RoutedViews, startMemoryRouter } from "@/internal/test/memoryRouter"
import { NavigationProgressBar } from "@/navigation/NavigationProgressBar"
import { createViewResource } from "@/utils/createViewResource"

/**
 * The texts that stayed in English whatever the dictionary said: the names
 * only a screen reader says, and the titles derived from a resource's name.
 */

const recipes = createViewResource("i18n_recipes", {
  name: "Recipes",
  storage: "local",
  form: { inputs: { title: { label: "Title" } } },
  views: { update: { open: "dialog" }, delete: { title: "Throw away" } },
})

const FR = {
  Breadcrumb: "Fil d’Ariane",
  Loading: "Chargement",
  "Toggle sidebar": "Replier le menu",
  "Create — {{name}}": "Créer : {{name}}",
  "Edit — {{name}}": "Modifier : {{name}}",
  "Throw away": "Jeter",
  Recipes: "Recettes",
}

let stopRouter = () => {}

beforeEach(() => {
  setTranslation(FR)
  localStorage.setItem(
    "i18n_recipes",
    JSON.stringify({
      "@id": "i18n_recipes",
      "@type": "Collection",
      member: [{ "@id": "/recipes/1", "@type": "Recipe", id: "1", title: "Soup" }],
      totalItems: 1,
    })
  )
})

afterEach(() => {
  stopRouter()
  setTranslation({})
  localStorage.clear()
})

async function open(url: string) {
  stopRouter = startMemoryRouter(url)
  await act(async () => {
    render(
      <RoutedViews
        configuration={{
          scopes: {
            i18n: async () => ({
              name: "i18n",
              decoratorComponent: AdminLayout,
              resources: [recipes],
              menu: "auto",
            }),
          },
          defaultScope: "i18n",
        }}
      />
    )
  })
}

describe("the interface in the language of the dictionary", () => {
  it("names the sidebar button and the breadcrumb", async () => {
    await open("/i18n/i18n_recipes/list")

    expect(
      screen.getByRole("button", { name: "Replier le menu" })
    ).toBeInTheDocument()
    expect(
      screen.getByRole("navigation", { name: "Fil d’Ariane" })
    ).toBeInTheDocument()
  })

  it("names the navigation bar", () => {
    render(<NavigationProgressBar visible />)

    expect(
      screen.getByRole("progressbar", { name: "Chargement" })
    ).toBeInTheDocument()
  })

  it("translates a derived title in the header, the breadcrumb and the tab", async () => {
    await open("/i18n/i18n_recipes/create")

    expect(
      screen.getByRole("heading", { name: "Créer : Recettes" })
    ).toBeInTheDocument()
    const breadcrumb = screen.getByRole("navigation", { name: "Fil d’Ariane" })
    expect(within(breadcrumb).getByText("Créer : Recettes")).toBeInTheDocument()
    expect(document.title).toMatch(/^Créer : Recettes/)
  })

  it("translates a derived title in the frame a view opens in", async () => {
    await open("/i18n/i18n_recipes/list/i18n_recipes/update/1")

    expect(
      await screen.findByRole("dialog", { name: "Modifier : Recettes" })
    ).toBeInTheDocument()
  })

  it("translates a declared title as it is written", async () => {
    await open("/i18n/i18n_recipes/list/i18n_recipes/delete/1")

    expect(await screen.findByText("Jeter")).toBeInTheDocument()
  })

  it("keeps the translation a dictionary already has for the whole title", async () => {
    setTranslation({ ...FR, "Create — Recipes": "Nouvelle recette" })
    await open("/i18n/i18n_recipes/create")

    expect(
      screen.getByRole("heading", { name: "Nouvelle recette" })
    ).toBeInTheDocument()
  })

  it("translates the creations the command palette offers", async () => {
    await open("/i18n/i18n_recipes/list")
    await act(async () => {
      fireEvent.keyDown(document.body, { key: "k", ctrlKey: true })
    })

    expect(
      await screen.findByRole("option", { name: "Créer : Recettes" })
    ).toBeInTheDocument()
  })
})
