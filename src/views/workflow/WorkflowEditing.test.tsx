import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  cleanup,
  createEvent,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { createViewResource } from "@/utils/createViewResource"
import { workflowView } from "@/views/workflow/workflowView"
import { leaveSafely } from "@/navigation/leaveGuard"
import ViewResourceContextProvider from "@/provider/ViewResourceContextProvider"
import { startMemoryRouter } from "@/internal/test/memoryRouter"

/** `draft` → `check` → `send` or `rewrite`. */
const NODES = [
  {
    id: "draft",
    type: "prompt",
    title: "Draft",
    text: "Write a résumé.",
    agent: "claude",
    position: { x: 0, y: 0 },
  },
  { id: "check", type: "if", text: "Good?", position: { x: 0, y: 192 } },
  {
    id: "send",
    type: "prompt",
    title: "Send",
    text: "",
    position: { x: -144, y: 384 },
  },
  {
    id: "rewrite",
    type: "prompt",
    title: "Rewrite",
    text: "",
    position: { x: 144, y: 384 },
  },
]
const EDGES = [
  { id: "1", source: "draft", target: "check", output: "next", weight: 2 },
  { id: "2", source: "check", target: "send", output: "yes" },
  { id: "3", source: "check", target: "rewrite", output: "no" },
]
const FLOW = { id: "1", name: "Run", nodes: NODES, edges: EDGES }

let count = 0

/** Draws the workflow, and returns what reads the one saved. */
function open({
  flow = FLOW as { id: string; name: string; nodes: any[]; edges: any[] },
  action = "update" as "read" | "update",
  inFrame = false,
} = {}) {
  const view = workflowView({})
  const resource = createViewResource<typeof flow>(`workflow_editing_${count++}`, {
    name: "Flows",
    storage: { type: "local", seed: [flow] },
    form: { inputs: { name: { label: "Name" } } },
    views: { read: { components: { view } }, update: { components: { view } } },
  })
  render(
    <ViewResourceContextProvider
      resource={resource}
      resourceAction={action}
      id="1"
      overlay={inFrame ? { close: () => {} } : undefined}
    />
  )

  return async () => (await resource.getItem({ id: "1" } as never)).data as any
}

const EMPTY = { id: "1", name: "Run", nodes: [], edges: [] }

const graph = () => screen.findByRole("group", { name: "Graph" })
const button = (name: string | RegExp) => screen.findByRole("button", { name })
const frameOf = (id: string) =>
  document.querySelector<HTMLElement>(`[data-node-id="${id}"]`)!
const card = (id: string) =>
  frameOf(id).querySelector<HTMLElement>("[data-node-card]")!
const ids = () =>
  Array.from(document.querySelectorAll<HTMLElement>("[data-node-id]")).map(
    (node) => node.dataset.nodeId!
  )
const links = () =>
  Array.from(document.querySelectorAll<SVGElement>("[data-edge]"))
    .map((edge) => edge.dataset.edge)
    .sort()
const place = (id: string) => ({
  x: parseFloat(frameOf(id).style.left),
  y: parseFloat(frameOf(id).style.top),
})
const selected = () =>
  Array.from(document.querySelectorAll<HTMLElement>("[data-selected][data-node-id]"))
    .map((node) => node.dataset.nodeId!)
    .sort()
const choose = async (name: string | RegExp) =>
  fireEvent.click(await screen.findByRole("menuitem", { name }))
const undo = async () => fireEvent.click(await button("Undo"))
const canUndo = async () =>
  (await button("Undo")).getAttribute("aria-disabled") !== "true"

/** Presses on `from`, moves by `by` and lets go over `over`. */
function drag(
  from: Element,
  by: { x: number; y: number },
  { over, shiftKey }: { over?: Element; shiftKey?: boolean } = {}
) {
  document.elementFromPoint = () => over ?? from
  const at = { clientX: by.x, clientY: by.y }
  fireEvent.pointerDown(from, { button: 0, isPrimary: true, shiftKey })
  fireEvent.pointerMove(from, { buttons: 1, ...at })
  fireEvent.pointerUp(from, at)
}

/** What the browser does on Ctrl+C, Ctrl+X and Ctrl+V: its clipboard. */
const clipboard = () => {
  const held = new Map<string, string>()

  return {
    setData: (type: string, text: string) => void held.set(type, text),
    getData: (type: string) => held.get(type) ?? "",
  }
}

let stopRouter: () => void
beforeEach(() => {
  stopRouter = startMemoryRouter("/")
})
afterEach(() => {
  cleanup()
  stopRouter()
  localStorage.clear()
  // Not in jsdom, and set by `drag`.
  delete (document as { elementFromPoint?: unknown }).elementFromPoint
})

describe("adding a node to the graph", () => {
  it("builds prompt → if → two prompts without drawing a link", async () => {
    const user = userEvent.setup()
    const stored = open({ flow: EMPTY })

    await user.click(await button("Start with: Prompt"))
    await user.type(screen.getByLabelText("Title"), "Draft")
    await user.click(await button("Add a node after “Next step” of step 1"))
    await user.click(await screen.findByRole("menuitem", { name: "If" }))
    // The field of the node just added is there to be typed in.
    await waitFor(() => expect(screen.getByLabelText("Condition")).toHaveFocus())
    await user.keyboard("Good?")
    await user.click(await button("Add a node after “Yes” of step 2"))
    await user.click(await screen.findByRole("menuitem", { name: "Prompt" }))
    await user.click(await button("Add a node after “No” of step 2"))
    await user.click(await screen.findByRole("menuitem", { name: "Prompt" }))

    const [first, second, yes, no] = ids()
    expect(links()).toEqual(
      [
        `${first}:next:${second}`,
        `${second}:yes:${yes}`,
        `${second}:no:${no}`,
      ].sort()
    )
    // The branches are side by side, on either side of their node.
    expect(place(yes).y).toBe(place(no).y)
    expect(place(yes).x + place(no).x).toBe(2 * place(second).x)

    await user.click(await button("Save"))
    await waitFor(async () => expect((await stored()).nodes).toHaveLength(4))
  }, 30000)

  it("puts it in the middle of a link, in one step of the history", async () => {
    open()
    fireEvent.click(await button("Insert a node between steps 1 and 2"))
    await choose("Switch")

    const added = ids().find((id) => !NODES.some((node) => node.id === id))!
    expect(links()).toContain(`draft:next:${added}`)
    // It goes on by its first output.
    expect(links().filter((link) => /^(?!draft).*:check$/.test(link!))).toHaveLength(
      1
    )
    expect(links()).not.toContain("draft:next:check")

    await undo()
    expect(links()).toEqual([
      "check:no:rewrite",
      "check:yes:send",
      "draft:next:check",
    ])
    expect(place("check")).toEqual({ x: 0, y: 192 })
    expect(await canUndo()).toBe(false)
  })

  it("creates it where a link is let go in the empty", async () => {
    open()
    const output = await button("Link “Next step” of step 3")
    drag(output, { x: 600, y: 300 }, { over: await graph() })
    await choose("Prompt")

    const added = ids().find((id) => !NODES.some((node) => node.id === id))!
    expect(links()).toContain(`send:next:${added}`)
    expect(screen.getByRole("dialog", { name: "Untitled" })).toBeInTheDocument()
    await undo()
    expect(ids()).toHaveLength(4)
    expect(await canUndo()).toBe(false)
  })

  it("leaves everything as it was when the menu is closed", async () => {
    open()
    const output = await button("Link “Next step” of step 1")
    drag(output, { x: 600, y: 300 }, { over: await graph() })
    fireEvent.keyDown(await screen.findByRole("menu"), { key: "Escape" })
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull())
    expect(links()).toContain("draft:next:check")
    expect(await canUndo()).toBe(false)
  })

  it("adds after the focused node from the keyboard", async () => {
    open()
    await graph()
    card("send").focus()
    fireEvent.keyDown(card("send"), { key: "a" })
    await choose("Prompt")
    expect(links().some((link) => link?.startsWith("send:next:"))).toBe(true)
  })
})

describe("several nodes together", () => {
  it("are chosen with Shift, and move in one step", async () => {
    open()
    await graph()
    fireEvent.click(card("draft"), { shiftKey: true, detail: 1 })
    fireEvent.click(card("check"), { shiftKey: true, detail: 1 })
    expect(selected()).toEqual(["check", "draft"])
    expect(screen.getByText("2 selected")).toBeInTheDocument()
    // Not opened: there is no detail of two nodes.
    expect(screen.queryByRole("dialog")).toBeNull()

    drag(card("check"), { x: 100, y: 50 })
    expect(place("draft")).toEqual({ x: 96, y: 48 })
    expect(place("check")).toEqual({ x: 96, y: 240 })
    expect(place("send")).toEqual({ x: -144, y: 384 })
    await undo()
    expect(place("draft")).toEqual({ x: 0, y: 0 })
    expect(place("check")).toEqual({ x: 0, y: 192 })
    expect(await canUndo()).toBe(false)

    // Shift again takes a node out.
    fireEvent.keyDown(card("draft"), { key: "Enter", shiftKey: true })
    expect(selected()).toEqual(["check"])
  })

  it("are chosen from the keyboard too, and moved with the arrows", async () => {
    open()
    await graph()
    fireEvent.keyDown(card("send"), { key: "Enter", shiftKey: true })
    fireEvent.keyDown(card("rewrite"), { key: " ", shiftKey: true })
    expect(selected()).toEqual(["rewrite", "send"])
    fireEvent.keyDown(card("rewrite"), { key: "ArrowDown" })
    fireEvent.keyDown(card("rewrite"), { key: "ArrowDown" })
    expect(place("send").y).toBe(432)
    expect(place("rewrite").y).toBe(432)
    await undo()
    expect(place("send").y).toBe(384)
  })

  it("are chosen with a rectangle", async () => {
    open()
    const canvas = await graph()
    const start =
      document.querySelector<HTMLElement>("[data-node-id]")!.parentElement!.style
        .transform
    // Wide enough to hold the two nodes on top, wherever the view stands.
    const [, x, y] = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(start)!
    document.elementFromPoint = () => canvas
    const at = (left: number, top: number) => ({
      clientX: Number(x) + left,
      clientY: Number(y) + top,
    })
    fireEvent.pointerDown(canvas, {
      button: 0,
      isPrimary: true,
      shiftKey: true,
      ...at(-20, -20),
    })
    fireEvent.pointerMove(canvas, { buttons: 1, ...at(100, 210) })
    expect(document.querySelector('[data-slot="workflow-area"]')).not.toBeNull()
    fireEvent.pointerUp(canvas, at(100, 210))
    fireEvent.click(canvas)
    expect(selected()).toEqual(["check", "draft"])
    expect(document.querySelector('[data-slot="workflow-area"]')).toBeNull()

    fireEvent.click(canvas)
    expect(selected()).toEqual(["check", "draft"])
    fireEvent.pointerDown(canvas, { button: 0, isPrimary: true })
    fireEvent.pointerUp(canvas)
    fireEvent.click(canvas)
    expect(selected()).toEqual([])
  })

  it("are duplicated with the links between them, and deleted, one step each", async () => {
    open()
    const canvas = await graph()
    fireEvent.keyDown(canvas, { key: "a", ctrlKey: true })
    expect(selected()).toHaveLength(4)
    fireEvent.keyDown(canvas, { key: "d", ctrlKey: true })
    expect(ids()).toHaveLength(8)
    expect(links()).toHaveLength(6)
    // The copies are what is selected: they can be moved away at once.
    expect(selected()).toHaveLength(4)
    expect(selected()).not.toContain("draft")

    fireEvent.click(await button("Delete"))
    expect(ids()).toEqual(["draft", "check", "send", "rewrite"])
    expect(canvas).toHaveFocus()
    await undo()
    expect(ids()).toHaveLength(8)
    await undo()
    expect(ids()).toHaveLength(4)
    expect(await canUndo()).toBe(false)
  })
})

describe("copying and pasting", () => {
  it("takes nodes, their links and their unknown fields to another workflow", async () => {
    open()
    await graph()
    fireEvent.click(card("draft"), { shiftKey: true, detail: 1 })
    fireEvent.click(card("check"), { shiftKey: true, detail: 1 })
    card("check").focus()
    const clipboardData = clipboard()
    fireEvent.copy(card("check"), { clipboardData })
    cleanup()

    const stored = open({ flow: EMPTY })
    const canvas = await graph()
    canvas.focus()
    fireEvent.paste(canvas, { clipboardData })
    expect(ids()).toHaveLength(2)
    expect(links()).toHaveLength(1)
    expect(selected()).toHaveLength(2)

    fireEvent.click(await button("Save"))
    await waitFor(async () => expect((await stored()).nodes).toHaveLength(2))
    const { nodes, edges } = await stored()
    expect(nodes[0]).toMatchObject({ title: "Draft", agent: "claude" })
    expect(nodes[0].id).not.toBe("draft")
    expect(edges).toMatchObject([
      { source: nodes[0].id, target: nodes[1].id, output: "next", weight: 2 },
    ])
  })

  it("cuts a node, and pastes it back from the toolbar", async () => {
    open()
    await graph()
    card("send").focus()
    fireEvent.cut(card("send"), { clipboardData: clipboard() })
    expect(ids()).toEqual(["draft", "check", "rewrite"])
    fireEvent.click(await button("Paste"))
    await waitFor(() => expect(ids()).toHaveLength(4))
    expect(await button(/^Send 4\. Prompt/)).toBeInTheDocument()
  })

  it("leaves the clipboard to the fields, and to the rest of the page", async () => {
    open()
    await graph()
    fireEvent.click(card("draft"))
    const text = screen.getByLabelText("Text")
    text.focus()
    const copy = createEvent.copy(text, { clipboardData: clipboard() })
    fireEvent(text, copy)
    expect(copy.defaultPrevented).toBe(false)
  })
})

describe("a link", () => {
  const press = (edge: string) =>
    fireEvent.click(document.querySelector(`path[data-edge-id="${edge}"]`)!)

  it("is selected by a click, then deleted", async () => {
    open()
    const canvas = await graph()
    press("2")
    expect(screen.getByText("Link from step 2 to step 3")).toBeInTheDocument()
    canvas.focus()
    fireEvent.keyDown(canvas, { key: "Delete" })
    expect(links()).toEqual(["check:no:rewrite", "draft:next:check"])
    expect(ids()).toHaveLength(4)
    await undo()
    expect(links()).toHaveLength(3)
  })

  it("is led to another node by its end", async () => {
    open()
    await graph()
    press("1")
    drag(
      document.querySelector("[data-rewire]")!,
      { x: 90, y: 90 },
      {
        over: frameOf("rewrite"),
      }
    )
    expect(links()).toContain("draft:next:rewrite")
    expect(links()).toHaveLength(3)
    await undo()
    expect(links()).toContain("draft:next:check")
  })

  it("is held by its “+” from the keyboard: R leads it elsewhere", async () => {
    open()
    const insert = await button("Insert a node between steps 2 and 3")
    fireEvent.focus(insert)
    fireEvent.keyDown(insert, { key: "r" })
    expect(screen.getByText(/^Choose the node to link to/)).toBeInTheDocument()
    fireEvent.click(card("rewrite"), { detail: 0 })
    expect(links()).toContain("check:yes:rewrite")
  })
})

describe("the menu of the graph", () => {
  it("does to a node what the keys and the toolbar do", async () => {
    open()
    await graph()
    fireEvent.contextMenu(card("send"), { button: 2 })
    const entries = (await screen.findAllByRole("menuitem")).map(
      (entry) => entry.firstElementChild!.nextElementSibling!.textContent
    )
    expect(entries).toEqual([
      "Open",
      "Add to the selection",
      "Prompt",
      "If",
      "Switch",
      "Duplicate",
      "Copy",
      "Cut",
      "Delete",
    ])
    await choose("Delete")
    expect(ids()).toEqual(["draft", "check", "rewrite"])
    await waitFor(async () => expect(await graph()).toHaveFocus())
  })

  it("opens on a link too", async () => {
    open()
    await graph()
    fireEvent.contextMenu(document.querySelector('path[data-edge-id="3"]')!)
    await choose("Delete the link")
    expect(links()).toEqual(["check:yes:send", "draft:next:check"])
  })
})

describe("the keys of the graph", () => {
  it("do nothing while a text is typed, nor out of the graph", async () => {
    open()
    await graph()
    fireEvent.click(card("draft"))
    const text = screen.getByLabelText("Text")
    const outside = await button("Tidy up")
    for (const target of [text, outside]) {
      for (const key of ["Delete", "a", "t", "/", "?"]) {
        fireEvent.keyDown(target, { key })
      }
      fireEvent.keyDown(target, { key: "d", ctrlKey: true })
      fireEvent.keyDown(target, { key: "a", ctrlKey: true })
    }
    expect(ids()).toHaveLength(4)
    expect(screen.queryByRole("menu")).toBeNull()
    expect(screen.queryByRole("combobox", { name: "Search a node" })).toBeNull()
    expect(await canUndo()).toBe(false)
  })

  it("leave only the view to move, and the search, in read", async () => {
    open({ action: "read" })
    const canvas = await graph()
    expect(document.querySelector("[data-insert]")).toBeNull()
    card("draft").focus()
    for (const key of ["Delete", "a", "t", "r", "?", "ArrowRight"]) {
      fireEvent.keyDown(card("draft"), { key })
    }
    fireEvent.keyDown(card("draft"), { key: "d", ctrlKey: true })
    fireEvent.contextMenu(card("draft"))
    fireEvent.click(card("draft"), { shiftKey: true, detail: 1 })
    expect(selected()).toEqual(["draft"])
    expect(screen.getByRole("dialog", { name: "Draft" })).toBeInTheDocument()
    expect(screen.queryByRole("menu")).toBeNull()
    expect(ids()).toHaveLength(4)
    expect(place("draft")).toEqual({ x: 0, y: 0 })

    fireEvent.keyDown(canvas, { key: "/" })
    expect(screen.getByRole("combobox", { name: "Search a node" })).toHaveFocus()
  })

  it("are listed in a window", async () => {
    open()
    fireEvent.keyDown(await graph(), { key: "?" })
    const help = await screen.findByRole("dialog", { name: "Keyboard shortcuts" })
    expect(within(help).getByText("Tidy up")).toBeInTheDocument()
  })
})

describe("arranging the graph", () => {
  it("tidies it up in one step", async () => {
    const flow = {
      ...FLOW,
      nodes: NODES.map((node, index) => ({
        ...node,
        position: { x: index * 10, y: index * 10 },
      })),
    }
    open({ flow })
    fireEvent.click(await button("Tidy up"))
    expect(place("draft").x).toBe(place("check").x)
    expect(place("check").y).toBeGreaterThan(place("draft").y + 100)
    expect(place("send").y).toBe(place("rewrite").y)
    expect(place("rewrite").x - place("send").x).toBeGreaterThanOrEqual(240)
    await undo()
    expect(place("rewrite")).toEqual({ x: 30, y: 30 })
    expect(await canUndo()).toBe(false)
  })

  it("aligns on the grid, unless told not to", async () => {
    open()
    const align = await button(/^Align on the grid/)
    expect(align).toHaveAttribute("aria-pressed", "true")
    drag(card("draft"), { x: 31, y: 0 })
    expect(place("draft").x).toBe(24)
    await undo()

    fireEvent.click(align)
    expect(align).toHaveAttribute("aria-pressed", "false")
    drag(card("draft"), { x: 31, y: 0 })
    expect(place("draft").x).toBe(31)
  })
})

describe("finding one's way", () => {
  it("goes to the node found by its text, accents or not", async () => {
    open()
    fireEvent.click(await button(/^Search a node/))
    const search = screen.getByRole("combobox", { name: "Search a node" })
    fireEvent.change(search, { target: { value: "RESUME write" } })
    expect(screen.getAllByRole("option")).toHaveLength(1)
    fireEvent.keyDown(search, { key: "Enter" })
    expect(card("draft")).toHaveFocus()
    expect(selected()).toEqual(["draft"])
    expect(screen.queryByRole("combobox", { name: "Search a node" })).toBeNull()
  })

  it("has a mini-map once the graph is large, which folds away", async () => {
    const map = () => document.querySelector('[data-slot="workflow-mini-map"]')
    open()
    await graph()
    expect(map()).toBeNull()
    expect(screen.queryByRole("button", { name: /^Mini-map/ })).toBeNull()
    cleanup()

    const nodes = Array.from({ length: 14 }, (_, index) => ({
      id: `n${index}`,
      type: "prompt",
      title: `Step ${index}`,
      position: { x: 0, y: index * 144 },
    }))
    open({ flow: { ...FLOW, nodes, edges: [] } })
    const toggle = await button(/^Mini-map/)
    expect(map()).not.toBeNull()
    fireEvent.click(toggle)
    expect(map()).toBeNull()
    fireEvent.keyDown(await graph(), { key: "m" })
    expect(map()).not.toBeNull()
  })
})

describe("the list of steps", () => {
  const showSteps = async () => {
    open()
    fireEvent.click(await button(/^Steps/))
  }
  const order = () =>
    Array.from(document.querySelectorAll<HTMLElement>("[data-step]")).map(
      (step) => step.dataset.step!
    )
  const act = async (number: number, name: string) => {
    fireEvent.click(await button(`Actions on step ${number}`))
    await choose(name)
  }

  it("adds a step after another, and duplicates it", async () => {
    await showSteps()
    fireEvent.click(await button("Add a node after “Next step” of step 1"))
    await choose("Prompt")
    expect(order()).toHaveLength(5)
    expect(order()[0]).toBe("draft")
    expect(order()[2]).toBe("check")
    expect(screen.getByLabelText("Title")).toHaveFocus()

    await act(1, "Duplicate")
    expect(order()).toHaveLength(6)
    expect(screen.getByLabelText("Title")).toHaveValue("Draft")
    await undo()
    await undo()
    expect(order()).toEqual(["draft", "check", "send", "rewrite"])
  })

  it("moves a step, and deletes it, one step of the history each", async () => {
    const flow = {
      ...FLOW,
      nodes: [NODES[0], NODES[2], NODES[3]],
      edges: [
        { id: "1", source: "draft", target: "send", output: "next" },
        { id: "2", source: "send", target: "rewrite", output: "next" },
      ],
    }
    open({ flow })
    fireEvent.click(await button(/^Steps/))
    await act(3, "Move up")
    expect(order()).toEqual(["draft", "rewrite", "send"])
    await act(1, "Delete")
    expect(order()).toEqual(["rewrite", "send"])
    await undo()
    await undo()
    expect(order()).toEqual(["draft", "send", "rewrite"])
    expect(await canUndo()).toBe(false)
  })
})

describe("changes not saved yet", () => {
  const leavePage = () => {
    const event = new Event("beforeunload", { cancelable: true })
    window.dispatchEvent(event)

    return event.defaultPrevented
  }
  const link = () => {
    const anchor = document.createElement("a")
    anchor.href = "/elsewhere"
    const followed = vi.fn((event: Event) => event.preventDefault())
    anchor.addEventListener("click", followed)
    document.body.append(anchor)

    return { anchor, followed }
  }

  it("are said, and asked about before a link is followed", async () => {
    open()
    const { anchor, followed } = link()
    await graph()
    expect(screen.queryByText("Unsaved changes")).toBeNull()
    expect(leavePage()).toBe(false)

    fireEvent.keyDown(card("draft"), { key: "ArrowRight" })
    expect(screen.getByText("Unsaved changes")).toBeInTheDocument()
    expect(leavePage()).toBe(true)

    fireEvent.click(anchor)
    expect(followed).not.toHaveBeenCalled()
    fireEvent.click(await button("Stay"))
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull())
    fireEvent.click(anchor)
    fireEvent.click(await button("Leave"))
    expect(followed).toHaveBeenCalledOnce()
    anchor.remove()
  })

  it("are none once undone, nor once saved", async () => {
    open()
    await graph()
    fireEvent.keyDown(card("draft"), { key: "ArrowRight" })
    await undo()
    expect(screen.queryByText("Unsaved changes")).toBeNull()

    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Other" } })
    expect(screen.getByText("Unsaved changes")).toBeInTheDocument()
    fireEvent.click(await button("Save"))
    await waitFor(() => expect(screen.queryByText("Unsaved changes")).toBeNull())
  })

  it("are asked about before the window they are in is closed", async () => {
    open({ inFrame: true })
    await graph()
    const close = vi.fn()
    fireEvent.keyDown(card("draft"), { key: "ArrowRight" })
    leaveSafely(close, true)
    expect(close).not.toHaveBeenCalled()
    fireEvent.click(await button("Leave"))
    expect(close).toHaveBeenCalledOnce()
  })
})
