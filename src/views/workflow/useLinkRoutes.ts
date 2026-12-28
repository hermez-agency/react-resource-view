import { useMemo, useRef } from "react"
import {
  GraphEdge,
  GraphNode,
  inputAnchor,
  NodeHeights,
  outputAnchor,
  outputsOf,
  WorkflowPosition,
} from "@/views/workflow/workflowGraph"
import { middleOf, roundedPath, routeLink } from "@/views/workflow/workflowLinks"
import { boxOf } from "@/views/workflow/useViewport"

/** The corners of a link that goes straight to its node, its ends included. */
const DIRECT = 4

export interface LinkRoute {
  path: string
  /** Where a node is inserted in it. */
  middle: WorkflowPosition
  end: WorkflowPosition
}

type Routes = Record<string, LinkRoute>

function routesOf(
  edges: GraphEdge[],
  nodes: GraphNode[],
  heights: NodeHeights
): Routes {
  const byId = new Map(nodes.map((node) => [node.id, node]))
  const boxes = nodes.map((node) => boxOf(node, heights))
  const ways = edges.flatMap((edge) => {
    const source = byId.get(edge.source)
    const target = byId.get(edge.target)
    if (!source || !target) return []
    const from = outputAnchor(source, edge.output, heights[source.id])
    const end = inputAnchor(target)
    // The links of a node turning the same way do not share one line.
    const outputs = outputsOf(source)
    const index = outputs.indexOf(edge.output)
    const lane =
      (end.x < from.x ? index : outputs.length - 1 - index) -
      (outputs.length - 1) / 2
    const route = (others?: WorkflowPosition[][]) =>
      routeLink(from, end, boxes, lane, others)

    return [{ id: edge.id, end, route, points: route() }]
  })
  // Those that go around the nodes choose their side once the others are known.
  for (const way of ways) {
    if (way.points.length <= DIRECT) continue
    way.points = way.route(
      ways.filter((other) => other !== way).map((other) => other.points)
    )
  }

  return Object.fromEntries(
    ways.map(({ id, end, points }) => [
      id,
      { path: roundedPath(points), middle: middleOf(points), end },
    ])
  )
}

/**
 * The way each link takes, by its id. Going around every node costs: the ways
 * are looked for again only when a node or a link moved, not when a text
 * changed, and while nodes are dragged only for their own links.
 */
export function useLinkRoutes(
  edges: GraphEdge[],
  /** The nodes where they are, those being dragged where they were. */
  resting: GraphNode[],
  /** The same ones, those being dragged under the pointer. */
  nodes: GraphNode[],
  dragged: string[] | undefined,
  heights: NodeHeights
): Routes {
  const known = useRef<{ key: string; routes: Routes }>(undefined)
  const key = JSON.stringify([
    resting.map((node) => [
      node.id,
      node.position.x,
      node.position.y,
      outputsOf(node),
      heights[node.id],
    ]),
    edges.map((edge) => [edge.id, edge.source, edge.output, edge.target]),
  ])
  if (known.current?.key !== key) {
    known.current = { key, routes: routesOf(edges, resting, heights) }
  }
  const { routes } = known.current

  return useMemo(() => {
    if (!dragged) return routes
    const moved = edges.filter(
      (edge) => dragged.includes(edge.source) || dragged.includes(edge.target)
    )

    return { ...routes, ...routesOf(moved, nodes, heights) }
  }, [routes, edges, nodes, dragged, heights])
}
