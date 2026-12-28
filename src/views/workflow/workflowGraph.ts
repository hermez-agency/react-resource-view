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
/** The space between two dots of the background, which nodes are aligned on. */
export const GRID = 24
const COLUMN_GAP = 2 * GRID
export const ROW_GAP = 3 * GRID

/** The height nodes are drawn at, by their id; {@link NODE_HEIGHT} without it. */
export type NodeHeights = Record<string, number>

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

/**
 * The closest position on the grid. The middle of a node goes on it rather than
 * its side: nodes of different widths are then in line, and so are their links.
 */
export function snapToGrid(
  node: Pick<GraphNode, "type" | "outputs">,
  { x, y }: WorkflowPosition
): WorkflowPosition {
  const half = nodeWidth(node) / 2

  return { x: toGrid(x + half) - half, y: toGrid(y) }
}

const toGrid = (value: number) => Math.round(value / GRID) * GRID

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
 * The graph an item holds. Its nodes are placed by {@link layoutPositions} when
 * none has a position, else those without one go where there is room for them; a
 * link to a node that does not exist is left out.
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

  if (unplaced.size === 0) return { nodes, edges }
  if (unplaced.size === nodes.length) return tidy({ nodes, edges })

  return placeMissing({ nodes, edges }, unplaced)
}

/** Places the nodes received without position among those that have one. */
function placeMissing(graph: Graph, missing: Set<string>): Graph {
  const placed: Graph = {
    nodes: graph.nodes.filter((node) => !missing.has(node.id)),
    edges: graph.edges,
  }
  for (const node of orderNodes(graph)) {
    if (!missing.has(node.id)) continue
    const above = graph.edges
      .filter((edge) => edge.target === node.id)
      .flatMap((edge) => {
        const source = placed.nodes.find((other) => other.id === edge.source)

        return source ? [{ source, output: edge.output }] : []
      })[0]
    const position = above
      ? placeUnder(node, above.source, above.output)
      : { x: 0, y: bottomOf(placed) }
    placed.nodes.push({ ...node, position: freePosition(placed, node, position) })
  }
  const positions = new Map(placed.nodes.map((node) => [node.id, node.position]))

  return {
    ...graph,
    nodes: graph.nodes.map((node) => ({
      ...node,
      position: positions.get(node.id)!,
    })),
  }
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
    // Led elsewhere, a link keeps what the application stored in it.
    edges: [...others, { id: createUniqId(), source, output, ...current, target }],
  }
}

/**
 * Adds a node. With `from`, it is placed under that node and linked to its
 * first free output; without a free one, only placed.
 */
export function addNode(
  graph: Graph,
  type: WorkflowNodeType,
  {
    at,
    from,
    heights = {},
  }: { at?: WorkflowPosition; from?: string; heights?: NodeHeights } = {}
): { graph: Graph; node: GraphNode } {
  const source = graph.nodes.find((node) => node.id === from)
  const output =
    source && outputsOf(source).find((id) => !edgeFrom(graph, source.id, id))
  const node = createNode(type, { x: 0, y: 0 })
  const wanted =
    source && output
      ? placeUnder(node, source, output, heights)
      : (at ?? { x: 0, y: bottomOf(graph, heights) })
  node.position = freePosition(graph, node, wanted, heights)
  const added = { ...graph, nodes: [...graph.nodes, node] }

  return {
    node,
    graph: source && output ? connect(added, source.id, output, node.id) : added,
  }
}

/** Under an output, on the grid: the branches of a node are side by side. */
export function placeUnder(
  node: GraphNode,
  source: GraphNode,
  output: string,
  heights: NodeHeights = {}
): WorkflowPosition {
  const outputs = outputsOf(source)
  const fromMiddle = Math.max(outputs.indexOf(output), 0) - (outputs.length - 1) / 2

  return snapToGrid(node, {
    x:
      inputAnchor(source).x +
      fromMiddle * (NODE_MIN_WIDTH + COLUMN_GAP) -
      nodeWidth(node) / 2,
    y: outputAnchor(source, output, heights[source.id]).y + ROW_GAP,
  })
}

/** Under the whole graph. */
function bottomOf(graph: Graph, heights: NodeHeights = {}): number {
  return graph.nodes.reduce(
    (y, node) =>
      Math.max(
        y,
        nextLine(node.position.y + (heights[node.id] ?? NODE_HEIGHT) + ROW_GAP)
      ),
    0
  )
}

const nextLine = (value: number) => Math.ceil(value / GRID) * GRID

/**
 * How far to the right `added` has to go for its nodes to cover none of the
 * graph's, once moved by `offset`.
 */
export function freeOffset(
  graph: Graph,
  added: GraphNode[],
  offset: WorkflowPosition,
  heights: NodeHeights = {}
): WorkflowPosition {
  const heightOf = (node: GraphNode) => heights[node.id] ?? NODE_HEIGHT
  let { x } = offset
  const { y } = offset
  for (;;) {
    let needed = 0
    for (const node of added) {
      const left = node.position.x + x
      const top = node.position.y + y
      for (const other of graph.nodes) {
        const right = other.position.x + nodeWidth(other)
        const covered =
          top < other.position.y + heightOf(other) &&
          top + heightOf(node) > other.position.y &&
          left < right &&
          left + nodeWidth(node) > other.position.x
        if (covered) needed = Math.max(needed, right + COLUMN_GAP - left)
      }
    }
    if (needed === 0) return { x, y }
    x += nextLine(needed)
  }
}

/** `position`, moved to the right until the node covers no other. */
export function freePosition(
  graph: Graph,
  node: GraphNode,
  position: WorkflowPosition,
  heights?: NodeHeights
): WorkflowPosition {
  const atOrigin = { ...node, position: { x: 0, y: 0 } }

  return freeOffset(graph, [atOrigin], position, heights)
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

/** Removes nodes, and the links they had. */
export function removeNodes(graph: Graph, ids: string[]): Graph {
  return {
    nodes: graph.nodes.filter((node) => !ids.includes(node.id)),
    edges: graph.edges.filter(
      (edge) => !ids.includes(edge.source) && !ids.includes(edge.target)
    ),
  }
}

/** Moves nodes together, keeping them where they are to one another. */
export function moveNodes(
  graph: Graph,
  ids: string[],
  { x, y }: WorkflowPosition
): Graph {
  if (x === 0 && y === 0) return graph

  return {
    ...graph,
    nodes: graph.nodes.map((node) =>
      ids.includes(node.id)
        ? { ...node, position: { x: node.position.x + x, y: node.position.y + y } }
        : node
    ),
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

/* -------------------------------------------------------------------------- */
/* Tidying up                                                                 */
/* -------------------------------------------------------------------------- */

/** The width kept free for a link that goes past a row. */
const LANE_WIDTH = GRID

/** What takes room in a row: a node, or a link on its way further down. */
interface Slot {
  width: number
  center: number
  /** What leads to it and what it leads to, `offset` being the output's place. */
  above: { slot: Slot; offset: number }[]
  below: { slot: Slot; offset: number }[]
}

const average = (values: number[]) =>
  values.reduce((sum, value) => sum + value, 0) / values.length

/**
 * The centers of a row, as close to the wished ones as the room each slot takes
 * allows, and in the same order: those too close are set side by side, around
 * the middle of where they wished to be.
 */
function spread(row: Slot[], wished: number[]): number[] {
  const offsets: number[] = []
  row.forEach((slot, index) => {
    const before = row[index - 1]
    offsets.push(
      before ? offsets[index - 1] + (before.width + slot.width) / 2 + COLUMN_GAP : 0
    )
  })
  const groups: { sum: number; count: number }[] = []
  wished.forEach((wish, index) => {
    let group = { sum: wish - offsets[index], count: 1 }
    for (let left = groups.at(-1); left; left = groups.at(-1)) {
      if (left.sum / left.count < group.sum / group.count) break
      groups.pop()
      group = { sum: left.sum + group.sum, count: left.count + group.count }
    }
    groups.push(group)
  })

  return groups
    .flatMap(({ sum, count }) => Array<number>(count).fill(sum / count))
    .map((start, index) => start + offsets[index])
}

/** The nodes linked to one another, directly or not, in the order given. */
function linkedParts(graph: Graph, ordered: GraphNode[]): GraphNode[][] {
  const neighbours = new Map<string, string[]>(ordered.map(({ id }) => [id, []]))
  for (const { source, target } of graph.edges) {
    neighbours.get(source)!.push(target)
    neighbours.get(target)!.push(source)
  }
  const partOf = new Map<string, number>()
  const parts: GraphNode[][] = []
  for (const node of ordered) {
    if (partOf.has(node.id)) continue
    const queue = [node.id]
    partOf.set(node.id, parts.length)
    while (queue.length > 0) {
      for (const id of neighbours.get(queue.pop()!)!) {
        if (partOf.has(id)) continue
        partOf.set(id, parts.length)
        queue.push(id)
      }
    }
    parts.push([])
  }
  for (const node of ordered) parts[partOf.get(node.id)!].push(node)

  return parts
}

/**
 * Positions from top to bottom, one row per step away from a start: branches
 * side by side, each node under what leads to it and over what it leads to as
 * far as its neighbours leave it room, and a way left through the rows for the
 * links that go past them. Nodes linked to nothing in common are side by side.
 */
export function layoutPositions(
  graph: Graph,
  heights: NodeHeights = {}
): Record<string, WorkflowPosition> {
  const ordered = orderNodes(graph)
  const positions: Record<string, WorkflowPosition> = {}
  let left = 0
  for (const part of linkedParts(graph, ordered)) {
    const placed = layoutPart(graph, part, heights)
    const start = Math.min(...placed.map(({ x }) => x))
    // The middle of the nodes stays on the grid, whatever their width.
    const shift = left - Math.floor(start / GRID) * GRID
    let right = 0
    placed.forEach(({ x, y }, index) => {
      positions[part[index].id] = { x: x + shift, y }
      right = Math.max(right, x + shift + nodeWidth(part[index]))
    })
    left = nextLine(right + COLUMN_GAP)
  }

  return positions
}

/** The positions of `nodes`, which are linked to one another. */
function layoutPart(
  graph: Graph,
  nodes: GraphNode[],
  heights: NodeHeights
): WorkflowPosition[] {
  const rank = new Map(nodes.map((node, index) => [node.id, index]))
  // The links of a loop going back up are left out.
  const links = graph.edges.filter(
    (edge) =>
      rank.has(edge.source) && rank.get(edge.source)! < rank.get(edge.target)!
  )
  const depth = new Map<string, number>()
  for (const { id } of nodes) {
    const above = links.filter((edge) => edge.target === id)
    depth.set(id, Math.max(0, ...above.map((edge) => depth.get(edge.source)! + 1)))
  }
  // A start leading only to a later step is right above it, not at the top.
  for (const { id } of nodes) {
    const below = links.filter((edge) => edge.source === id)
    if (below.length === 0 || links.some((edge) => edge.target === id)) continue
    depth.set(id, Math.min(...below.map((edge) => depth.get(edge.target)!)) - 1)
  }

  const rows: Slot[][] = []
  const addSlot = (row: number, width: number) => {
    const slot: Slot = { width, center: 0, above: [], below: [] }
    ;(rows[row] ??= []).push(slot)

    return slot
  }
  const slots = new Map(
    nodes.map((node) => [node.id, addSlot(depth.get(node.id)!, nodeWidth(node))])
  )
  for (const { source, target, output } of links) {
    const node = nodes[rank.get(source)!]
    let slot = slots.get(source)!
    let offset = outputAnchor(node, output).x - node.position.x - nodeWidth(node) / 2
    const join = (next: Slot) => {
      slot.below.push({ slot: next, offset })
      next.above.push({ slot, offset })
      slot = next
      offset = 0
    }
    for (let row = depth.get(source)! + 1; row < depth.get(target)!; row++) {
      join(addSlot(row, LANE_WIDTH))
    }
    join(slots.get(target)!)
  }

  const place = (row: Slot[], wish: (slot: Slot) => number) =>
    spread(row, row.map(wish)).forEach((center, index) => {
      row[index].center = center
    })
  const underAbove = ({ above, center }: Slot) =>
    above.length > 0
      ? average(above.map(({ slot, offset }) => slot.center + offset))
      : center
  const overBelow = ({ below, center }: Slot) =>
    below.length > 0
      ? average(below.map(({ slot, offset }) => slot.center - offset))
      : center
  // Down to decide the order of each row, then up and down for each node to be
  // in the middle of its branches, and the branches under it.
  for (const row of rows) {
    const wishes = new Map(row.map((slot) => [slot, underAbove(slot)]))
    row.sort((a, b) => wishes.get(a)! - wishes.get(b)!)
    place(row, (slot) => wishes.get(slot)!)
  }
  for (let sweep = 0; sweep < 4; sweep++) {
    for (const row of [...rows].reverse()) place(row, overBelow)
    if (sweep < 3) for (const row of rows) place(row, underAbove)
  }

  const tops: number[] = []
  rows.forEach((_, row) => {
    const before = nodes.filter((node) => depth.get(node.id) === row - 1)
    const height = Math.max(
      ...before.map((node) => heights[node.id] ?? NODE_HEIGHT),
      0
    )
    tops.push(row === 0 ? 0 : nextLine(tops[row - 1] + height + ROW_GAP))
  })

  return nodes.map((node) => ({
    x: toGrid(slots.get(node.id)!.center) - nodeWidth(node) / 2,
    y: tops[depth.get(node.id)!],
  }))
}

/** The graph with its nodes placed by {@link layoutPositions}. */
export function tidy(graph: Graph, heights?: NodeHeights): Graph {
  const positions = layoutPositions(graph, heights)
  const settled = graph.nodes.every(
    ({ id, position }) =>
      position.x === positions[id].x && position.y === positions[id].y
  )

  return settled
    ? graph
    : {
        ...graph,
        nodes: graph.nodes.map((node) => ({
          ...node,
          position: positions[node.id],
        })),
      }
}
