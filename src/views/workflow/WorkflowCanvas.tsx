import {
  KeyboardEvent,
  PointerEvent,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react"
import { Maximize, Minus, Plus, TriangleAlert } from "lucide-react"
import { translate, Trans } from "react-mini-i18n"
import { cn } from "@/ui/cn"
import { Button } from "@/ui/button"
import {
  edgeFrom,
  Graph,
  GraphNode,
  GraphProblems,
  inputAnchor,
  NODE_HEIGHT,
  nodeWidth,
  outputAnchor,
  outputsOf,
  WorkflowNodeStatus,
  WorkflowPosition,
} from "@/views/workflow/workflowGraph"
import {
  NODE_TYPES,
  nodeProblems,
  nodeSummary,
  outputLabel,
  STATUS_BORDERS,
  StatusLabel,
} from "@/views/workflow/nodeText"

const MIN_ZOOM = 0.25
const MAX_ZOOM = 2
const PADDING = 32
/** How far a pointer goes before a press becomes a drag. */
const DRAG_THRESHOLD = 4
const STEP = 16

interface Viewport {
  x: number
  y: number
  zoom: number
}

interface Link {
  source: string
  output: string
}

type Drag =
  | { kind: "pan"; from: WorkflowPosition; origin: Viewport }
  | { kind: "node"; from: WorkflowPosition; id: string; origin: WorkflowPosition }
  | { kind: "link"; from: WorkflowPosition; link: Link }
  | { kind: "pinch"; distance: number; middle: WorkflowPosition; origin: Viewport }

interface Props {
  graph: Graph
  ordered: GraphNode[]
  problems: GraphProblems
  statuses: Record<string, WorkflowNodeStatus>
  selected?: string
  readOnly: boolean
  className?: string
  onSelect: (id?: string) => void
  onMove: (id: string, position: WorkflowPosition, key?: string) => void
  onConnect: (source: string, output: string, target: string) => void
  onRemove: (id: string) => void
}

function curve(from: WorkflowPosition, to: WorkflowPosition): string {
  const bend = Math.max(Math.abs(to.y - from.y) / 2, 40)

  return `M ${from.x} ${from.y} C ${from.x} ${from.y + bend}, ${to.x} ${to.y - bend}, ${to.x} ${to.y}`
}

const clampZoom = (zoom: number) => Math.min(Math.max(zoom, MIN_ZOOM), MAX_ZOOM)

/** `viewport` at another zoom, the point `at` of the canvas staying put. */
function zoomed(viewport: Viewport, zoom: number, at: WorkflowPosition): Viewport {
  const next = clampZoom(zoom)
  const ratio = next / viewport.zoom

  return {
    x: at.x - (at.x - viewport.x) * ratio,
    y: at.y - (at.y - viewport.y) * ratio,
    zoom: next,
  }
}

/** The graph drawn: moved and zoomed, its nodes dragged and linked. */
export function WorkflowCanvas({
  graph,
  ordered,
  problems,
  statuses,
  selected,
  readOnly,
  className,
  onSelect,
  onMove,
  onConnect,
  onRemove,
}: Props) {
  const canvas = useRef<HTMLDivElement>(null)
  const [viewport, setViewport] = useState<Viewport>({
    x: PADDING,
    y: PADDING,
    zoom: 1,
  })
  const pointers = useRef(new Map<number, WorkflowPosition>())
  const drag = useRef<Drag>(null)
  const dragged = useRef(false)
  const [moving, setMoving] = useState<{ id: string } & WorkflowPosition>()
  /** The output being linked: dragged from, or picked and waiting for a node. */
  const [linking, setLinking] = useState<Link>()
  const [pointer, setPointer] = useState<WorkflowPosition>()

  const nodes = graph.nodes.map((node) =>
    node.id === moving?.id
      ? { ...node, position: { x: moving.x, y: moving.y } }
      : node
  )
  const byId = new Map(nodes.map((node) => [node.id, node]))

  const local = (event: { clientX: number; clientY: number }) => {
    const box = canvas.current!.getBoundingClientRect()

    return { x: event.clientX - box.left, y: event.clientY - box.top }
  }

  const stopLinking = () => {
    setLinking(undefined)
    setPointer(undefined)
  }

  const fit = () => {
    const element = canvas.current
    if (!element?.clientWidth || graph.nodes.length === 0) return
    const left = Math.min(...graph.nodes.map((node) => node.position.x))
    const top = Math.min(...graph.nodes.map((node) => node.position.y))
    const width =
      Math.max(...graph.nodes.map((node) => node.position.x + nodeWidth(node))) -
      left
    const height =
      Math.max(...graph.nodes.map((node) => node.position.y + NODE_HEIGHT)) - top
    const zoom = clampZoom(
      Math.min(
        1,
        (element.clientWidth - 2 * PADDING) / width,
        (element.clientHeight - 2 * PADDING) / height
      )
    )

    setViewport({
      zoom,
      x: (element.clientWidth - width * zoom) / 2 - left * zoom,
      y: (element.clientHeight - height * zoom) / 2 - top * zoom,
    })
  }

  // Centred once, when first drawn: afterwards the reader decides.
  const fitRef = useRef(fit)
  fitRef.current = fit
  useLayoutEffect(() => fitRef.current(), [])

  // Listened to by hand: React's wheel listener cannot keep the page from
  // scrolling.
  useEffect(() => {
    const element = canvas.current
    if (!element) return
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      const at = local(event)
      setViewport((current) =>
        event.ctrlKey || event.metaKey
          ? zoomed(current, current.zoom * Math.exp(-event.deltaY / 200), at)
          : {
              ...current,
              x: current.x - event.deltaX,
              y: current.y - event.deltaY,
            }
      )
    }
    element.addEventListener("wheel", onWheel, { passive: false })
    return () => element.removeEventListener("wheel", onWheel)
  }, [])

  const zoomBy = (factor: number) =>
    setViewport((current) =>
      zoomed(current, current.zoom * factor, {
        x: canvas.current!.clientWidth / 2,
        y: canvas.current!.clientHeight / 2,
      })
    )

  const pinchState = () => {
    const [a, b] = [...pointers.current.values()]

    return {
      distance: Math.hypot(a.x - b.x, a.y - b.y) || 1,
      middle: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    }
  }

  const handlePointerDown = (event: PointerEvent) => {
    const target = event.target as HTMLElement
    if (event.button !== 0 || target.closest("[data-canvas-controls]")) return
    const from = local(event)
    // No other pointer is down: one released out of sight is forgotten.
    if (event.isPrimary) pointers.current.clear()
    pointers.current.set(event.pointerId, from)
    dragged.current = false

    if (pointers.current.size === 2) {
      setMoving(undefined)
      drag.current = { kind: "pinch", ...pinchState(), origin: viewport }
      return
    }

    const id = target.closest<HTMLElement>("[data-node-id]")?.dataset.nodeId
    const output = target.closest<HTMLElement>("[data-output]")?.dataset.output
    const node = id ? byId.get(id) : undefined
    if (node && output && !readOnly) {
      drag.current = { kind: "link", from, link: { source: node.id, output } }
    } else if (node && !readOnly) {
      drag.current = { kind: "node", from, id: node.id, origin: node.position }
    } else {
      drag.current = { kind: "pan", from, origin: viewport }
    }
  }

  const handlePointerMove = (event: PointerEvent) => {
    const at = local(event)
    const current = drag.current
    // An output picked without dragging: its link follows the mouse.
    if (!current) {
      if (linking) setPointer(at)
      return
    }
    // The button was let go outside the canvas, before the pointer was captured.
    if (event.pointerType === "mouse" && event.buttons === 0) {
      handlePointerUp(event)
      return
    }
    if (!pointers.current.has(event.pointerId)) return
    pointers.current.set(event.pointerId, at)

    if (current.kind === "pinch") {
      if (pointers.current.size < 2) return
      dragged.current = true
      const { distance, middle } = pinchState()
      const next = zoomed(
        current.origin,
        (current.origin.zoom * distance) / current.distance,
        current.middle
      )
      setViewport({
        ...next,
        x: next.x + middle.x - current.middle.x,
        y: next.y + middle.y - current.middle.y,
      })
      return
    }

    const dx = at.x - current.from.x
    const dy = at.y - current.from.y
    if (!dragged.current) {
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return
      dragged.current = true
      // Captured only once dragging, so that a simple press stays a click.
      canvas.current?.setPointerCapture?.(event.pointerId)
    }

    if (current.kind === "pan") {
      setViewport({
        ...current.origin,
        x: current.origin.x + dx,
        y: current.origin.y + dy,
      })
    } else if (current.kind === "node") {
      setMoving({
        id: current.id,
        x: Math.round(current.origin.x + dx / viewport.zoom),
        y: Math.round(current.origin.y + dy / viewport.zoom),
      })
    } else {
      setLinking(current.link)
      setPointer(at)
    }
  }

  const handlePointerUp = (event: PointerEvent) => {
    pointers.current.delete(event.pointerId)
    const current = drag.current
    drag.current = null
    if (!current || !dragged.current) return

    if (current.kind === "node" && moving) {
      onMove(current.id, { x: moving.x, y: moving.y })
    }
    setMoving(undefined)

    if (current.kind === "link") {
      const target = document
        .elementFromPoint?.(event.clientX, event.clientY)
        ?.closest<HTMLElement>("[data-node-id]")?.dataset.nodeId
      if (target && target !== current.link.source) {
        onConnect(current.link.source, current.link.output, target)
      }
      stopLinking()
    }
  }

  const choose = (node: GraphNode) => {
    if (dragged.current) return
    if (linking && linking.source !== node.id) {
      onConnect(linking.source, linking.output, node.id)
      stopLinking()
      return
    }
    stopLinking()
    onSelect(node.id)
  }

  const handleNodeKey = (event: KeyboardEvent, node: GraphNode) => {
    if (readOnly) return
    const step = event.shiftKey ? STEP * 4 : STEP
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    }
    const move = moves[event.key]
    if (move) {
      event.preventDefault()
      onMove(
        node.id,
        { x: node.position.x + move[0], y: node.position.y + move[1] },
        `move:${node.id}`
      )
    } else if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault()
      onRemove(node.id)
    }
  }

  /** A node reached with the keyboard is brought on screen. */
  const reveal = (node: GraphNode) => {
    const element = canvas.current
    if (!element?.clientWidth || pointers.current.size > 0) return
    setViewport((current) => {
      const left = node.position.x * current.zoom + current.x
      const top = node.position.y * current.zoom + current.y
      const width = nodeWidth(node) * current.zoom
      const height = NODE_HEIGHT * current.zoom
      const visible =
        left >= 0 &&
        top >= 0 &&
        left + width <= element.clientWidth &&
        top + height <= element.clientHeight
      if (visible) return current

      return {
        ...current,
        x: current.x + (element.clientWidth - width) / 2 - left,
        y: current.y + (element.clientHeight - height) / 2 - top,
      }
    })
  }

  const linkSource = linking && byId.get(linking.source)

  return (
    <div
      ref={canvas}
      role="group"
      aria-label={translate("Graph")}
      className={cn(
        "relative h-[60vh] min-h-96 cursor-grab touch-none overflow-clip rounded-lg border bg-muted/40 select-none",
        className
      )}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onClick={(event) => {
        if (dragged.current) return
        if (
          (event.target as HTMLElement).closest(
            "[data-node-id], [data-canvas-controls]"
          )
        )
          return
        stopLinking()
        onSelect(undefined)
      }}
      onKeyDown={(event) => {
        // A click made with the keyboard is not the end of the last drag.
        dragged.current = false
        if (event.key === "Escape" && linking) {
          event.stopPropagation()
          stopLinking()
        }
      }}
    >
      <div
        className="absolute top-0 left-0 origin-top-left"
        style={{
          transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
        }}
      >
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-0 size-px overflow-visible fill-none stroke-muted-foreground"
        >
          {graph.edges.map((edge) => {
            const source = byId.get(edge.source)
            const target = byId.get(edge.target)
            if (!source || !target) return null
            const end = inputAnchor(target)

            return (
              <g
                key={edge.id}
                data-edge={`${edge.source}:${edge.output}:${edge.target}`}
                className={cn(
                  (edge.source === selected || edge.target === selected) &&
                    "stroke-ring"
                )}
              >
                <path
                  d={curve(outputAnchor(source, edge.output), end)}
                  strokeWidth={2}
                />
                <path
                  d={`M ${end.x - 5} ${end.y - 8} L ${end.x} ${end.y} L ${end.x + 5} ${end.y - 8}`}
                  strokeWidth={2}
                />
              </g>
            )
          })}
          {linkSource && pointer && (
            <path
              className="stroke-ring"
              strokeDasharray="6 4"
              strokeWidth={2}
              d={curve(outputAnchor(linkSource, linking.output), {
                x: (pointer.x - viewport.x) / viewport.zoom,
                y: (pointer.y - viewport.y) / viewport.zoom,
              })}
            />
          )}
        </svg>

        {ordered.map((entry, index) => {
          const node = byId.get(entry.id)
          if (!node) return null
          const { icon: Icon, label } = NODE_TYPES[node.type]
          const status = statuses[node.id]
          const warnings = nodeProblems(node, problems)

          return (
            <div
              key={node.id}
              data-node-id={node.id}
              className={cn(
                "absolute flex flex-col rounded-lg border-2 bg-card text-card-foreground shadow-sm",
                status && STATUS_BORDERS[status],
                node.id === selected && "ring-3 ring-ring/60"
              )}
              style={{
                left: node.position.x,
                top: node.position.y,
                width: nodeWidth(node),
                height: NODE_HEIGHT,
              }}
            >
              <button
                type="button"
                aria-pressed={node.id === selected}
                onClick={() => choose(node)}
                onKeyDown={(event) => handleNodeKey(event, node)}
                onFocus={() => reveal(node)}
                className="flex min-h-0 flex-1 flex-col gap-1 rounded-md px-3 pt-2 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring"
              >
                <span className="flex w-full items-center gap-2">
                  <span className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
                    <Icon className="size-3.5" />
                    {index + 1}. {label()}
                  </span>
                  <span className="ml-auto flex items-center gap-2">
                    {status && <StatusLabel status={status} />}
                    {warnings.length > 0 && (
                      <span
                        role="img"
                        aria-label={warnings.join(", ")}
                        title={warnings.join("\n")}
                        className="text-warning"
                      >
                        <TriangleAlert className="size-4" />
                      </span>
                    )}
                  </span>
                </span>
                <span className="line-clamp-2 text-sm font-medium break-words">
                  {nodeSummary(node)}
                </span>
              </button>
              <div className="flex">
                {outputsOf(node).map((output) => {
                  const name = outputLabel(node, output)
                  const picked =
                    linking?.source === node.id && linking.output === output
                  const free = !edgeFrom(graph, node.id, output)

                  return (
                    <button
                      key={output}
                      type="button"
                      data-output={output}
                      disabled={readOnly}
                      aria-pressed={readOnly ? undefined : picked}
                      aria-label={translate("Link “{{output}}” of step {{number}}", {
                        output: name,
                        number: index + 1,
                      })}
                      onClick={() => {
                        if (dragged.current) return
                        setPointer(undefined)
                        setLinking(picked ? undefined : { source: node.id, output })
                      }}
                      className="group relative flex h-9 min-w-0 flex-1 items-center justify-center px-1 text-xs text-muted-foreground outline-none enabled:cursor-crosshair enabled:hover:text-foreground"
                    >
                      <span className="truncate">{name}</span>
                      <span
                        className={cn(
                          "absolute -bottom-2 left-1/2 size-3.5 -translate-x-1/2 rounded-full border-2 border-muted-foreground group-focus-visible:ring-3 group-focus-visible:ring-ring",
                          free ? "bg-card" : "bg-muted-foreground",
                          picked && "border-ring bg-ring"
                        )}
                      />
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>

      {linking && (
        <p
          role="status"
          className="absolute inset-x-2 top-2 rounded-lg border bg-popover px-3 py-2 text-center text-sm text-popover-foreground"
        >
          <Trans>Choose the node to link to — Escape cancels.</Trans>
        </p>
      )}

      <div
        data-canvas-controls
        className="absolute right-2 bottom-2 flex items-center gap-1 rounded-lg border bg-popover p-1 text-popover-foreground"
      >
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={translate("Zoom out")}
          onClick={() => zoomBy(1 / 1.2)}
        >
          <Minus />
        </Button>
        <span className="w-11 text-center text-xs tabular-nums">
          {Math.round(viewport.zoom * 100)} %
        </span>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={translate("Zoom in")}
          onClick={() => zoomBy(1.2)}
        >
          <Plus />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={translate("Center the graph")}
          onClick={fit}
        >
          <Maximize />
        </Button>
      </div>
    </div>
  )
}
