import createUniqId from "@/internal/id/createUniqId"
import {
  connect,
  edgeFrom,
  freeOffset,
  freePosition,
  Graph,
  GRID,
  GraphEdge,
  GraphNode,
  inputAnchor,
  NODE_HEIGHT,
  NodeHeights,
  nodeWidth,
  orderNodes,
  outputAnchor,
  outputsOf,
  placeUnder,
  readGraph,
  ROW_GAP,
  snapToGrid,
  WorkflowMapping,
  WorkflowPosition,
} from "@/views/workflow/workflowGraph"

/** The output a list of steps goes on by: the first one. */
export const mainOutput = (node: GraphNode) => outputsOf(node)[0]

const nodeOf = (graph: Graph, id: string) =>
  graph.nodes.find((node) => node.id === id)

/* -------------------------------------------------------------------------- */
/* Inserting                                                                  */
/* -------------------------------------------------------------------------- */

/**
 * Adds `node` after an output. A free output leads to it; one that already leads
 * somewhere has it in between, which goes on by its first output — and what is
 * under moves down as far as it takes.
 */
export function insertAfter(
  graph: Graph,
  source: string,
  output: string,
  node: GraphNode,
  heights: NodeHeights = {}
): Graph {
  const from = nodeOf(graph, source)
  if (!from) return graph
  const link = edgeFrom(graph, source, output)
  const target = link && nodeOf(graph, link.target)
  const height = heights[node.id] ?? NODE_HEIGHT
  const start = outputAnchor(from, output, heights[source]).y
  let nodes = graph.nodes
  let position = placeUnder(node, from, output, heights)

  if (target && target.position.y > from.position.y) {
    const missing = height + 2 * ROW_GAP - (target.position.y - start)
    const down = Math.max(0, Math.ceil(missing / GRID) * GRID)
    if (down > 0) {
      nodes = nodes.map((other) =>
        other.position.y >= target.position.y
          ? { ...other, position: { ...other.position, y: other.position.y + down } }
          : other
      )
    }
    const room = target.position.y + down - start
    // Over the node it leads to, when that one has no other way in.
    const alone = graph.edges.every(
      (edge) => edge === link || edge.target !== target.id
    )
    position = snapToGrid(node, {
      x: alone ? inputAnchor(target).x - nodeWidth(node) / 2 : position.x,
      y: start + Math.max(ROW_GAP, (room - height) / 2),
    })
  }

  const moved = { ...graph, nodes }
  const placed = { ...node, position: freePosition(moved, node, position, heights) }
  const added = connect(
    { ...moved, nodes: [...nodes, placed] },
    source,
    output,
    node.id
  )

  return target ? connect(added, node.id, mainOutput(node), target.id) : added
}

/* -------------------------------------------------------------------------- */
/* Copying                                                                    */
/* -------------------------------------------------------------------------- */

/** What marks a text as nodes copied from a workflow. */
const CLIPBOARD_KEY = "react-resource-view/workflow"

/**
 * What the item holds of a node or a link that the view does not know. Neither
 * what identifies it nor how it ran: a copy is another record, not run yet.
 */
function unknownFields(
  raw: Record<string, unknown> | undefined,
  known: (string | undefined)[]
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(raw ?? {}).filter(
      ([field]) => field !== "@id" && !known.includes(field)
    )
  )
}

/** Some nodes and the links between them, freed from the item they come from. */
export function copyNodes(
  graph: Graph,
  ids: string[],
  { nodeFields = {}, edgeFields = {} }: WorkflowMapping = {}
): Graph {
  const name = (field: keyof typeof nodeFields) => nodeFields[field] ?? field

  return {
    nodes: graph.nodes
      .filter((node) => ids.includes(node.id))
      .map((node) => ({
        ...node,
        raw: unknownFields(node.raw, [
          name("id"),
          name("type"),
          name("text"),
          name("position"),
          name("status"),
          // Not read on the other types: there, it is the application's.
          node.type === "prompt" ? name("title") : undefined,
          node.type === "switch" ? name("outputs") : undefined,
        ]),
      })),
    edges: graph.edges
      .filter((edge) => ids.includes(edge.source) && ids.includes(edge.target))
      .map((edge) => ({
        ...edge,
        raw: unknownFields(
          edge.raw,
          (["id", "source", "target", "output"] as const).map(
            (field) => edgeFields[field] ?? field
          )
        ),
      })),
  }
}

/** Copied nodes as a text, for the clipboard. */
export function writeClipboard(copied: Graph): string {
  return JSON.stringify({ [CLIPBOARD_KEY]: 1, ...copied })
}

/** The nodes a text holds, or nothing when it comes from elsewhere. */
export function readClipboard(text: string | undefined): Graph | undefined {
  if (!text?.includes(CLIPBOARD_KEY)) return undefined
  try {
    const parsed = JSON.parse(text)
    if (!parsed?.[CLIPBOARD_KEY]) return undefined
    // Read as an item would be: a text can hold anything.
    const { nodes, edges } = readGraph({ nodes: parsed.nodes, edges: parsed.edges })
    if (nodes.length === 0) return undefined
    const unwrap = <Entry extends GraphNode | GraphEdge>(entry: Entry): Entry => {
      const raw = entry.raw?.raw

      return {
        ...entry,
        raw: raw && typeof raw === "object" ? (raw as Entry["raw"]) : {},
      }
    }

    return { nodes: nodes.map(unwrap), edges: edges.map(unwrap) }
  } catch {
    return undefined
  }
}

/**
 * Adds copied nodes, with ids of their own: centred on `at`, or beside where
 * they were copied from — to the right of whatever is in the way.
 */
export function pasteNodes(
  graph: Graph,
  copied: Graph,
  { at, heights = {} }: { at?: WorkflowPosition; heights?: NodeHeights } = {}
): { graph: Graph; ids: string[] } {
  let offset = { x: 0, y: 0 }
  if (at && copied.nodes.length > 0) {
    const [first] = copied.nodes
    const left = Math.min(...copied.nodes.map(({ position }) => position.x))
    const top = Math.min(...copied.nodes.map(({ position }) => position.y))
    const right = Math.max(
      ...copied.nodes.map((node) => node.position.x + nodeWidth(node))
    )
    const bottom = Math.max(
      ...copied.nodes.map(
        (node) => node.position.y + (heights[node.id] ?? NODE_HEIGHT)
      )
    )
    const { x, y } = snapToGrid(first, {
      x: first.position.x + at.x - (left + right) / 2,
      y: first.position.y + at.y - (top + bottom) / 2,
    })
    offset = { x: x - first.position.x, y: y - first.position.y }
  }
  const { x, y } = freeOffset(graph, copied.nodes, offset, heights)
  const ids = new Map(copied.nodes.map((node) => [node.id, createUniqId()]))

  return {
    ids: [...ids.values()],
    graph: {
      nodes: [
        ...graph.nodes,
        ...copied.nodes.map((node) => ({
          ...node,
          id: ids.get(node.id)!,
          position: { x: node.position.x + x, y: node.position.y + y },
        })),
      ],
      edges: [
        ...graph.edges,
        ...copied.edges.map((edge) => ({
          ...edge,
          id: createUniqId(),
          source: ids.get(edge.source)!,
          target: ids.get(edge.target)!,
        })),
      ],
    },
  }
}

/* -------------------------------------------------------------------------- */
/* The list of steps                                                          */
/* -------------------------------------------------------------------------- */

/** A copy of a step right after it, on its first output. */
export function duplicateStep(
  graph: Graph,
  id: string,
  mapping?: WorkflowMapping
): { graph: Graph; id: string } {
  const [copy] = copyNodes(graph, [id], mapping).nodes
  if (!copy) return { graph, id }
  const node = { ...copy, id: createUniqId() }

  return {
    graph: insertAfter(graph, id, mainOutput(copy), node),
    id: node.id,
  }
}

/**
 * Trades the places of two steps, the first leading to the second: what led to
 * one leads to the other, which goes on to it by its first output.
 */
function swapSteps(graph: Graph, first: GraphNode, second: GraphNode): Graph {
  const next = edgeFrom(graph, second.id, mainOutput(second))
  const edges = graph.edges.flatMap((edge) => {
    if (edge === next) return [{ ...edge, target: first.id }]
    if (edge.source === first.id && edge.target === second.id) {
      return next ? [{ ...edge, target: next.target }] : []
    }
    if (edge.target === first.id && edge.source !== second.id) {
      return [{ ...edge, target: second.id }]
    }

    return [edge]
  })
  const inPlaceOf = (node: GraphNode, other: GraphNode) => ({
    ...node,
    position: {
      x: inputAnchor(other).x - nodeWidth(node) / 2,
      y: other.position.y,
    },
  })

  return connect(
    {
      nodes: graph.nodes.map((node) =>
        node.id === first.id
          ? inPlaceOf(first, second)
          : node.id === second.id
            ? inPlaceOf(second, first)
            : node
      ),
      edges,
    },
    second.id,
    mainOutput(second),
    first.id
  )
}

/**
 * Moves a step before the one leading to it, or after the one it goes on to by
 * its first output. Nothing when there is none — which is how to know whether
 * it can move.
 */
export function moveStep(graph: Graph, id: string, by: -1 | 1): Graph | undefined {
  const node = nodeOf(graph, id)
  if (!node) return undefined
  if (by === 1) {
    const next = edgeFrom(graph, id, mainOutput(node))?.target
    const other = next && next !== id ? nodeOf(graph, next) : undefined

    return other && leadsBackTo(graph, other, id)
      ? undefined
      : other && swapSteps(graph, node, other)
  }
  const ordered = orderNodes(graph).map((entry) => entry.id)
  const place = ordered.indexOf(id)
  // The closest one above; a link of a loop coming back up is not a place.
  const before = graph.edges
    .filter((edge) => edge.target === id)
    .map((edge) => ordered.indexOf(edge.source))
    .filter((index) => index < place)
    .sort((a, b) => b - a)[0]
  const other = before === undefined ? undefined : nodeOf(graph, ordered[before])

  return other && !leadsBackTo(graph, node, other.id)
    ? swapSteps(graph, other, node)
    : undefined
}

/** Two steps going round in circles have no other order. */
const leadsBackTo = (graph: Graph, node: GraphNode, id: string) =>
  edgeFrom(graph, node.id, mainOutput(node))?.target === id
