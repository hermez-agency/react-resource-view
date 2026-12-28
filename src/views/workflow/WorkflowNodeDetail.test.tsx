import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { ReactElement } from "react"
import { Dialog, DialogContent } from "@/ui/dialog"
import { createViewResource } from "@/utils/createViewResource"
import {
  workflowView,
  type WorkflowExtraNodeFieldsProps,
  type WorkflowNodeFrameProps,
  type WorkflowViewOptions,
} from "@/views/workflow/workflowView"
import ViewResourceContextProvider from "@/provider/ViewResourceContextProvider"
import { startMemoryRouter } from "@/internal/test/memoryRouter"

/** A graph as an application on 2.8.0 stored it, with fields of its own. */
const FLOW = {
  id: "1",
  name: "Run",
  nodes: [
    {
      id: "a",
      type: "prompt",
      title: "Draft",
      text: "Write it.",
      status: "done",
      agent: "claude",
      position: { x: 0, y: 0 },
    },
    {
      id: "b",
      type: "if",
      text: "Good?",
      status: "running",
      position: { x: 0, y: 184 },
    },
    {
      id: "c",
      type: "prompt",
      title: "Send",
      text: "Send it.",
      priority: 3,
      position: { x: 0, y: 368 },
    },
  ],
  edges: [
    { id: "1", source: "a", target: "b", output: "next", weight: 2 },
    { id: "2", source: "b", target: "c", output: "yes" },
  ],
}

let count = 0

function open(
  options: WorkflowViewOptions = {},
  action: "read" | "update" = "read",
  wrap: (view: ReactElement) => ReactElement = (view) => view
) {
  const view = workflowView(options)
  const resource = createViewResource<typeof FLOW>(`workflow_detail_${count++}`, {
    name: "Flows",
    storage: { type: "local", seed: [FLOW] },
    form: { inputs: { name: { label: "Name" } } },
    views: { read: { components: { view } }, update: { components: { view } } },
  })
  render(
    wrap(
      <ViewResourceContextProvider
        resource={resource}
        resourceAction={action}
        id="1"
      />
    )
  )

  return async () => (await resource.getItem({ id: "1" } as never)).data as any
}

const node = (name: RegExp) =>
  screen.findByRole("button", { name, expanded: false }, { timeout: 5000 })
const card = (id: string) =>
  document.querySelector<HTMLElement>(`[data-node-id="${id}"]`)!
const panel = () => screen.queryByRole("dialog")

let stopRouter: () => void
beforeEach(() => {
  stopRouter = startMemoryRouter("/")
})
afterEach(() => {
  cleanup()
  stopRouter()
})

describe("the detail of a node", () => {
  it("opens in a panel, and leaves no empty column without one", async () => {
    open()
    const draft = await node(/Draft/)
    expect(panel()).toBeNull()
    expect(screen.queryByRole("complementary")).toBeNull()

    fireEvent.click(draft)
    expect(screen.getByRole("dialog", { name: "Draft" })).toHaveFocus()
    expect(draft).toHaveAttribute("aria-expanded", "true")
    expect(screen.getByLabelText("Text")).toHaveValue("Write it.")

    fireEvent.click(screen.getByRole("button", { name: "Close" }))
    expect(panel()).toBeNull()
    expect(draft).toHaveFocus()
  })

  it("goes from node to node, in the order of the steps", async () => {
    open()
    fireEvent.click(await node(/Draft/))
    const previous = () => screen.getByRole("button", { name: "Previous node" })
    const next = () => screen.getByRole("button", { name: "Next node" })
    expect(previous()).toHaveAttribute("aria-disabled", "true")
    fireEvent.click(next())
    expect(screen.getByRole("dialog", { name: "Good?" })).toBeInTheDocument()
    fireEvent.click(next())
    expect(screen.getByRole("dialog", { name: "Send" })).toBeInTheDocument()
    expect(next()).toHaveAttribute("aria-disabled", "true")
    fireEvent.click(previous())
    expect(screen.getByRole("dialog", { name: "Good?" })).toBeInTheDocument()
  })

  it("closes with Escape, from the panel and from the graph", async () => {
    open()
    const draft = await node(/Draft/)
    fireEvent.click(draft)
    fireEvent.keyDown(screen.getByLabelText("Text"), { key: "Escape" })
    expect(panel()).toBeNull()
    expect(draft).toHaveFocus()

    fireEvent.click(draft)
    fireEvent.keyDown(draft, { key: "Escape" })
    expect(panel()).toBeNull()
  })

  it("closes with Escape without closing the window the record is in", async () => {
    const onOpenChange = vi.fn()
    open({}, "read", (view) => (
      <Dialog open onOpenChange={onOpenChange}>
        <DialogContent aria-label="Record">{view}</DialogContent>
      </Dialog>
    ))
    fireEvent.click(await node(/Draft/))
    const detail = () => screen.queryByRole("dialog", { name: "Draft" })
    fireEvent.keyDown(detail()!, { key: "Escape" })
    expect(detail()).toBeNull()
    expect(onOpenChange).not.toHaveBeenCalled()

    // Nothing left to close in the view: the next one is for the window.
    fireEvent.keyDown(await node(/Draft/), { key: "Escape" })
    expect(onOpenChange).toHaveBeenCalled()
  })

  it("lets Escape close a list opened in the panel first", async () => {
    const user = userEvent.setup()
    open({}, "update")
    fireEvent.click(await node(/Draft/))
    await user.click(
      screen.getByRole("combobox", { name: "Where “Next step” leads" })
    )
    await screen.findByRole("listbox")
    await user.keyboard("{Escape}")
    await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull())
    expect(panel()).toBeInTheDocument()
  })

  it("opens on a click of a pointer, which leaves the focus on the node", async () => {
    open({}, "update")
    const draft = await node(/Draft/)
    draft.focus()
    fireEvent.pointerDown(draft, { button: 0, isPrimary: true, clientX: 10 })
    fireEvent.pointerMove(draft, { buttons: 1, clientX: 12 })
    fireEvent.pointerUp(draft, { clientX: 12 })
    fireEvent.click(draft, { detail: 1 })
    expect(panel()).toBeInTheDocument()
    expect(draft).toHaveFocus()
  })

  it.each(["read", "update"] as const)(
    "does not open on a drag, in %s",
    async (action) => {
      open({}, action)
      const draft = await node(/Draft/)
      fireEvent.pointerDown(draft, { button: 0, isPrimary: true, clientX: 0 })
      fireEvent.pointerMove(draft, { buttons: 1, clientX: 60 })
      fireEvent.pointerUp(draft, { clientX: 60 })
      fireEvent.click(draft, { detail: 1 })
      expect(panel()).toBeNull()
      expect(card("a").style.left).toBe(action === "update" ? "72px" : "0px")
    }
  )

  it("says in the panel what is wrong with the node", async () => {
    open({}, "update")
    fireEvent.click(await node(/Good\?/))
    expect(
      within(screen.getByRole("dialog")).getByText("Output “No” leads nowhere")
    ).toBeInTheDocument()
  })
})

describe("the frame of the application", () => {
  const seen = vi.fn()
  function Frame(props: WorkflowNodeFrameProps) {
    seen(props)

    return (
      <aside ref={props.frameRef} aria-label={`Mine: ${props.title}`}>
        <p>{props.description}</p>
        {props.icon}
        {props.children}
        <button onClick={props.close}>Done with it</button>
        {props.next && (
          <button onClick={props.next.open}>Then {props.next.title}</button>
        )}
      </aside>
    )
  }

  it("takes the place of the panel, with the fields, the close and the neighbours", async () => {
    open({ nodeFrame: Frame })
    const draft = await node(/Draft/)
    fireEvent.click(draft)
    expect(panel()).toBeNull()
    const frame = screen.getByRole("complementary", { name: "Mine: Draft" })
    expect(within(frame).getByLabelText("Text")).toHaveValue("Write it.")
    expect(within(frame).getByText("1. Prompt")).toBeInTheDocument()
    expect(seen.mock.lastCall![0]).toMatchObject({
      node: { id: "a", type: "prompt", agent: "claude", status: "done" },
      readOnly: true,
      previous: undefined,
      next: { title: "Good?", node: { id: "b" } },
    })

    fireEvent.click(screen.getByRole("button", { name: "Then Good?" }))
    expect(
      screen.getByRole("complementary", { name: "Mine: Good?" })
    ).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Done with it" }))
    expect(screen.queryByRole("complementary")).toBeNull()
    expect(await node(/Good\?/)).toHaveFocus()
  })

  it("closes with Escape too", async () => {
    open({ nodeFrame: Frame })
    const draft = await node(/Draft/)
    fireEvent.click(draft)
    fireEvent.keyDown(screen.getByRole("button", { name: "Done with it" }), {
      key: "Escape",
    })
    expect(screen.queryByRole("complementary")).toBeNull()
    expect(draft).toHaveFocus()
  })
})

describe("what the application draws on a node", () => {
  it("has its icon, its colour and its footer, or the look of its type", async () => {
    const clicked = vi.fn()
    open({
      nodeIcon: ({ agent }) => (agent ? <svg data-testid="agent" /> : null),
      nodeAccent: ({ agent }) => (agent ? "var(--chart-3)" : undefined),
      nodeFooter: ({ agent }) =>
        agent ? <button onClick={clicked}>{`By ${agent}`}</button> : null,
    })
    await node(/Draft/)
    const badge = (id: string) =>
      card(id).querySelector<HTMLElement>('[data-slot="workflow-node-badge"]')!

    expect(within(card("a")).getByTestId("agent")).toBeInTheDocument()
    expect(badge("a").getAttribute("style")).toContain("var(--chart-3)")
    // Nothing returned for this one: the icon of an if, and no footer.
    expect(badge("b").querySelector("svg.lucide-git-branch")).not.toBeNull()
    expect(badge("b")).not.toHaveAttribute("style")
    expect(card("b").querySelector('[data-slot="workflow-node-footer"]')).toBeNull()

    // What the application makes clickable is its own; the rest opens the node.
    fireEvent.click(screen.getByRole("button", { name: "By claude" }))
    expect(clicked).toHaveBeenCalledOnce()
    expect(panel()).toBeNull()
    fireEvent.click(card("a").querySelector('[data-slot="workflow-node-footer"]')!)
    expect(panel()).toBeInTheDocument()
  })

  it("draws them in the list of steps too", async () => {
    open({
      nodeFooter: ({ agent }) => (agent ? <span>{`By ${agent}`}</span> : null),
    })
    fireEvent.click(await screen.findByRole("button", { name: "Steps" }))
    expect(
      within(screen.getByRole("list")).getByText("By claude")
    ).toBeInTheDocument()
  })

  it("writes the application's fields into the node, undone and saved with it", async () => {
    function Agent({ node, readOnly, onChange }: WorkflowExtraNodeFieldsProps) {
      return (
        <input
          aria-label="Agent"
          readOnly={readOnly}
          value={String(node.agent ?? "")}
          onChange={(event) => onChange({ agent: event.target.value })}
        />
      )
    }
    const stored = open({ extraNodeFields: Agent }, "update")
    fireEvent.click(await node(/Draft/))
    const agent = () => screen.getByLabelText("Agent")
    expect(agent()).toHaveValue("claude")
    fireEvent.change(agent(), { target: { value: "codex" } })
    fireEvent.click(screen.getByRole("button", { name: "Undo" }))
    expect(agent()).toHaveValue("claude")
    fireEvent.click(screen.getByRole("button", { name: "Redo" }))
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(async () => expect((await stored()).nodes[0].agent).toBe("codex"))
  })
})

describe("the graph, opened from the steps with a node being read", () => {
  // jsdom lays nothing out: a canvas too short for the three nodes.
  const size = (name: "clientWidth" | "clientHeight" | "offsetHeight", px: number) =>
    vi.spyOn(HTMLElement.prototype, name, "get").mockReturnValue(px)
  afterEach(() => vi.restoreAllMocks())

  it("frames the graph all the same", async () => {
    size("clientWidth", 900)
    size("clientHeight", 400)
    size("offsetHeight", 120)
    open()
    await node(/Draft/)
    expect(screen.getByText("75 %")).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Steps" }))
    fireEvent.click(await node(/Send/))
    fireEvent.click(screen.getByRole("button", { name: "Graph" }))
    expect(screen.getByRole("dialog", { name: "Send" })).toBeInTheDocument()
    expect(screen.getByText("75 %")).toBeInTheDocument()
  })
})

describe("a graph saved by 2.8.0, without any of the new options", () => {
  it("is drawn where it was, and saved with every field it had", async () => {
    const stored = open({}, "update")
    await node(/Draft/)
    expect(
      ["a", "b", "c"].map((id) => [card(id).style.left, card(id).style.top])
    ).toEqual([
      ["0px", "0px"],
      ["0px", "184px"],
      ["0px", "368px"],
    ])
    expect(document.querySelector('[data-edge="a:next:b"]')).toHaveAttribute(
      "data-state",
      "active"
    )

    fireEvent.change(await screen.findByRole("textbox", { name: /Name/ }), {
      target: { value: "Renamed" },
    })
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Save" }))
    })
    await waitFor(async () => expect((await stored()).name).toBe("Renamed"))
    const { nodes, edges } = await stored()
    expect(nodes).toEqual(FLOW.nodes.map((entry) => expect.objectContaining(entry)))
    expect(edges).toEqual(FLOW.edges)
  })
})
