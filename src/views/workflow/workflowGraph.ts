import createUniqId from "@/internal/id/createUniqId"

/** The three kinds of nodes a workflow is made of. */
export type WorkflowNodeType = "prompt" | "if" | "switch"

/** Where a node stands in an execution, shown on it by `workflowView()`. */
export type WorkflowNodeStatus =
  "pending" | "running" | "done" | "failed" | "skipped"

/** A named output of a switch. */
export interface WorkflowOutput {
  id: string
  label: string
}

export interface WorkflowPosition {
  x: number
  y: number
}

/** A node, as `workflowView()` writes it into the item. */
export interface WorkflowNode {
  id: string
  type: WorkflowNodeType
  /** The title of a prompt. */
  title?: string
  /** The text of a prompt, the condition of an if, the question of a switch. */
  text: string
  /** The named outputs of a switch; its `"default"` output is implicit. */
  outputs?: WorkflowOutput[]
  position?: WorkflowPosition
  /** Set by the application that runs the workflow; never edited by the view. */
  status?: WorkflowNodeStatus
}

/** A link, from one output of a node to another node. */
export interface WorkflowEdge {
  id: string
  source: string
  target: string
  /** `"next"` of a prompt, `"yes"` or `"no"` of an if, an output of a switch. */
  output?: string
}

/**
 * A node handed to the application: every field the item holds for it, under the
 * names it has there and with the changes not saved yet.
 */
export type WorkflowNodeData = Record<string, unknown> & {
  id: string
  type: WorkflowNodeType
}

/** The names under which a node is stored, when the API spells them its way. */
export type WorkflowNodeFields = Partial<
  Record<
    "id" | "type" | "title" | "text" | "outputs" | "position" | "status",
    string
  >
>

/** The names under which a link is stored. */
export type WorkflowEdgeFields = Partial<
  Record<"id" | "source" | "target" | "output", string>
>

/** Where the graph lives in the item. */
export interface WorkflowMapping {
  nodesField?: string
  edgesField?: string
  nodeFields?: WorkflowNodeFields
  edgeFields?: WorkflowEdgeFields
}

/** A node on screen: always placed, and keeping what was read, to write it back. */
export interface GraphNode extends Omit<WorkflowNode, "position" | "status"> {
  position: WorkflowPosition
  raw?: Record<string, unknown>
}

export interface GraphEdge extends Required<WorkflowEdge> {
  raw?: Record<string, unknown>
}

export interface Graph {
  nodes: GraphNode[]
  edges: GraphEdge[]
}

export const NEXT_OUTPUT = "next"
export const DEFAULT_OUTPUT = "default"

/** The height a node is counted for until it is drawn, then measured. */
export const NODE_HEIGHT = 112
const NODE_MIN_WIDTH = 240
const OUTPUT_WIDTH = 76
const COLUMN_GAP = 40
const ROW_GAP = 72

/** The outputs of a node, in the order they are drawn. */
export function outputsOf(node: Pick<GraphNode, "type" | "outputs">): string[] {
  if (node.type === "if") return ["yes", "no"]
  if (node.type === "switch") {
    return [...(node.outputs ?? []).map((output) => output.id), DEFAULT_OUTPUT]
  }

  return [NEXT_OUTPUT]
}

export function nodeWidth(node: Pick<GraphNode, "type" | "outputs">): number {
  return Math.max(NODE_MIN_WIDTH, outputsOf(node).length * OUTPUT_WIDTH)
}

/** Where a link leaves a node: along its bottom edge, one slot per output. */
export function outputAnchor(
  node: GraphNode,
  output: string,
  height = NODE_HEIGHT
): WorkflowPosition {
  const outputs = outputsOf(node)
  const index = Math.max(outputs.indexOf(output), 0)

  return {
    x: node.position.x + (nodeWidth(node) * (index + 0.5)) / outputs.length,
    y: node.position.y + height,
  }
}

export function inputAnchor(node: GraphNode): WorkflowPosition {
  return { x: node.position.x + nodeWidth(node) / 2, y: node.position.y }
}

/* -------------------------------------------------------------------------- */
/* Reading and writing the item                                               */
/* -------------------------------------------------------------------------- */

const NODE_FIELDS: Required<WorkflowNodeFields> = {
  id: "id",
  type: "type",
  title: "title",
  text: "text",
  outputs: "outputs",
  position: "position",
  status: "status",
}

const EDGE_FIELDS: Required<WorkflowEdgeFields> = {
  id: "id",
  source: "source",
  target: "target",
  output: "output",
}

const STATUSES: WorkflowNodeStatus[] = [
  "pending",
  "running",
  "done",
  "failed",
  "skipped",
]

function records(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value)
    ? value.filter((entry) => !!entry && typeof entry === "object")
    : []
}

const textOf = (value: unknown) =>
  value === undefined || value === null ? "" : String(value)

function positionOf(value: unknown): WorkflowPosition | undefined {
  const { x, y } = (value ?? {}) as Partial<WorkflowPosition>

  return Number.isFinite(x) && Number.isFinite(y)
    ? { x: x as number, y: y as number }
    : undefined
}

/**
 * The graph an item holds. A node without position is placed by
 * {@link layoutPositions}; a link to a node that does not exist is left out.
 */
export function readGraph(item: unknown, mapping: WorkflowMapping = {}): Graph {
  const data = (item ?? {}) as Record<string, unknown>
  const nodeFields = { ...NODE_FIELDS, ...mapping.nodeFields }
  const edgeFields = { ...EDGE_FIELDS, ...mapping.edgeFields }
  const unplaced = new Set<string>()

  const nodes: GraphNode[] = records(data[mapping.nodesField ?? "nodes"]).map(
    (raw) => {
      const id = textOf(raw[nodeFields.id]) || createUniqId()
      const type = raw[nodeFields.type]
      const position = positionOf(raw[nodeFields.position])
      if (!position) unplaced.add(id)

      return {
        id,
        type: type === "if" || type === "switch" ? type : "prompt",
        title: textOf(raw[nodeFields.title]),
        text: textOf(raw[nodeFields.text]),
        outputs: records(raw[nodeFields.outputs]).map((output) => ({
          id: textOf(output.id),
          label: textOf(output.label),
        })),
        position: position ?? { x: 0, y: 0 },
        raw,
      }
    }
  )

  const known = new Set(nodes.map((node) => node.id))
  const edges: GraphEdge[] = records(data[mapping.edgesField ?? "edges"])
    .map((raw) => {
      const source = textOf(raw[edgeFields.source])
      const node = nodes.find((candidate) => candidate.id === source)

      return {
        id: textOf(raw[edgeFields.id]) || createUniqId(),
        source,
        target: textOf(raw[edgeFields.target]),
        output:
          textOf(raw[edgeFields.output]) ||
          (node ? outputsOf(node)[0] : NEXT_OUTPUT),
        raw,
      }
    })
    .filter((edge) => known.has(edge.source) && known.has(edge.target))

  if (unplaced.size > 0) {
    const positions = layoutPositions({ nodes, edges })
    for (const node of nodes) {
      if (unplaced.has(node.id)) node.position = positions[node.id]
    }
  }

  return { nodes, edges }
}

/** The statuses the item carries, by node. */
export function readStatuses(
  item: unknown,
  mapping: WorkflowMapping = {}
): Record<string, WorkflowNodeStatus> {
  const data = (item ?? {}) as Record<string, unknown>
  const nodeFields = { ...NODE_FIELDS, ...mapping.nodeFields }

  return Object.fromEntries(
    records(data[mapping.nodesField ?? "nodes"]).flatMap((raw) => {
      const status = raw[nodeFields.status] as WorkflowNodeStatus

      return STATUSES.includes(status) ? [[textOf(raw[nodeFields.id]), status]] : []
    })
  )
}

/** A node as the item holds it: what the view does not know is kept. */
function writeNode(
  node: GraphNode,
  mapping: WorkflowMapping,
  status?: WorkflowNodeStatus
): Record<string, unknown> {
  const nodeFields = { ...NODE_FIELDS, ...mapping.nodeFields }
  const written: Record<string, unknown> = {
    ...node.raw,
    [nodeFields.id]: node.id,
    [nodeFields.type]: node.type,
    [nodeFields.text]: node.text,
    [nodeFields.position]: node.position,
  }
  if (node.type === "prompt") written[nodeFields.title] = node.title ?? ""
  if (node.type === "switch") written[nodeFields.outputs] = node.outputs ?? []
  if (status) written[nodeFields.status] = status

  return written
}

/** The node the application's own components are given. */
export function nodeData(
  node: GraphNode,
  mapping: WorkflowMapping = {},
  status?: WorkflowNodeStatus
): WorkflowNodeData {
  return { ...writeNode(node, mapping, status), id: node.id, type: node.type }
}

/**
 * The two fields of the item, ready to be saved: what each node and link held
 * that the view does not know is kept, the statuses included.
 */
export function writeGraph(
  graph: Graph,
  mapping: WorkflowMapping = {},
  statuses: Record<string, WorkflowNodeStatus> = {}
): Record<string, unknown> {
  const edgeFields = { ...EDGE_FIELDS, ...mapping.edgeFields }

  return {
    [mapping.nodesField ?? "nodes"]: graph.nodes.map((node) =>
      writeNode(node, mapping, statuses[node.id])
    ),
    [mapping.edgesField ?? "edges"]: graph.edges.map((edge) => ({
      ...edge.raw,
      [edgeFields.id]: edge.id,
      [edgeFields.source]: edge.source,
      [edgeFields.target]: edge.target,
      [edgeFields.output]: edge.output,
    })),
  }
}

/* -------------------------------------------------------------------------- */
/* Editing                                                                    */
/* -------------------------------------------------------------------------- */

export function createNode(
  type: WorkflowNodeType,
  position: WorkflowPosition
): GraphNode {
  return {
    id: createUniqId(),
    type,
    title: "",
    text: "",
    outputs: type === "switch" ? [{ id: createUniqId(), label: "" }] : [],
    position,
  }
}

/** The link leaving `output` of `source`, if any. */
export function edgeFrom(
  graph: Graph,
  source: string,
  output: string
): GraphEdge | undefined {
  return graph.edges.find((edge) => edge.source === source && edge.output === output)
}

/** Links an output to a node — an output leads to one node at most. */
export function connect(
  graph: Graph,
  source: string,
  output: string,
  target: string | undefined
): Graph {
  const current = edgeFrom(graph, source, output)
  if (current?.target === target) return graph
  const others = graph.edges.filter((edge) => edge !== current)
  if (!target) return { ...graph, edges: others }

  return {
    ...graph,
    edges: [
      ...others,
      { id: current?.id ?? createUniqId(), source, output, target },
    ],
  }
}

/**
 * Adds a node. With `from`, it is placed under that node and linked to its
 * first free output; without a free one, only placed.
 */
export function addNode(
  graph: Graph,
  type: WorkflowNodeType,
  { at, from }: { at?: WorkflowPosition; from?: string } = {}
): { graph: Graph; node: GraphNode } {
  const source = graph.nodes.find((node) => node.id === from)
  const output =
    source && outputsOf(source).find((id) => !edgeFrom(graph, source.id, id))
  const lowest = graph.nodes.reduce(
    (y, node) => Math.max(y, node.position.y + NODE_HEIGHT + ROW_GAP),
    0
  )
  const wanted =
    source && output
      ? {
          x: outputAnchor(source, output).x - NODE_MIN_WIDTH / 2,
          y: source.position.y + NODE_HEIGHT + ROW_GAP,
        }
      : (at ?? { x: 0, y: lowest })
  const node = createNode(type, freePosition(graph, wanted))
  const added = { ...graph, nodes: [...graph.nodes, node] }

  return {
    node,
    graph: source && output ? connect(added, source.id, output, node.id) : added,
  }
}

/** `position`, moved to the right until it covers no node. */
function freePosition(graph: Graph, position: WorkflowPosition): WorkflowPosition {
  let { x } = position
  const { y } = position
  for (;;) {
    const covered = graph.nodes.find(
      (node) =>
        Math.abs(node.position.y - y) < NODE_HEIGHT &&
        x < node.position.x + nodeWidth(node) &&
        x + NODE_MIN_WIDTH > node.position.x
    )
    if (!covered) return { x, y }
    x = covered.position.x + nodeWidth(covered) + COLUMN_GAP
  }
}

/** Changes a node; the links of the outputs it no longer has go with them. */
export function updateNode(
  graph: Graph,
  id: string,
  patch: Partial<GraphNode>
): Graph {
  const nodes = graph.nodes.map((node) =>
    node.id === id ? { ...node, ...patch } : node
  )
  const node = nodes.find((candidate) => candidate.id === id)
  if (!node || !patch.outputs) return { ...graph, nodes }
  const outputs = outputsOf(node)

  return {
    nodes,
    edges: graph.edges.filter(
      (edge) => edge.source !== id || outputs.includes(edge.output)
    ),
  }
}

export function removeNode(graph: Graph, id: string): Graph {
  return {
    nodes: graph.nodes.filter((node) => node.id !== id),
    edges: graph.edges.filter((edge) => edge.source !== id && edge.target !== id),
  }
}

/* -------------------------------------------------------------------------- */
/* Reading the shape                                                          */
/* -------------------------------------------------------------------------- */

/** Whether `to` can be reached by following the links out of `from`. */
function reaches(graph: Graph, from: string, to: string): boolean {
  const seen = new Set<string>()
  const queue = [from]
  while (queue.length > 0) {
    const current = queue.pop()!
    for (const edge of graph.edges) {
      if (edge.source !== current || seen.has(edge.target)) continue
      if (edge.target === to) return true
      seen.add(edge.target)
      queue.push(edge.target)
    }
  }

  return false
}

export interface GraphProblems {
  /** Nodes linked to nothing, in a workflow of several. */
  isolated: string[]
  /** The outputs of an if or a switch that lead nowhere. */
  unconnected: { node: string; output: string }[]
  /** The nodes a loop goes through. */
  loop: string[]
  /** Several nodes nothing leads to. */
  starts: string[]
}

/** What is worth saying about a graph, none of which prevents saving it. */
export function diagnose(graph: Graph): GraphProblems {
  const targets = new Set(graph.edges.map((edge) => edge.target))
  const sources = new Set(graph.edges.map((edge) => edge.source))
  const isolated =
    graph.nodes.length > 1
      ? graph.nodes
          .filter((node) => !targets.has(node.id) && !sources.has(node.id))
          .map((node) => node.id)
      : []
  const starts = graph.nodes
    .filter((node) => !targets.has(node.id) && !isolated.includes(node.id))
    .map((node) => node.id)

  return {
    isolated,
    // A prompt without a next step is where the workflow ends.
    unconnected: graph.nodes
      .filter((node) => node.type !== "prompt" && !isolated.includes(node.id))
      .flatMap((node) =>
        outputsOf(node)
          .filter((output) => !edgeFrom(graph, node.id, output))
          .map((output) => ({ node: node.id, output }))
      ),
    loop: graph.nodes
      .filter((node) => reaches(graph, node.id, node.id))
      .map((node) => node.id),
    starts: starts.length > 1 ? starts : [],
  }
}

/**
 * The nodes in the order they are reached: each after every node leading to it
 * — loops aside — and otherwise in the order of the outputs.
 */
export function orderNodes(graph: Graph): GraphNode[] {
  const byId = new Map(graph.nodes.map((node) => [node.id, node]))
  const visited = new Set<string>()
  const finished: GraphNode[] = []

  const visit = (node: GraphNode) => {
    if (visited.has(node.id)) return
    visited.add(node.id)
    // Last output first: the order is reversed below.
    for (const output of [...outputsOf(node)].reverse()) {
      const edge = edgeFrom(graph, node.id, output)
      const target = edge && byId.get(edge.target)
      if (target) visit(target)
    }
    finished.push(node)
  }

  const targets = new Set(graph.edges.map((edge) => edge.target))
  const starts = graph.nodes.filter((node) => !targets.has(node.id))
  // The starts, then whatever a loop keeps out of their reach.
  for (const node of [...starts].reverse()) visit(node)
  for (const node of [...graph.nodes].reverse()) visit(node)

  return finished.reverse()
}

/**
 * Positions from top to bottom, one row per step away from a start, each node
 * under the outputs leading to it as far as its neighbours leave it room.
 */
export function layoutPositions(graph: Graph): Record<string, WorkflowPosition> {
  const ordered = orderNodes(graph)
  const rank = new Map(ordered.map((node, index) => [node.id, index]))
  const depth = new Map<string, number>()
  const placed = new Map<string, GraphNode>()
  /** The links coming from above: those of a loop going back up are left out. */
  const arriving = (node: GraphNode) =>
    graph.edges.filter(
      (edge) =>
        edge.target === node.id && rank.get(edge.source)! < rank.get(node.id)!
    )
  const rows: GraphNode[][] = []
  for (const node of ordered) {
    const row = Math.max(
      0,
      ...arriving(node).map((edge) => (depth.get(edge.source) ?? 0) + 1)
    )
    depth.set(node.id, row)
    ;(rows[row] ??= []).push(node)
  }

  rows.forEach((row, index) => {
    const wished = row
      .map((node) => {
        const above = arriving(node).map(
          (edge) => outputAnchor(placed.get(edge.source)!, edge.output).x
        )
        const middle = above.reduce((sum, x) => sum + x, 0) / (above.length || 1)

        return { node, x: middle - nodeWidth(node) / 2 }
      })
      .sort((a, b) => a.x - b.x)

    // Neighbours too close to one another are set side by side, around the
    // middle of where they wished to be.
    const groups: { nodes: GraphNode[]; x: number; width: number }[] = []
    for (const { node, x } of wished) {
      let group = { nodes: [node], x, width: nodeWidth(node) }
      for (let left = groups.at(-1); left; left = groups.at(-1)) {
        const room = left.width + COLUMN_GAP
        if (left.x + room <= group.x) break
        groups.pop()
        const [many, few] = [left.nodes.length, group.nodes.length]
        group = {
          nodes: [...left.nodes, ...group.nodes],
          x: (left.x * many + (group.x - room) * few) / (many + few),
          width: room + group.width,
        }
      }
      groups.push(group)
    }
    for (const group of groups) {
      let { x } = group
      for (const node of group.nodes) {
        const y = index * (NODE_HEIGHT + ROW_GAP)
        placed.set(node.id, { ...node, position: { x: Math.round(x), y } })
        x += nodeWidth(node) + COLUMN_GAP
      }
    }
  })

  const start = Math.min(...[...placed.values()].map((node) => node.position.x))

  return Object.fromEntries(
    [...placed.values()].map(({ id, position }) => [
      id,
      { x: position.x - start, y: position.y },
    ])
  )
}
