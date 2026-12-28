import type {
  Graph,
  WorkflowNodeStatus,
  WorkflowPosition,
} from "@/views/workflow/workflowGraph"

/* -------------------------------------------------------------------------- */
/* What an execution says of the links                                        */
/* -------------------------------------------------------------------------- */

/**
 * What became of a link in an execution: `"taken"`, `"active"` when it leads to
 * the node being run, `"ignored"` when another branch was chosen.
 */
export type LinkState = "taken" | "active" | "ignored"

/**
 * The state of each link, by its id. A link the statuses say nothing sure about
 * has none: two branches ending on the same node, for one, do not tell which was
 * followed.
 */
export function linkStates(
  graph: Graph,
  statuses: Record<string, WorkflowNodeStatus>
): Record<string, LinkState | undefined> {
  const states: Record<string, LinkState | undefined> = {}
  const reached = (id: string) =>
    ["running", "done", "failed"].includes(statuses[id])

  for (const node of graph.nodes) {
    const leaving = graph.edges.filter((edge) => edge.source === node.id)
    const status = statuses[node.id]
    if (status === "skipped") {
      for (const edge of leaving) states[edge.id] = "ignored"
    }
    if (status !== "done") continue

    // A node goes out by one output. Of several whose node was reached, it is
    // the one leading to a node nothing else can have led to.
    const candidates = leaving.filter((edge) => reached(edge.target))
    const certain = candidates.filter(
      (edge) =>
        !graph.edges.some(
          (other) =>
            other !== edge &&
            other.target === edge.target &&
            statuses[other.source] === "done"
        )
    )
    const [taken] =
      candidates.length === 1 ? candidates : certain.length === 1 ? certain : []

    for (const edge of leaving) {
      if (edge === taken) {
        states[edge.id] = statuses[edge.target] === "running" ? "active" : "taken"
      } else if (taken || statuses[edge.target] === "skipped") {
        states[edge.id] = "ignored"
      }
    }
  }

  return states
}

/* -------------------------------------------------------------------------- */
/* Their line                                                                 */
/* -------------------------------------------------------------------------- */

export interface Box {
  left: number
  top: number
  right: number
  bottom: number
}

/** How far a link goes straight down before turning, past the output's label. */
const LEAVE = 28
/** What is left to the arrow above the node it leads to. */
const ARRIVE = 20
/** The space kept between a link and the nodes it goes around. */
const CLEARANCE = 20
const LANE = 8
/** How much further a link goes around rather than cut another. */
const CUT_COST = 200
const RADIUS = 10

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max)

function crosses(a: WorkflowPosition, b: WorkflowPosition, box: Box): boolean {
  return (
    Math.max(a.x, b.x) > box.left - 6 &&
    Math.min(a.x, b.x) < box.right + 6 &&
    Math.max(a.y, b.y) > box.top &&
    Math.min(a.y, b.y) < box.bottom
  )
}

function crossings(points: WorkflowPosition[], boxes: Box[]): number {
  let count = 0
  for (let index = 1; index < points.length; index++) {
    for (const box of boxes) {
      if (crosses(points[index - 1], points[index], box)) count++
    }
  }

  return count
}

/** How many times two lines, drawn along the axes, cut one another. */
function cuts(a: WorkflowPosition[], b: WorkflowPosition[]): number {
  const within = (value: number, one: number, other: number) =>
    value > Math.min(one, other) && value < Math.max(one, other)
  let count = 0
  for (let i = 1; i < a.length; i++) {
    for (let j = 1; j < b.length; j++) {
      const [flat, upright] =
        a[i - 1].y === a[i].y
          ? [a.slice(i - 1, i + 1), b.slice(j - 1, j + 1)]
          : [b.slice(j - 1, j + 1), a.slice(i - 1, i + 1)]
      if (
        within(upright[0].x, flat[0].x, flat[1].x) &&
        within(flat[0].y, upright[0].y, upright[1].y)
      )
        count++
    }
  }

  return count
}

function cost(points: WorkflowPosition[], boxes: Box[]): number {
  const length = points
    .slice(1)
    .reduce(
      (total, point, index) =>
        total +
        Math.abs(point.x - points[index].x) +
        Math.abs(point.y - points[index].y),
      0
    )

  return crossings(points, boxes) * 10_000 + length
}

/**
 * The corners of a link from an output down to a node: down, across and down
 * again where nothing is in the way, else around the nodes — which is also how
 * a loop goes back up. `lane` keeps apart the links leaving the same node, and
 * a longer way around is taken not to cut the `others`.
 */
export function routeLink(
  from: WorkflowPosition,
  to: WorkflowPosition,
  boxes: Box[] = [],
  lane = 0,
  others: WorkflowPosition[][] = []
): WorkflowPosition[] {
  const down = to.y - from.y
  const across = (y: number) => [from, { x: from.x, y }, { x: to.x, y }, to]
  const cheapest = (routes: WorkflowPosition[][]) =>
    routes.reduce((best, route) =>
      cost(route, boxes) < cost(best, boxes) ? route : best
    )

  const routes: WorkflowPosition[][] = []
  if (down >= LEAVE) {
    const first = from.y + Math.min(LEAVE, down / 2)
    const last = to.y - Math.min(ARRIVE, down / 2)
    if (Math.abs(from.x - to.x) < 1) routes.push([from, to])
    else {
      routes.push(
        across(clamp((from.y + to.y) / 2 + lane * LANE, first, last)),
        across(last),
        across(first)
      )
    }
    const direct = cheapest(routes)
    if (crossings(direct, boxes) === 0) return direct
  }

  const start = from.y + LEAVE
  const end = to.y - ARRIVE
  for (const box of boxes) {
    // Turning at once, or lower: right above the node to go around.
    const above = box.top - ARRIVE
    const turns = above > start && above < end ? [start, above] : [start]
    for (const x of [box.left - CLEARANCE, box.right + CLEARANCE]) {
      for (const y of turns) {
        routes.push([
          from,
          { x: from.x, y },
          { x, y },
          { x, y: end },
          { x: to.x, y: end },
          to,
        ])
      }
    }
  }

  if (routes.length === 0) return across((from.y + to.y) / 2)
  if (others.length === 0) return cheapest(routes)

  // From the cheapest on, until none can be cheaper even without a cut.
  const byCost = routes
    .map((route) => ({ route, base: cost(route, boxes) }))
    .sort((a, b) => a.base - b.base)
  let best = { route: byCost[0].route, total: Infinity }
  for (const { route, base } of byCost) {
    if (base >= best.total) break
    const cut = others.reduce((count, other) => count + cuts(route, other), 0)
    const total = base + cut * CUT_COST
    if (total < best.total) best = { route, total }
  }

  return best.route
}

/** The point halfway along a link. */
export function middleOf(points: WorkflowPosition[]): WorkflowPosition {
  const lengths = points
    .slice(1)
    .map((point, index) =>
      Math.hypot(point.x - points[index].x, point.y - points[index].y)
    )
  let left = lengths.reduce((total, length) => total + length, 0) / 2
  for (const [index, length] of lengths.entries()) {
    if (left > length) {
      left -= length
      continue
    }
    const [from, to] = [points[index], points[index + 1]]
    const part = length === 0 ? 0 : left / length

    return {
      x: from.x + (to.x - from.x) * part,
      y: from.y + (to.y - from.y) * part,
    }
  }

  return points[0]
}

/** A line through `points`, its corners rounded. */
export function roundedPath(points: WorkflowPosition[]): string {
  // A point on the way between two others is no corner.
  const corners = points.filter((point, index) => {
    const before = points[index - 1]
    const after = points[index + 1]
    if (!before || !after) return true

    return !(
      (before.x === point.x && point.x === after.x) ||
      (before.y === point.y && point.y === after.y)
    )
  })

  return corners
    .map((point, index) => {
      const before = corners[index - 1]
      const after = corners[index + 1]
      if (!before) return `M ${point.x} ${point.y}`
      if (!after) return `L ${point.x} ${point.y}`
      const towards = (other: WorkflowPosition) => {
        const distance = Math.abs(other.x - point.x) + Math.abs(other.y - point.y)
        const radius = Math.min(RADIUS, distance / 2)

        return `${point.x + Math.sign(other.x - point.x) * radius} ${
          point.y + Math.sign(other.y - point.y) * radius
        }`
      }

      return `L ${towards(before)} Q ${point.x} ${point.y} ${towards(after)}`
    })
    .join(" ")
}
