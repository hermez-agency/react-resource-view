import { afterEach, beforeEach, describe, expect, it } from "vitest"
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { createViewResource } from "@/utils/createViewResource"
import { workflowView } from "@/views/workflow/workflowView"
import ViewResourceContextProvider from "@/provider/ViewResourceContextProvider"
import { startMemoryRouter } from "@/internal/test/memoryRouter"

interface Flow {
  id: string
  name: string
  steps: any[]
  links: any[]
}

const options = { nodesField: "steps", edgesField: "links" } as const

const flows = createViewResource<Flow>("workflow_test_flows", {
  name: "Flows",
  storage: {
    type: "local",
    seed: [
      { id: "1", name: "Empty", steps: [], links: [] },
      {
        id: "2",
        name: "Run",
        steps: [
          { id: "a", type: "prompt", title: "Draft", text: "", status: "done" },
          { id: "b", type: "if", text: "Good?", status: "running" },
        ],
        links: [{ id: "e", source: "a", target: "b", output: "next" }],
      },
    ],
  },
  form: { inputs: { name: { label: "Name" } } },
  views: {
    read: { components: { view: workflowView<Flow>(options) } },
    update: { components: { view: workflowView<Flow>(options) } },
  },
})

const open = (id: string, action: "read" | "update" = "update") =>
  render(
    <ViewResourceContextProvider resource={flows} resourceAction={action} id={id} />
  )

const stored = async () => (await flows.getItem({ id: "1" } as never)).data

const button = (name: string | RegExp) => screen.findByRole("button", { name })

const steps = () => screen.getByRole("list", { name: "Steps" })

describe("workflowView()", () => {
  let stopRouter: () => void
  beforeEach(() => {
    stopRouter = startMemoryRouter("/")
  })
  afterEach(() => {
    cleanup()
    stopRouter()
  })

  it("builds prompt → if → two prompts, saves and finds it again", async () => {
    const user = userEvent.setup()
    open("1")

    await user.click(await button("Add a node: Prompt"))
    await user.type(screen.getByLabelText("Title"), "Summarise")
    await user.click(await button("Add a node: If"))
    await user.type(screen.getByLabelText("Condition"), "Long enough?")
    await user.click(await button("Add a node: Prompt"))
    await user.type(screen.getByLabelText("Title"), "Publish")

    // The "no" branch still leads nowhere: said, and no obstacle to saving.
    expect(screen.getByText("Points to check: 1")).toBeInTheDocument()

    await user.click(await button(/^Steps/))
    await user.click(within(steps()).getByRole("button", { name: /Long enough\?/ }))
    await user.click(screen.getByRole("combobox", { name: "Where “No” leads" }))
    await user.click(await screen.findByRole("option", { name: "New node: Prompt" }))
    expect(screen.queryByText(/Points to check/)).toBeNull()

    await user.click(await button("Save"))
    await waitFor(async () => expect((await stored()).steps).toHaveLength(4))
    const saved = await stored()
    expect(saved.links.map((link) => link.output)).toEqual(["next", "yes", "no"])
    expect(saved.name).toBe("Empty")

    cleanup()
    open("1")
    const titles = await screen.findByRole("button", { name: /Summarise/ })
    expect(titles).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /Publish/ })).toBeInTheDocument()
    expect(document.querySelectorAll("[data-node-id]")).toHaveLength(4)
    expect(document.querySelectorAll("[data-edge]")).toHaveLength(3)
  }, 30000)

  it("moves a node with the arrows, deletes it, and undoes both", async () => {
    open("2")
    const node = await button(/Draft/)
    const frame = () => node.closest<HTMLElement>("[data-node-id]")!
    const left = parseFloat(frame().style.left)

    fireEvent.keyDown(node, { key: "ArrowRight" })
    expect(parseFloat(frame().style.left)).toBe(left + 16)
    fireEvent.click(await button("Undo"))
    expect(parseFloat(frame().style.left)).toBe(left)
    fireEvent.click(await button("Redo"))
    expect(parseFloat(frame().style.left)).toBe(left + 16)

    fireEvent.keyDown(node, { key: "Delete" })
    expect(screen.queryByRole("button", { name: /Draft/ })).toBeNull()
    fireEvent.keyDown(screen.getByRole("group", { name: "Workflow" }), {
      key: "z",
      ctrlKey: true,
    })
    expect(await button(/Draft/)).toBeInTheDocument()
  })

  it("links two nodes by picking an output, then the node", async () => {
    open("2")
    fireEvent.click(await button("Link “Yes” of step 2"))
    fireEvent.click(await button(/Draft/))
    expect(document.querySelector('[data-edge="b:yes:a"]')).not.toBeNull()
    expect(screen.getAllByRole("img", { name: /Part of a loop/ })).toHaveLength(2)
  })

  it("only shows, in read, with the state of each node", async () => {
    open("2", "read")
    expect(await screen.findByText("Running")).toBeInTheDocument()
    expect(screen.getByText("Done")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull()
    expect(screen.queryByRole("button", { name: /^Add a node/ })).toBeNull()

    fireEvent.click(await button(/Draft/))
    expect(screen.getByLabelText("Title")).toHaveAttribute("readonly")
    expect(screen.queryByRole("button", { name: "Delete the node" })).toBeNull()
  })
})
