import { memo, PointerEvent, useRef } from "react"
import { cn } from "@/ui/cn"
import type {
  GraphNode,
  NodeHeights,
  WorkflowPosition,
} from "@/views/workflow/workflowGraph"
import { boundsOf, boxOf, Viewport } from "@/views/workflow/useViewport"
import { SOLID_POPOVER } from "@/views/workflow/nodeText"

/** A graph smaller than this is seen whole: it has no mini-map. */
export const MAP_FROM = 12
/** What is left around the graph, in its own pixels. */
const MARGIN = 80

const Nodes = memo(function Nodes({
  nodes,
  heights,
  selected,
}: {
  nodes: GraphNode[]
  heights: NodeHeights
  selected: string[]
}) {
  return nodes.map((node) => {
    const { left, top, right, bottom } = boxOf(node, heights)

    return (
      <rect
        key={node.id}
        x={left}
        y={top}
        width={right - left}
        height={bottom - top}
        rx={24}
        className={cn(
          selected.includes(node.id) ? "fill-ring" : "fill-muted-foreground/50"
        )}
      />
    )
  })
})

/**
 * The whole graph in small, with the part in sight: pressed or dragged, it takes
 * the view there. The keyboard has the arrows and the search for that.
 */
export function WorkflowMiniMap({
  nodes,
  heights,
  selected,
  viewport,
  size,
  onGo,
}: {
  nodes: GraphNode[]
  heights: NodeHeights
  selected: string[]
  viewport: Viewport
  /** The canvas, in pixels. */
  size: { width: number; height: number }
  /** `at`: the point of the graph to put in the middle. */
  onGo: (at: WorkflowPosition, glide: boolean) => void
}) {
  const held = useRef(false)
  const seen = {
    left: -viewport.x / viewport.zoom,
    top: -viewport.y / viewport.zoom,
    right: (size.width - viewport.x) / viewport.zoom,
    bottom: (size.height - viewport.y) / viewport.zoom,
  }
  const { left, top, right, bottom } = boundsOf(
    nodes.map((node) => boxOf(node, heights))
  )
  const width = right - left + 2 * MARGIN
  const height = bottom - top + 2 * MARGIN

  const go = (event: PointerEvent<SVGSVGElement>, glide: boolean) => {
    const box = event.currentTarget.getBoundingClientRect()
    // Drawn whole and centred in its frame, as `preserveAspectRatio` does.
    const scale = Math.min(box.width / width, box.height / height)
    onGo(
      {
        x:
          left -
          MARGIN +
          width / 2 +
          (event.clientX - box.left - box.width / 2) / scale,
        y:
          top -
          MARGIN +
          height / 2 +
          (event.clientY - box.top - box.height / 2) / scale,
      },
      glide
    )
  }

  return (
    <div
      data-canvas-controls
      data-slot="workflow-mini-map"
      className={cn(
        SOLID_POPOVER,
        "h-28 w-44 cursor-pointer overflow-hidden rounded-lg border shadow-sm"
      )}
    >
      <svg
        aria-hidden="true"
        className="size-full touch-none"
        viewBox={`${left - MARGIN} ${top - MARGIN} ${width} ${height}`}
        onPointerDown={(event) => {
          if (event.button !== 0) return
          held.current = true
          event.currentTarget.setPointerCapture?.(event.pointerId)
          go(event, true)
        }}
        onPointerMove={(event) => held.current && go(event, false)}
        onPointerUp={() => (held.current = false)}
        onPointerCancel={() => (held.current = false)}
      >
        <Nodes nodes={nodes} heights={heights} selected={selected} />
        <rect
          x={seen.left}
          y={seen.top}
          width={Math.max(seen.right - seen.left, 0)}
          height={Math.max(seen.bottom - seen.top, 0)}
          vectorEffect="non-scaling-stroke"
          strokeWidth={1.5}
          className="fill-ring/10 stroke-ring"
        />
      </svg>
    </div>
  )
}
