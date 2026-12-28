import { memo } from "react"
import { Plus } from "lucide-react"
import { cn } from "@/ui/cn"
import type { GraphEdge, WorkflowPosition } from "@/views/workflow/workflowGraph"
import type { LinkState } from "@/views/workflow/workflowLinks"
import type { LinkRoute } from "@/views/workflow/useLinkRoutes"
import { SOLID_CARD } from "@/views/workflow/nodeText"

const LINK_STATES: Record<LinkState, string> = {
  taken: "text-success",
  active: "text-info",
  ignored: "text-muted-foreground/45",
}

/** As thick on screen when the graph is seen from afar: see the canvas's layer. */
const thickness = (width: number) => ({
  strokeWidth: `calc(var(--workflow-line, 1) * ${width}px)`,
})

/** The links of the graph, drawn under its nodes. */
export const WorkflowLinks = memo(function WorkflowLinks({
  edges,
  routes,
  states,
  near,
  selected,
  rewired,
  readOnly,
}: {
  edges: GraphEdge[]
  routes: Record<string, LinkRoute>
  states: Record<string, LinkState | undefined>
  /** The nodes whose links stand out. */
  near: string[]
  /** The link selected, or whose "+" has the focus. */
  selected?: string
  /** The one being led elsewhere. */
  rewired?: string
  readOnly: boolean
}) {
  // The path followed is drawn over the branches left aside.
  const level = (id: string) =>
    id === selected
      ? 4
      : ["ignored", undefined, "taken", "active"].indexOf(states[id])

  return edges
    .filter((edge) => routes[edge.id])
    .sort((a, b) => level(a.id) - level(b.id))
    .map((edge) => {
      const state = states[edge.id]
      const { path, end } = routes[edge.id]
      const stands =
        edge.id === selected ||
        near.includes(edge.source) ||
        near.includes(edge.target)

      return (
        <g
          key={edge.id}
          data-edge={`${edge.source}:${edge.output}:${edge.target}`}
          data-state={state}
          data-selected={edge.id === selected || undefined}
          className={cn(
            "text-muted-foreground/70",
            stands && "text-ring",
            state && LINK_STATES[state],
            edge.id === selected && "text-ring",
            !readOnly && "hover:text-ring",
            edge.id === rewired && "opacity-30"
          )}
        >
          <path
            d={path}
            className="fill-none stroke-current"
            style={thickness(
              edge.id === selected
                ? 3
                : state === "taken" || state === "active" || stands
                  ? 2.5
                  : 1.75
            )}
            strokeDasharray={state === "ignored" ? "5 5" : undefined}
          />
          <path
            d={`M ${end.x - 5} ${end.y - 9} L ${end.x + 5} ${end.y - 9} L ${end.x} ${end.y - 1} Z`}
            className="fill-current"
          />
          {/* A line is too thin to be pressed. */}
          {!readOnly && (
            <path
              d={path}
              data-edge-id={edge.id}
              pointerEvents="stroke"
              className="cursor-pointer fill-none stroke-transparent"
              strokeWidth={16}
            />
          )}
        </g>
      )
    })
})

/** Where a "+" adds a node: in a link, or after a free output. */
export interface InsertPlace {
  source: string
  output: string
  /** The link it is in the middle of. */
  edge?: string
  at: WorkflowPosition
  /** What it says of itself. */
  label: string
}

/** How far under a free output its "+" is. */
export const INSERT_GAP = 34

/** The "+" that adds a node there — and, from the keyboard, holds its link. */
export const WorkflowInsertButton = memo(function WorkflowInsertButton({
  source,
  output,
  edge,
  x,
  y,
  label,
  selected,
  onInsert,
  onFocus,
  onBlur,
}: Omit<InsertPlace, "at"> &
  WorkflowPosition & {
    selected: boolean
    onInsert: (source: string, output: string, button: Element) => void
    onFocus: (at: WorkflowPosition, edge?: string) => void
    onBlur: () => void
  }) {
  return (
    <>
      {!edge && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute border-l border-dashed border-muted-foreground/50"
          style={{ left: x, top: y - INSERT_GAP + 8, height: INSERT_GAP - 8 }}
        />
      )}
      <button
        type="button"
        data-insert={`${source}:${output}`}
        data-edge-id={edge}
        aria-label={label}
        aria-haspopup="menu"
        title={label}
        onClick={(event) => onInsert(source, output, event.currentTarget)}
        onFocus={() => onFocus({ x, y }, edge)}
        onBlur={onBlur}
        className="group/insert absolute grid size-6 -translate-1/2 cursor-pointer place-items-center rounded-full outline-none pointer-coarse:size-11"
        style={{ left: x, top: y }}
      >
        <span
          className={cn(
            "grid size-5 place-items-center rounded-full border border-muted-foreground/50 text-muted-foreground transition-[scale,color,border-color,background-color] group-hover/insert:scale-120 group-hover/insert:border-ring group-hover/insert:text-foreground group-focus-visible/insert:scale-120 group-focus-visible/insert:border-ring group-focus-visible/insert:ring-3 group-focus-visible/insert:ring-ring/50 motion-reduce:transition-none",
            SOLID_CARD,
            selected && "border-ring text-foreground"
          )}
        >
          <Plus aria-hidden="true" className="size-3" />
        </span>
      </button>
    </>
  )
})
