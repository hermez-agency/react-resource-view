import { describe, expect, it } from "vitest"
import { readdirSync, readFileSync } from "node:fs"
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { ActionList } from "react-data-form"
import { configurePorts, parseLink, ResourceViewProvider } from "react-resource-view"
import { DocLayout } from "./DocLayout"
import { overviewResource, resources } from "./pages"
import { workflowFrench } from "./pages/workflowFrench"
import { messages } from "@/i18n/messages"

/**
 * The site is built with the library it documents, so it is worth checking it
 * actually renders: a page that merely builds proves nothing.
 */
/** The scope-free configuration the site itself uses. */
const WAIT = { timeout: 5000 }

const renderAt = (url: string) => {
  configurePorts({ routing: { mode: "query", param: "view", basePath: "/" } })
  const params = parseLink(url)

  return render(
    <ResourceViewProvider
      viewResourceContextParams={{
        resourceId: overviewResource["@id"] as string,
        resourceAction: ActionList.read,
        ...params,
        scope: "docs",
      }}
      configuration={{ resources, decoratorComponent: DocLayout }}
    />
  )
}

describe("the documentation site", () => {
  it("renders the overview by default", async () => {
    renderAt("/")
    expect(
      await screen.findByRole("heading", { name: "react-resource-view" }, WAIT)
    ).toBeInTheDocument()
  })

  it("renders the routing page from its URL", async () => {
    renderAt("/?view=docs/routing/read")
    expect(
      await screen.findByRole("heading", { name: "Routing" }, WAIT)
    ).toBeInTheDocument()
  })

  it("renders the navigation page and its slow navigation", async () => {
    renderAt("/?view=docs/navigation/read")
    expect(
      await screen.findByRole("heading", { name: "Navigation" }, WAIT)
    ).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: /^Slow/ }))
    expect(await screen.findByRole("progressbar", {}, WAIT)).toBeInTheDocument()
    expect(
      await screen.findByRole("heading", { name: "Projects" }, WAIT)
    ).toBeInTheDocument()
  })

  it("renders the layouts page from its URL", async () => {
    renderAt("/?view=docs/layouts/read")
    expect(
      await screen.findByRole("heading", { name: "Layouts" }, WAIT)
    ).toBeInTheDocument()
  })

  it("opens a ticket of the tiles demo in a panel from its menu", async () => {
    renderAt("/?view=docs/layouts/read")
    fireEvent.click(
      await screen.findByRole(
        "button",
        { name: "Open Invoice sent twice in a panel…" },
        WAIT
      )
    )
    fireEvent.click(await screen.findByRole("button", { name: /^Panel 2/ }, WAIT))
    expect(
      await screen.findByRole(
        "region",
        { name: "Panel 2: Invoice sent twice" },
        WAIT
      )
    ).toBeInTheDocument()
  })

  it("runs a tree, a map and a chart on their own page", async () => {
    renderAt("/?view=docs/tree-map-chart/read")
    expect(
      await screen.findByRole("heading", { name: "Tree, map and chart" }, WAIT)
    ).toBeInTheDocument()
    expect(await screen.findByText("Design system", {}, WAIT)).toBeInTheDocument()
    expect(
      await screen.findByRole("button", { name: "Rivoli" }, WAIT)
    ).toBeInTheDocument()
    expect(await screen.findAllByText("Total revenue", {}, WAIT)).not.toHaveLength(0)
  }, 15000)

  it("runs a workflow on its own page", async () => {
    renderAt("/?view=docs/workflow/read")
    expect(
      await screen.findByRole("heading", { name: "Workflow" }, WAIT)
    ).toBeInTheDocument()
    // An execution to read, then the same workflow to edit.
    await waitFor(
      () =>
        expect(
          screen.getAllByRole("button", { name: /Draft an answer/ })
        ).toHaveLength(2),
      WAIT
    )
    expect(screen.getByText("Running")).toBeInTheDocument()
    const [read, edited] = screen.getAllByRole("button", { name: /Draft an answer/ })
    expect(read.querySelector("svg.lucide-pen-line")).not.toBeNull()
    expect(screen.getByText("12 s")).toBeInTheDocument()

    fireEvent.click(read)
    expect(
      screen.getByRole("dialog", { name: "Draft an answer" })
    ).toBeInTheDocument()
    fireEvent.click(edited)
    const drawer = screen.getByRole("complementary", { name: "Draft an answer" })
    expect(within(drawer).getByRole("button", { name: "Editor" })).toHaveAttribute(
      "aria-pressed",
      "true"
    )
    fireEvent.click(within(drawer).getByRole("button", { name: "Next" }))
    expect(
      screen.getByRole("complementary", { name: "Does it answer the question?" })
    ).toBeInTheDocument()
  }, 15000)

  it("gives every word of the workflow view in French", () => {
    const folder = "src/views/workflow"
    const words = readdirSync(folder)
      .filter((file) => /\.tsx$/.test(file) && !/\.test\.tsx$/.test(file))
      .flatMap((file) => {
        const source = readFileSync(`${folder}/${file}`, "utf8")

        return [
          ...source.matchAll(/translate\(\s*"([^"]+)"/g),
          ...source.matchAll(/translate\(\w+ === "\w+" \? "([^"]+)"/g),
          ...source.matchAll(/<Trans>([^<]+)<\/Trans>/g),
        ].map(([, word]) => word)
      })
    expect(words.length).toBeGreaterThan(30)
    expect(words.filter((word) => !workflowFrench[word])).toEqual([])
    expect(Object.keys(workflowFrench).filter((word) => !messages[word])).toEqual([])
  })

  it("renders the actions page from its URL", async () => {
    renderAt("/?view=docs/actions/read")
    expect(
      await screen.findByRole("heading", { name: "Actions" }, WAIT)
    ).toBeInTheDocument()
    expect(
      screen.getByRole("heading", { name: "Optimistic writes" })
    ).toBeInTheDocument()
    expect(
      screen.getByRole("heading", { name: "Acting on a selection" })
    ).toBeInTheDocument()
  })

  it("opens a record of the actions page in an accordion under its row", async () => {
    renderAt("/?view=docs/actions/read/demo_accordion/read/2")

    await screen.findByRole("region", { name: "Accordion" }, WAIT)
    // The row just above it is the record's.
    const title = "Reading an IRI without thinking about it"
    await waitFor(() => {
      const frame = screen.getByRole("region", { name: "Accordion" })
      const row = frame.closest("tr")!.previousElementSibling as HTMLElement
      expect(row.textContent).toContain(title)
    }, WAIT)
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("renders the saved views page with its port", async () => {
    renderAt("/?view=docs/saved-views/read")
    expect(
      await screen.findByRole("heading", { name: "Saved views" }, WAIT)
    ).toBeInTheDocument()
    expect(
      screen.getByRole("heading", {
        name: "Where they are kept: the savedViews port",
      })
    ).toBeInTheDocument()
  })

  it("renders the realtime page with its Mercure and Supabase examples", async () => {
    renderAt("/?view=docs/realtime/read")
    expect(
      await screen.findByRole("heading", { name: "Realtime" }, WAIT)
    ).toBeInTheDocument()
    expect(
      screen.getByRole("heading", { name: "Mercure, the default" })
    ).toBeInTheDocument()
    expect(
      screen.getByRole("heading", { name: "Supabase Realtime" })
    ).toBeInTheDocument()
    // The two-tabs example is live: its seed is on screen.
    expect(
      await screen.findByText("Open this page in a second tab", {}, WAIT)
    ).toBeInTheDocument()
  })

  it("renders the settings page, whose singleton asks to create its record", async () => {
    renderAt("/?view=docs/settings/read")
    expect(
      await screen.findByRole("heading", { name: "Settings" }, WAIT)
    ).toBeInTheDocument()
    // No record is stored: the creation form is drawn, pre-filled.
    expect(await screen.findByDisplayValue("weekly", {}, WAIT)).toBeInTheDocument()
  })

  it("renders the admin layout page", async () => {
    renderAt("/?view=docs/admin-layout/read")
    expect(
      await screen.findByRole("heading", { name: "Admin layout" }, WAIT)
    ).toBeInTheDocument()
  })

  it("runs AdminLayout for real on its own live demo page", async () => {
    renderAt("/?view=docs/admin-layout-demo-page/read")
    expect(
      await screen.findByRole("heading", { name: "Admin layout, running" }, WAIT)
    ).toBeInTheDocument()
    expect(
      await screen.findByRole("link", { name: "Articles" }, WAIT)
    ).toBeInTheDocument()
    expect(
      await screen.findByRole("link", { name: "Users" }, WAIT)
    ).toBeInTheDocument()
  })

  it("renders the demo page", async () => {
    renderAt("/?view=docs/demo/read")
    expect(
      await screen.findByRole("heading", { name: "Live demo" }, WAIT)
    ).toBeInTheDocument()
  })

  it("runs a real resource inside the demo page", async () => {
    renderAt("/?view=docs/demo/read")
    // The demo embeds a resource through ViewResourceContextProvider, which
    // loads its rows from storage — the point being that it actually runs.
    expect(
      await screen.findByText("Describing a form as data", {}, WAIT)
    ).toBeInTheDocument()
  })

  it("builds a menu whose links carry the routing parameter", async () => {
    renderAt("/")
    const links = await screen.findAllByRole("link", { name: /Routing/ }, WAIT)
    expect(links[0]).toHaveAttribute("href", expect.stringContaining("view="))
  })

  it("signs every page as a Hermez product", async () => {
    renderAt("/")
    const signature = await screen.findByRole(
      "link",
      { name: "A Hermez product" },
      WAIT
    )
    expect(signature).toHaveAttribute("href", "https://hermez.dev")
  })
})
