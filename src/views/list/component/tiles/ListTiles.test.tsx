import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import { createViewResource } from "@/utils/createViewResource"
import ResourceViewProvider from "@/provider/ResourceViewProvider"
import {
  layout,
  type TileComponentProps,
  type TilesLayoutOptions,
} from "@/layout/layout"
import { tilesDragType } from "@/views/list/component/tiles/ListTiles"
import { tilesStorageKey } from "@/views/list/component/tiles/useTilesState"

/**
 * The workspace of `layout.tiles()` on a real resource: rows dragged onto
 * panels, panels split, closed and moved, the same without a mouse, and the
 * workspace found again after a reload.
 */

// jsdom has no DragEvent: Testing Library falls back on a plain Event, which
// drops the pointer's coordinates that tell an edge from the centre.
if (!("DragEvent" in window)) {
  Object.assign(window, { DragEvent: class extends MouseEvent {} })
}

function seed(id: string) {
  localStorage.setItem(
    id,
    JSON.stringify({
      "@id": id,
      "@type": "Collection",
      member: [
        ["1", "Roast"],
        ["2", "Pack"],
        ["3", "Label"],
      ].map(([key, title]) => ({
        "@id": `/${id}/${key}`,
        "@type": id,
        id: key,
        title,
      })),
      totalItems: 3,
    })
  )
}

/** A panel's own component: what it was given, in plain text. */
function Probe({ id, row, tileId, close }: TileComponentProps) {
  return (
    <div data-testid={`probe-${tileId}`}>
      <p>
        showing {row?.data?.title} ({id})
      </p>
      <button type="button" onClick={close}>
        done
      </button>
    </div>
  )
}

function renderTiles(name: string, tiles: Partial<TilesLayoutOptions> = {}) {
  const id = `${name}_tasks`
  seed(id)
  const resource = createViewResource(id, {
    name: "Tasks",
    storage: "local",
    form: { inputs: { title: { label: "Title" } } },
    views: {
      list: {
        layouts: [layout.tiles({ action: Probe, ...tiles })],
      },
    },
  })

  const view = render(
    <ResourceViewProvider
      viewResourceContextParams={{ scope: name, resourceId: id }}
      configuration={{ resources: [resource], defaultScope: name }}
    />
  )
  return { id, ...view }
}

/** What a browser hands the handlers of a drag: its types, and its data. */
function dataTransfer() {
  const store: Record<string, string> = {}
  return {
    store,
    get types() {
      return Object.keys(store)
    },
    setData: (format: string, value: string) => (store[format] = value),
    getData: (format: string) => store[format] ?? "",
    setDragImage: () => {},
    dropEffect: "none",
    effectAllowed: "all",
  }
}

const row = async (title: string) =>
  (
    await screen.findByText(title, { selector: "[data-tiles-row] *" })
  ).closest<HTMLElement>("[data-tiles-row]")!

const panels = () => screen.getAllByRole("region", { name: /^Panel \d/ })

/** A panel 400 × 200 at the origin, so a drop lands on the zone its coordinates say. */
function sized(panel: HTMLElement) {
  vi.spyOn(panel, "getBoundingClientRect").mockReturnValue({
    left: 0,
    top: 0,
    width: 400,
    height: 200,
    right: 400,
    bottom: 200,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  })
  return panel
}

function drag(
  from: HTMLElement,
  to: HTMLElement,
  at = { clientX: 200, clientY: 100 }
) {
  const transfer = dataTransfer()
  fireEvent.dragStart(from, { dataTransfer: transfer })
  fireEvent.dragOver(sized(to), { dataTransfer: transfer, ...at })
  fireEvent.drop(to, { dataTransfer: transfer, ...at })
  fireEvent.dragEnd(from, { dataTransfer: transfer })
  return transfer
}

afterEach(() => {
  cleanup()
  localStorage.clear()
  window.history.replaceState(null, "", "/")
})

describe("layout.tiles()", () => {
  it("starts from its grid: two empty panels side by side", async () => {
    renderTiles("start")
    await row("Roast")
    expect(panels()).toHaveLength(2)
    expect(screen.getAllByText("Drop an item here")).toHaveLength(2)
    expect(screen.getByRole("button", { name: "Grid 1x2" })).toHaveAttribute(
      "aria-pressed",
      "true"
    )
  })

  it("opens a row dragged onto a panel in it, and says so", async () => {
    renderTiles("drop")
    drag(await row("Pack"), panels()[1])

    expect(within(panels()[1]).getByText(/showing Pack/)).toBeInTheDocument()
    expect(panels()[1]).toHaveAccessibleName("Panel 2: Pack")
    expect(screen.getByRole("status")).toHaveTextContent("Pack opened in panel 2")
  })

  it("splits a panel when the row is dropped on its edge", async () => {
    renderTiles("split")
    drag(await row("Roast"), panels()[0])
    drag(await row("Label"), panels()[0], { clientX: 200, clientY: 190 })

    expect(panels()).toHaveLength(3)
    // Below the first panel: reading order is first, its new neighbour, then the second.
    expect(panels().map((panel) => panel.getAttribute("aria-label"))).toEqual([
      "Panel 1: Roast",
      "Panel 2: Label",
      "Panel 3",
    ])
    expect(screen.getByRole("status")).toHaveTextContent(
      "Panel split: Label opened in panel 2"
    )
  })

  it("shows where a dragged row would land before it is dropped", async () => {
    renderTiles("preview")
    const transfer = dataTransfer()
    fireEvent.dragStart(await row("Roast"), { dataTransfer: transfer })
    const panel = sized(panels()[0])

    fireEvent.dragOver(panel, { dataTransfer: transfer, clientX: 395, clientY: 100 })
    expect(panel.querySelector("[data-drop-zone]")).toHaveAttribute(
      "data-drop-zone",
      "right"
    )
    fireEvent.dragOver(panel, { dataTransfer: transfer, clientX: 200, clientY: 100 })
    expect(panel.querySelector("[data-drop-zone]")).toHaveAttribute(
      "data-drop-zone",
      "center"
    )
  })

  it("refuses a record of another resource", async () => {
    renderTiles("foreign")
    await row("Roast")
    const transfer = dataTransfer()
    transfer.setData(tilesDragType("/other"), "1")
    const accepted = fireEvent.dragOver(sized(panels()[0]), {
      dataTransfer: transfer,
    })
    // A handler that accepts a drop cancels the event.
    expect(accepted).toBe(true)
  })

  it("does not split beyond maxTiles: the record replaces the panel's", async () => {
    renderTiles("max", { maxTiles: 2 })
    drag(await row("Roast"), panels()[0])
    drag(await row("Pack"), panels()[0], { clientX: 395, clientY: 100 })

    expect(panels()).toHaveLength(2)
    expect(panels()[0]).toHaveAccessibleName("Panel 1: Pack")
    expect(screen.getByRole("button", { name: /Add a panel/ })).toBeDisabled()
  })

  it("opens a row in a panel from the keyboard, through its menu", async () => {
    renderTiles("keyboard")
    await row("Label")
    fireEvent.click(screen.getByRole("button", { name: "Open Label in a panel…" }))
    fireEvent.click(await screen.findByRole("button", { name: /Panel 2/ }))

    expect(panels()[1]).toHaveAccessibleName("Panel 2: Label")

    fireEvent.click(screen.getByRole("button", { name: "Open Pack in a panel…" }))
    fireEvent.click(await screen.findByRole("button", { name: /A new panel/ }))
    expect(panels()).toHaveLength(3)
    expect(panels()[2]).toHaveAccessibleName("Panel 3: Pack")
  })

  it("opens a clicked row in the first empty panel", async () => {
    renderTiles("click")
    await row("Pack")
    fireEvent.click(screen.getByRole("button", { name: "Open Roast" }))
    fireEvent.click(screen.getByRole("button", { name: "Open Pack" }))

    expect(panels().map((panel) => panel.getAttribute("aria-label"))).toEqual([
      "Panel 1: Roast",
      "Panel 2: Pack",
    ])
  })

  it("closes a panel by its button, or from what it shows", async () => {
    renderTiles("close", { grid: "1x3" })
    drag(await row("Roast"), panels()[0])
    drag(await row("Pack"), panels()[1])

    fireEvent.click(screen.getByRole("button", { name: "Close panel 1" }))
    expect(panels()).toHaveLength(2)
    expect(panels()[0]).toHaveAccessibleName("Panel 1: Pack")
    expect(screen.getByRole("status")).toHaveTextContent("Panel 1 closed")

    fireEvent.click(within(panels()[0]).getByRole("button", { name: "done" }))
    expect(panels()).toHaveLength(1)
  })

  it("moves a panel by its header: swaps on the centre, splits on an edge", async () => {
    renderTiles("move", { grid: "1x3" })
    drag(await row("Roast"), panels()[0])
    drag(await row("Pack"), panels()[1])
    drag(await row("Label"), panels()[2])

    const header = (index: number) => panels()[index].querySelector("header")!
    drag(header(0), panels()[2])
    expect(panels().map((panel) => panel.getAttribute("aria-label"))).toEqual([
      "Panel 1: Label",
      "Panel 2: Pack",
      "Panel 3: Roast",
    ])

    drag(header(0), panels()[2], { clientX: 200, clientY: 5 })
    expect(panels().map((panel) => panel.getAttribute("aria-label"))).toEqual([
      "Panel 1: Pack",
      "Panel 2: Label",
      "Panel 3: Roast",
    ])
  })

  it("switches grids, keeping the records open", async () => {
    renderTiles("grid")
    drag(await row("Roast"), panels()[0])
    fireEvent.click(screen.getByRole("button", { name: "Grid 2x2" }))
    expect(panels()).toHaveLength(4)
    expect(panels()[0]).toHaveAccessibleName("Panel 1: Roast")
  })

  it("shows the record's read view by default", async () => {
    renderTiles("read", { action: undefined })
    drag(await row("Pack"), panels()[0])
    await waitFor(() =>
      expect(within(panels()[0]).getAllByText("Pack").length).toBeGreaterThan(0)
    )
    expect(within(panels()[0]).queryByText(/showing/)).toBeNull()
  })
})

describe("the handles between the panels", () => {
  // jsdom has no ResizeObserver, which the handles measure their group with:
  // without one, the workspace keeps fixed shares (see the tests above).
  beforeEach(() => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      }
    )
  })
  afterEach(() => vi.unstubAllGlobals())

  it("are drawn between neighbours, focusable from the keyboard", async () => {
    renderTiles("resize", { grid: "2x2" })
    await row("Roast")
    // One between the two rows, one inside each row.
    const handles = screen.getAllByRole("separator")
    expect(handles).toHaveLength(3)
    expect(handles[0]).toHaveAttribute("tabindex", "0")
    expect(panels()).toHaveLength(4)
  })
})

describe("the workspace kept", () => {
  it("in the storage, by default, and restored on reload", async () => {
    const { id, unmount } = renderTiles("stored")
    drag(await row("Roast"), panels()[0])
    drag(await row("Label"), panels()[1], { clientX: 200, clientY: 190 })
    expect(localStorage.getItem(tilesStorageKey(`${id}:tiles`))).toContain(
      `/${id}/3`
    )
    unmount()

    renderTiles("stored")
    await row("Roast")
    expect(panels().map((panel) => panel.getAttribute("aria-label"))).toEqual([
      "Panel 1: Roast",
      "Panel 2",
      "Panel 3: Label",
    ])
  })

  it('in the URL with persist: "url"', async () => {
    const { unmount } = renderTiles("url", { persist: "url" })
    drag(await row("Pack"), panels()[1])
    const param = new URL(window.location.href).searchParams.get("tiles")
    expect(param).toContain("/url_tasks/2")
    unmount()
    localStorage.removeItem("url_tasks")

    renderTiles("url", { persist: "url" })
    await row("Pack")
    expect(panels()[1]).toHaveAccessibleName("Panel 2: Pack")
  })

  it("nowhere with persist: false", async () => {
    const { unmount } = renderTiles("forgotten", { persist: false })
    drag(await row("Pack"), panels()[1])
    unmount()

    renderTiles("forgotten", { persist: false })
    await row("Pack")
    expect(panels()[1]).toHaveAccessibleName("Panel 2")
  })

  it("leaves no trace while nobody touched it", async () => {
    const { id } = renderTiles("untouched")
    await row("Roast")
    expect(localStorage.getItem(tilesStorageKey(`${id}:tiles`))).toBeNull()
  })
})
