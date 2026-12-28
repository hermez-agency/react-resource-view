import { describe, expect, it } from "vitest"
import {
  createNode,
  edgeFrom,
  Graph,
  GraphNode,
  layoutPositions,
  moveNodes,
  NODE_HEIGHT,
  nodeWidth,
  orderNodes,
  readGraph,
  removeNodes,
  tidy,
  writeGraph,
} from "@/views/workflow/workflowGraph"
import {
  copyNodes,
  duplicateStep,
  insertAfter,
  moveStep,
  pasteNodes,
  readClipboard,
  writeClipboard,
} from "@/views/workflow/workflowEditing"

const node = (id: string, type = "prompt", extra: object = {}) => ({
  id,
  type,
  text: id,
  ...extra,
})
const edge = (source: string, target: string, output?: string, extra = {}) => ({
  id: `${source}-${target}`,
  source,
  target,
  output,
  ...extra,
})
const graphOf = (nodes: object[], edges: object[] = []) =>
  readGraph({ nodes, edges })
const links = (graph: Graph) =>
  graph.edges.map((e) => `${e.source}:${e.output}:${e.target}`).sort()
const order = (graph: Graph) => orderNodes(graph).map((n) => n.id)

/** Pairs of nodes drawn over one another. */
function overlaps(
  { nodes }: { nodes: GraphNode[] },
  heights: Record<string, number> = {}
): string[] {
  const bottom = (n: GraphNode) => n.position.y + (heights[n.id] ?? NODE_HEIGHT)

  return nodes.flatMap((a, index) =>
    nodes
      .slice(index + 1)
      .filter(
        (b) =>
          a.position.x < b.position.x + nodeWidth(b) &&
          b.position.x < a.position.x + nodeWidth(a) &&
          a.position.y < bottom(b) &&
          b.position.y < bottom(a)
      )
      .map((b) => `${a.id}/${b.id}`)
  )
}

/** prompt → if → two prompts → a last one, as an application would have them. */
const review = () =>
  graphOf(
    [node("draft"), node("ok", "if"), node("send"), node("redo"), node("end")],
    [
      edge("draft", "ok", "next", { weight: 2 }),
      edge("ok", "send", "yes"),
      edge("ok", "redo", "no"),
      edge("send", "end"),
      edge("redo", "end"),
    ]
  )

/** A workflow of `count` nodes, some of them ifs and switches, with loops. */
function large(count: number): Graph {
  const nodes = Array.from({ length: count }, (_, i) =>
    node(
      `n${i}`,
      i % 7 === 3 ? "switch" : i % 3 === 1 ? "if" : "prompt",
      i % 7 === 3
        ? { outputs: ["a", "b", "c", "d"].map((id) => ({ id, label: id })) }
        : {}
    )
  )
  const edges = nodes.flatMap((entry, i) => {
    const outputs =
      entry.type === "switch"
        ? ["a", "b", "c", "d", "default"]
        : entry.type === "if"
          ? ["yes", "no"]
          : ["next"]

    return outputs.flatMap((output, j) => {
      const target = i % 11 === 10 && j === 0 ? i - 5 : i * 2 + j + 1

      return target < count
        ? [{ id: `${i}:${j}`, source: `n${i}`, target: `n${target}`, output }]
        : []
    })
  })

  return graphOf(nodes, edges)
}

describe("inserting a node", () => {
  it("puts it on a link, between the two, which keeps its own fields", () => {
    const graph = review()
    const added = insertAfter(
      graph,
      "draft",
      "next",
      createNode("prompt", { x: 0, y: 0 })
    )
    const { id } = added.nodes.at(-1)!
    expect(links(added)).toContain(`draft:next:${id}`)
    expect(links(added)).toContain(`${id}:next:ok`)
    expect(added.edges).toHaveLength(graph.edges.length + 1)
    expect(
      (writeGraph(added).edges as any[]).find((e) => e.target === id)
    ).toMatchObject({
      id: "draft-ok",
      weight: 2,
    })
  })

  it("makes room for it, and covers nothing", () => {
    const added = insertAfter(
      review(),
      "draft",
      "next",
      createNode("if", { x: 0, y: 0 })
    )
    const y = (id: string) => added.nodes.find((n) => n.id === id)!.position.y
    const { id } = added.nodes.at(-1)!
    expect(y(id)).toBeGreaterThan(y("draft") + NODE_HEIGHT)
    expect(y("ok")).toBeGreaterThan(y(id) + NODE_HEIGHT)
    expect(overlaps(added)).toEqual([])
    // An if goes on by its "yes" output.
    expect(edgeFrom(added, id, "yes")?.target).toBe("ok")
  })

  it("moves nothing when there is room already", () => {
    const graph = graphOf(
      [
        node("a", "prompt", { position: { x: 0, y: 0 } }),
        node("b", "prompt", { position: { x: 0, y: 600 } }),
      ],
      [edge("a", "b")]
    )
    const added = insertAfter(
      graph,
      "a",
      "next",
      createNode("prompt", { x: 0, y: 0 })
    )
    expect(added.nodes.slice(0, 2)).toEqual(graph.nodes)
    expect(added.nodes[2].position.x).toBe(0)
  })

  it("links it to a free output, and to nothing after", () => {
    const graph = graphOf([node("a", "if")])
    const added = insertAfter(graph, "a", "no", createNode("switch", { x: 0, y: 0 }))
    expect(links(added)).toEqual([`a:no:${added.nodes[1].id}`])
    expect(overlaps(added)).toEqual([])
  })

  it("goes in a loop without moving where it goes back to", () => {
    const graph = graphOf(
      [
        node("a", "prompt", { position: { x: 0, y: 0 } }),
        node("b", "prompt", { position: { x: 0, y: 192 } }),
      ],
      [edge("a", "b"), edge("b", "a")]
    )
    const added = insertAfter(
      graph,
      "b",
      "next",
      createNode("prompt", { x: 0, y: 0 })
    )
    const { id } = added.nodes.at(-1)!
    expect(links(added)).toEqual(["a:next:b", `b:next:${id}`, `${id}:next:a`].sort())
    expect(added.nodes[0].position).toEqual(graph.nodes[0].position)
    expect(overlaps(added)).toEqual([])
  })
})

describe("tidying up", () => {
  it("goes down, with the branches side by side under their if", () => {
    const graph = tidy(review())
    const [draft, ok, send, redo, end] = graph.nodes.map((n) => n.position)
    expect(draft.x).toBe(ok.x)
    expect(send.y).toBe(redo.y)
    expect(send.x + redo.x).toBe(2 * ok.x)
    expect(end.x).toBe(ok.x)
    expect([draft.y, ok.y, send.y, end.y]).toEqual(
      [draft.y, ok.y, send.y, end.y].sort((a, b) => a - b)
    )
  })

  it.each([5, 12, 50, 120])("covers no node with another, out of %i", (count) => {
    const graph = large(count)
    const heights = Object.fromEntries(
      graph.nodes.map(({ id }, i) => [id, 90 + ((i * 37) % 130)])
    )
    expect(overlaps(tidy(graph, heights), heights)).toEqual([])
  })

  it("leaves a way through for a link that goes past a row", () => {
    const graph = tidy(
      graphOf(
        [node("a", "if"), node("b"), node("c"), node("d")],
        [edge("a", "b", "yes"), edge("a", "d", "no"), edge("b", "c"), edge("c", "d")]
      )
    )
    const [a, b] = graph.nodes
    // From the "no" output straight down, past the right side of the others.
    expect(a.position.x + (nodeWidth(a) * 3) / 4).toBeGreaterThan(
      b.position.x + nodeWidth(b)
    )
  })

  it("sets apart what is not linked, and a start right above what it leads to", () => {
    const graph = tidy(
      graphOf(
        [node("a"), node("b"), node("c"), node("late"), node("alone")],
        [edge("a", "b"), edge("b", "c"), edge("late", "c")]
      )
    )
    const at = (id: string) => graph.nodes.find((n) => n.id === id)!.position
    expect(at("late").y).toBe(at("b").y)
    expect(at("alone").x).toBeGreaterThan(at("late").x)
    expect(overlaps(graph)).toEqual([])
  })

  it("is the same graph when there is nothing to move", () => {
    const graph = tidy(review())
    expect(tidy(graph)).toBe(graph)
    expect(Object.keys(layoutPositions(graph))).toHaveLength(5)
  })

  it("puts nodes received without position beside those that have one", () => {
    const graph = graphOf(
      [
        node("a", "prompt", { position: { x: 48, y: 0 } }),
        node("b"),
        node("c", "prompt", { position: { x: 48, y: 192 } }),
        node("d"),
      ],
      [edge("a", "b")]
    )
    const [a, b, c] = graph.nodes
    expect([a.position, c.position]).toEqual([
      { x: 48, y: 0 },
      { x: 48, y: 192 },
    ])
    expect(b.position.y).toBeGreaterThan(a.position.y)
    expect(overlaps(graph)).toEqual([])
  })
})

describe("copying nodes", () => {
  const mapping = {
    nodesField: "steps",
    edgesField: "links",
    nodeFields: { type: "kind", text: "body", status: "state" },
    edgeFields: { source: "from", target: "to" },
  }
  const item = {
    steps: [
      {
        "@id": "/steps/1",
        id: "a",
        kind: "prompt",
        body: "Hi",
        model: "x",
        state: "done",
      },
      { id: "b", kind: "if", body: "ok?", title: "mine" },
      { id: "c", kind: "prompt", body: "Bye" },
    ],
    links: [
      { id: "1", from: "a", to: "b", weight: 2 },
      { id: "2", from: "b", to: "c", output: "yes" },
    ],
  }

  it("keeps the links between them and the fields the view does not know", () => {
    const graph = readGraph(item, mapping)
    const { graph: pasted, ids } = pasteNodes(
      graph,
      copyNodes(graph, ["a", "b"], mapping)
    )
    const written = writeGraph(pasted, mapping) as typeof item
    expect(written.steps).toHaveLength(5)
    const [a, b] = written.steps.slice(3)
    expect(a).toEqual({
      id: ids[0],
      kind: "prompt",
      title: "",
      body: "Hi",
      model: "x",
      position: expect.anything(),
    })
    expect(b).toMatchObject({ id: ids[1], title: "mine" })
    expect(written.links.slice(2)).toEqual([
      expect.objectContaining({
        from: ids[0],
        to: ids[1],
        weight: 2,
        output: "next",
      }),
    ])
    expect(new Set(pasted.nodes.map((n) => n.id)).size).toBe(5)
    expect(new Set(pasted.edges.map((e) => e.id)).size).toBe(3)
    expect(overlaps(pasted)).toEqual([])
  })

  it("goes to a workflow that names its fields otherwise", () => {
    const copied = copyNodes(readGraph(item, mapping), ["a", "b"], mapping)
    const read = readClipboard(writeClipboard(copied))!
    const { graph } = pasteNodes(graphOf([node("z")]), read)
    const { nodes, edges } = writeGraph(graph) as any
    expect(nodes[1]).toEqual({
      id: expect.any(String),
      type: "prompt",
      title: "",
      text: "Hi",
      model: "x",
      position: expect.anything(),
    })
    expect(edges).toEqual([
      {
        id: expect.any(String),
        source: nodes[1].id,
        target: nodes[2].id,
        output: "next",
        weight: 2,
      },
    ])
  })

  it("centres them on a point, apart from what is there", () => {
    const copied = copyNodes(graphOf([node("a")]), ["a"])
    const at = { x: 1000, y: 1000 }
    const first = pasteNodes({ nodes: [], edges: [] }, copied, { at })
    const [{ position }] = first.graph.nodes
    expect(Math.abs(position.x + 120 - at.x)).toBeLessThanOrEqual(12)
    expect(Math.abs(position.y + NODE_HEIGHT / 2 - at.y)).toBeLessThanOrEqual(12)
    const second = pasteNodes(first.graph, copied, { at })
    expect(second.graph.nodes[1].position.y).toBe(position.y)
    expect(overlaps(second.graph)).toEqual([])
  })

  it("takes no other text for nodes", () => {
    for (const text of [
      undefined,
      "",
      "Hello",
      '{"nodes":[{"id":"a"}]}',
      "react-resource-view/workflow",
      '{"react-resource-view/workflow":1,"nodes":"x"}',
      '{"react-resource-view/workflow":1,"nodes":[null]}',
    ]) {
      expect(readClipboard(text)).toBeUndefined()
    }
  })
})

describe("several nodes at once", () => {
  it("moves them together, and removes them with their links", () => {
    const graph = review()
    const moved = moveNodes(graph, ["send", "redo"], { x: 24, y: -48 })
    expect(moved.nodes[2].position.x).toBe(graph.nodes[2].position.x + 24)
    expect(moved.nodes[3].position.y).toBe(graph.nodes[3].position.y - 48)
    expect(moved.nodes[0]).toBe(graph.nodes[0])
    expect(moveNodes(graph, ["send"], { x: 0, y: 0 })).toBe(graph)
    expect(links(removeNodes(graph, ["send", "end"]))).toEqual([
      "draft:next:ok",
      "ok:no:redo",
    ])
  })
})

describe("the steps", () => {
  const chain = () =>
    graphOf([node("a"), node("b"), node("c")], [edge("a", "b"), edge("b", "c")])

  it("moves a step up and down the ones around it", () => {
    expect(order(moveStep(chain(), "b", -1)!)).toEqual(["b", "a", "c"])
    expect(order(moveStep(chain(), "b", 1)!)).toEqual(["a", "c", "b"])
    expect(order(moveStep(chain(), "c", -1)!)).toEqual(["a", "c", "b"])
    expect(moveStep(chain(), "a", -1)).toBeUndefined()
    expect(moveStep(chain(), "c", 1)).toBeUndefined()
    const moved = moveStep(chain(), "b", -1)!
    expect(moved.edges).toHaveLength(2)
    expect(moved.nodes[1].position).toEqual(chain().nodes[0].position)
  })

  it("moves a step past an if, onto its first branch", () => {
    const moved = moveStep(review(), "draft", 1)!
    expect(links(moved)).toEqual([
      "draft:next:send",
      "ok:no:redo",
      "ok:yes:draft",
      "redo:next:end",
      "send:next:end",
    ])
    expect(links(moveStep(moved, "draft", -1)!)).toEqual(links(review()))
  })

  it("leaves two steps going round in circles as they are", () => {
    const graph = graphOf([node("a"), node("b")], [edge("a", "b"), edge("b", "a")])
    expect(moveStep(graph, "a", 1)).toBeUndefined()
    expect(moveStep(graph, "b", -1)).toBeUndefined()
  })

  it("duplicates a step right after it", () => {
    const { graph, id } = duplicateStep(chain(), "a")
    expect(links(graph)).toEqual([`${id}:next:b`, `a:next:${id}`, "b:next:c"].sort())
    expect(graph.nodes.at(-1)).toMatchObject({ id, text: "a" })
    expect(overlaps(graph)).toEqual([])
  })
})
