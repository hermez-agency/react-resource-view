import { describe, expect, it } from "vitest"
import {
  addNode,
  connect,
  diagnose,
  Graph,
  nodeData,
  orderNodes,
  readGraph,
  readStatuses,
  removeNodes,
  updateNode,
  writeGraph,
} from "@/views/workflow/workflowGraph"

const node = (id: string, type = "prompt", extra: object = {}) => ({
  id,
  type,
  text: id,
  ...extra,
})
const edge = (source: string, target: string, output?: string) => ({
  id: `${source}-${target}`,
  source,
  target,
  output,
})
const graphOf = (nodes: object[], edges: object[] = []) =>
  readGraph({ nodes, edges })

describe("reading and writing the item", () => {
  const mapping = {
    nodesField: "steps",
    edgesField: "links",
    nodeFields: { type: "kind", text: "body" },
    edgeFields: { source: "from", target: "to" },
  }
  const item = {
    steps: [
      { id: "a", kind: "prompt", body: "Hello", model: "x", status: "done" },
      { id: "b", kind: "if", body: "ok?" },
    ],
    links: [{ id: "e", from: "a", to: "b", weight: 2 }],
  }

  it("goes through the names the item uses, and keeps what it does not know", () => {
    const graph = readGraph(item, mapping)
    expect(graph.nodes.map((n) => [n.type, n.text])).toEqual([
      ["prompt", "Hello"],
      ["if", "ok?"],
    ])
    expect(graph.edges[0]).toMatchObject({ source: "a", output: "next" })

    const written = writeGraph(graph, mapping, readStatuses(item, mapping)) as any
    expect(written.steps[0]).toMatchObject({
      id: "a",
      kind: "prompt",
      body: "Hello",
      model: "x",
      status: "done",
    })
    expect(written.links[0]).toMatchObject({ from: "a", to: "b", weight: 2 })
    expect(readGraph(written, mapping).nodes).toMatchObject(
      graph.nodes.map(({ raw: _raw, ...rest }) => rest)
    )
  })

  it("takes an item without graph, and drops links to missing nodes", () => {
    expect(readGraph(undefined)).toEqual({ nodes: [], edges: [] })
    expect(graphOf([node("a")], [edge("a", "gone")]).edges).toEqual([])
  })

  it("places the nodes without position, each under the one leading to it", () => {
    const graph = graphOf(
      [node("a"), node("b", "if"), node("c"), node("d")],
      [edge("a", "b"), edge("b", "c", "yes"), edge("b", "d", "no")]
    )
    const [a, b, c, d] = graph.nodes.map((n) => n.position)
    expect(b.y).toBeGreaterThan(a.y)
    expect(c.y).toBeGreaterThan(b.y)
    expect(d.y).toBe(c.y)
    expect(d.x).toBeGreaterThan(c.x)
    // The two branches on either side of the if, which is under the prompt.
    expect(b.x).toBe(a.x)
    expect(c.x + d.x).toBe(2 * b.x)
  })

  it("covers no node with another, a loop included", () => {
    const outputs = ["x", "y", "z"].map((id) => ({ id, label: id }))
    const graph = graphOf(
      [
        node("s", "switch", { outputs }),
        ...["a", "b", "c", "d", "e"].map((id) => node(id)),
      ],
      [
        edge("s", "a", "x"),
        edge("s", "b", "y"),
        edge("s", "c", "z"),
        edge("s", "d", "default"),
        edge("a", "e"),
        edge("d", "e"),
        edge("e", "s"),
      ]
    )
    const rows = Object.groupBy(graph.nodes, (n) => String(n.position.y))
    for (const row of Object.values(rows)) {
      const [...sorted] = row!.map((n) => n.position.x).sort((a, b) => a - b)
      sorted.slice(1).forEach((x, i) => expect(x - sorted[i]).toBeGreaterThan(240))
    }
    expect(Math.min(...graph.nodes.map((n) => n.position.x))).toBe(0)
  })

  it("hands the application a node with all its fields, under the item's names", () => {
    const [draft, check] = readGraph(item, mapping).nodes
    expect(nodeData({ ...draft, text: "Hi" }, mapping, "done")).toMatchObject({
      id: "a",
      type: "prompt",
      kind: "prompt",
      body: "Hi",
      model: "x",
      status: "done",
    })
    expect(nodeData(check, mapping)).not.toHaveProperty("status")
  })
})

describe("editing", () => {
  const empty: Graph = { nodes: [], edges: [] }

  it("links a node added after another to its first free output", () => {
    const first = addNode(empty, "if")
    const yes = addNode(first.graph, "prompt", { from: first.node.id })
    const no = addNode(yes.graph, "prompt", { from: first.node.id })
    expect(no.graph.edges.map((e) => e.output)).toEqual(["yes", "no"])
    expect(no.node.position.x).toBeGreaterThan(yes.node.position.x)
  })

  it("keeps one link per output, and removes links with their node", () => {
    let graph = graphOf([node("a"), node("b"), node("c")])
    graph = connect(connect(graph, "a", "next", "b"), "a", "next", "c")
    expect(graph.edges).toHaveLength(1)
    expect(graph.edges[0].target).toBe("c")
    expect(removeNodes(graph, ["c"]).edges).toEqual([])
    expect(connect(graph, "a", "next", undefined).edges).toEqual([])
  })

  it("drops the link of a removed switch output", () => {
    const graph = graphOf(
      [node("s", "switch", { outputs: [{ id: "x", label: "X" }] }), node("a")],
      [edge("s", "a", "x")]
    )
    expect(updateNode(graph, "s", { outputs: [] }).edges).toEqual([])
  })
})

describe("what is signalled", () => {
  it("finds isolated nodes, without calling a single node one", () => {
    expect(diagnose(graphOf([node("a")])).isolated).toEqual([])
    const graph = graphOf([node("a"), node("b"), node("c")], [edge("a", "b")])
    expect(diagnose(graph)).toMatchObject({ isolated: ["c"], starts: [] })
  })

  it("finds the branches leading nowhere, not the prompts that end", () => {
    const graph = graphOf([node("a", "if"), node("b")], [edge("a", "b", "yes")])
    expect(diagnose(graph).unconnected).toEqual([{ node: "a", output: "no" }])
  })

  it("finds the nodes of a loop", () => {
    const graph = graphOf(
      [node("a"), node("b"), node("c")],
      [edge("a", "b"), edge("b", "c"), edge("c", "b")]
    )
    expect(diagnose(graph).loop).toEqual(["b", "c"])
  })

  it("finds several starts", () => {
    const graph = graphOf(
      [node("a"), node("b"), node("c")],
      [edge("a", "c"), edge("b", "c")]
    )
    expect(diagnose(graph).starts).toEqual(["a", "b"])
  })

  it("orders the steps from the start, outputs in their order", () => {
    const graph = graphOf(
      [node("no"), node("if", "if"), node("yes"), node("start")],
      [edge("start", "if"), edge("if", "no", "no"), edge("if", "yes", "yes")]
    )
    expect(orderNodes(graph).map((n) => n.id)).toEqual(["start", "if", "yes", "no"])
  })
})
