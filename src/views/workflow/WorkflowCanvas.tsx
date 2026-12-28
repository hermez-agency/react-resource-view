import {
  KeyboardEvent,
  PointerEvent,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import { Maximize, Minus, Plus } from "lucide-react"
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
  LinkState,
  linkStates,
  roundedPath,
  routeLink,
} from "@/views/workflow/workflowLinks"
import { NodeLook, nodeProblems, SOLID_POPOVER } from "@/views/workflow/nodeText"
import { useNodeHeights } from "@/views/workflow/useNodeHeights"
import { WorkflowNodeCard } from "@/views/workflow/WorkflowNodeCard"

const MIN_ZOOM = 0.25
const MAX_ZOOM = 2
/** The graph opens no smaller than this: its texts are there to be read. */
const READABLE_ZOOM = 0.75
const PADDING = 32
/** The space between two dots of the background, at 100 %. */
const GRID = 24
/** How far a pointer goes before a press becomes a drag. */
const DRAG_THRESHOLD = 4
const STEP = 16

interface Viewport {
  x: number
  y: number
  zoom: number
  /** Moved by the view rather than by hand: it slides there. */
  glide?: boolean
}

/** A part of the canvas, in its own pixels. */
interface Area {
  x: number
  y: number
  width: number
  height: number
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
  looks: Record<string, NodeLook>
  selected?: string
  /** What covers the canvas while a node is selected, which stays beside it. */
  cover?: HTMLElement | null
  readOnly: boolean
  className?: string
  /** `byKeyboard`: chosen without a pointer. */
  onSelect: (id?: string, byKeyboard?: boolean) => void
  onMove: (id: string, position: WorkflowPosition, key?: string) => void
  onConnect: (source: string, output: string, target: string) => void
  onRemove: (id: string) => void
}

const LINK_STATES: Record<LinkState, string> = {
  taken: "text-success",
  active: "text-info",
  ignored: "text-muted-foreground/45",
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

/** The largest part of the canvas that `cover` leaves in sight. */
function areaBeside(canvas: HTMLElement, cover?: HTMLElement | null): Area {
  const width = canvas.clientWidth
  const height = canvas.clientHeight
  const whole = { x: 0, y: 0, width, height }
  if (!cover) return whole
  const box = canvas.getBoundingClientRect()
  const over = cover.getBoundingClientRect()
  const left = Math.max(over.left - box.left, 0)
  const top = Math.max(over.top - box.top, 0)
  const right = Math.min(over.right - box.left, width)
  const bottom = Math.min(over.bottom - box.top, height)
  if (left >= right || top >= bottom) return whole
  const largest = [
    { x: 0, y: 0, width: left, height },
    { x: right, y: 0, width: width - right, height },
    { x: 0, y: 0, width, height: top },
    { x: 0, y: bottom, width, height: height - bottom },
  ].reduce((best, area) =>
    area.width * area.height > best.width * best.height ? area : best
  )

  return largest.width * largest.height > 0 ? largest : whole
}

/** How far to move `start`–`end` to bring it between `min` and `max`. */
function shift(start: number, end: number, min: number, max: number): number {
  if (start < min || end - start > max - min) return min - start

  return end > max ? max - end : 0
}

/** The graph drawn: moved and zoomed, its nodes dragged and linked. */
export function WorkflowCanvas({
  graph,
  ordered,
  problems,
  statuses,
  looks,
  selected,
  cover,
  readOnly,
  className,
  onSelect,
  onMove,
  onConnect,
  onRemove,
}: Props) {
  const canvas = useRef<HTMLDivElement>(null)
  const layer = useRef<HTMLDivElement>(null)
  const heights = useNodeHeights(layer, graph.nodes)
  /** Moved or zoomed by the reader: the view no longer frames the graph itself. */
  const touched = useRef(false)
  /** Framed once, its nodes measured: a node being read then keeps the view. */
  const framed = useRef(false)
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

  const nodes = useMemo(
    () =>
      graph.nodes.map((node) =>
        node.id === moving?.id
          ? { ...node, position: { x: moving.x, y: moving.y } }
          : node
      ),
    [graph.nodes, moving]
  )
  const byId = useMemo(() => new Map(nodes.map((node) => [node.id, node])), [nodes])
  const heightOf = (id: string) => heights[id] ?? NODE_HEIGHT

  const states = linkStates(graph, statuses)
  const paths = useMemo(() => {
    const boxes = nodes.map((node) => ({
      left: node.position.x,
      top: node.position.y,
      right: node.position.x + nodeWidth(node),
      bottom: node.position.y + (heights[node.id] ?? NODE_HEIGHT),
    }))

    return Object.fromEntries(
      graph.edges.flatMap((edge) => {
        const source = byId.get(edge.source)
        const target = byId.get(edge.target)
        if (!source || !target) return []
        const from = outputAnchor(source, edge.output, heights[source.id])
        const to = inputAnchor(target)
        // The links of a node turning the same way do not share one line.
        const outputs = outputsOf(source)
        const index = outputs.indexOf(edge.output)
        const lane =
          (to.x < from.x ? index : outputs.length - 1 - index) -
          (outputs.length - 1) / 2

        return [[edge.id, roundedPath(routeLink(from, to, boxes, lane))]]
      })
    )
  }, [graph.edges, nodes, byId, heights])

  const local = (event: { clientX: number; clientY: number }) => {
    const box = canvas.current!.getBoundingClientRect()

    return { x: event.clientX - box.left, y: event.clientY - box.top }
  }

  const stopLinking = () => {
    setLinking(undefined)
    setPointer(undefined)
  }

  /** The whole graph on screen — or, not to go under `minZoom`, where it starts. */
  const frameGraph = (minZoom: number, glide: boolean) => {
    const element = canvas.current
    if (!element?.clientWidth || graph.nodes.length === 0) return
    const area = areaBeside(element, cover)
    const left = Math.min(...graph.nodes.map((node) => node.position.x))
    const top = Math.min(...graph.nodes.map((node) => node.position.y))
    const right = Math.max(
      ...graph.nodes.map((node) => node.position.x + nodeWidth(node))
    )
    const bottom = Math.max(
      ...graph.nodes.map((node) => node.position.y + heightOf(node.id))
    )
    const zoom = clampZoom(
      Math.max(
        minZoom,
        Math.min(
          1,
          (area.width - 2 * PADDING) / (right - left),
          (area.height - 2 * PADDING) / (bottom - top)
        )
      )
    )
    // Opens on the node being read, else on the one an execution is running.
    const [first] = ordered
    const { position, ...anchor } =
      byId.get(selected ?? "") ??
      ordered.find((node) => statuses[node.id] === "running") ??
      first
    const middle = {
      x: position.x + nodeWidth(anchor) / 2,
      y: position.y + heightOf(anchor.id) / 2,
    }
    /** Centred when it fits; else around the anchor, without empty space. */
    const place = (
      start: number,
      size: number,
      from: number,
      to: number,
      at: number
    ) =>
      (to - from) * zoom <= size - 2 * PADDING
        ? start + (size - (to - from) * zoom) / 2 - from * zoom
        : Math.min(
            Math.max(
              start + size / 2 - at * zoom,
              start + size - PADDING - to * zoom
            ),
            start + PADDING - from * zoom
          )

    setViewport({
      zoom,
      glide,
      x: place(area.x, area.width, left, right, middle.x),
      y: place(area.y, area.height, top, bottom, middle.y),
    })
  }

  /** Brings a node beside what covers the canvas, moving as little as it takes. */
  const reveal = (id: string) => {
    const element = canvas.current
    const node = byId.get(id)
    if (!element?.clientWidth || !node || pointers.current.size > 0) return
    const area = areaBeside(element, cover)
    setViewport((current) => {
      const left = node.position.x * current.zoom + current.x
      const top = node.position.y * current.zoom + current.y
      const margin = PADDING / 2
      const dx = shift(
        left,
        left + nodeWidth(node) * current.zoom,
        area.x + margin,
        area.x + area.width - margin
      )
      const dy = shift(
        top,
        // The names of its outputs hang below it.
        top + (heightOf(id) + 12) * current.zoom,
        area.y + margin,
        area.y + area.height - margin
      )
      if (dx === 0 && dy === 0) return current

      return { ...current, x: current.x + dx, y: current.y + dy, glide: true }
    })
  }

  // What the listeners below call, as of the last render.
  const settle = () => {
    if (!touched.current && !(selected && framed.current)) {
      frameGraph(READABLE_ZOOM, false)
      framed.current = Object.keys(heights).length > 0
    }
    if (selected) reveal(selected)
  }
  const latest = useRef({ reveal, settle })
  latest.current = { reveal, settle }

  // Framed when first drawn, once its nodes are measured, then left where the
  // reader puts it: only the node being read is kept on screen.
  useLayoutEffect(() => latest.current.settle(), [heights])

  useEffect(() => {
    const element = canvas.current
    if (!element || typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(() => latest.current.settle())
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!selected) return
    latest.current.reveal(selected)
    if (!cover) return
    // A frame that slides in covers its place only once arrived.
    const arrived = (event: Event) => {
      if (event.target === cover) latest.current.reveal(selected)
    }
    cover.addEventListener("transitionend", arrived)
    cover.addEventListener("animationend", arrived)
    return () => {
      cover.removeEventListener("transitionend", arrived)
      cover.removeEventListener("animationend", arrived)
    }
  }, [selected, cover])

  // Listened to by hand: React's wheel listener cannot keep the page from
  // scrolling.
  useEffect(() => {
    const element = canvas.current
    if (!element) return
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      touched.current = true
      const at = local(event)
      setViewport((current) =>
        event.ctrlKey || event.metaKey
          ? zoomed(current, current.zoom * Math.exp(-event.deltaY / 200), at)
          : {
              ...current,
              x: current.x - event.deltaX,
              y: current.y - event.deltaY,
              glide: false,
            }
      )
    }
    element.addEventListener("wheel", onWheel, { passive: false })
    return () => element.removeEventListener("wheel", onWheel)
  }, [])

  const zoomBy = (factor: number) => {
    touched.current = true
    const area = areaBeside(canvas.current!, cover)
    setViewport((current) => ({
      ...zoomed(current, current.zoom * factor, {
        x: area.x + area.width / 2,
        y: area.y + area.height / 2,
      }),
      glide: true,
    }))
  }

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
      touched.current = true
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
      touched.current = true
      // Captured only once dragging, so that a simple press stays a click.
      canvas.current?.setPointerCapture?.(event.pointerId)
    }

    if (current.kind === "pan") {
      setViewport({
        ...current.origin,
        x: current.origin.x + dx,
        y: current.origin.y + dy,
        glide: false,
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

  const choose = (node: GraphNode, byKeyboard: boolean) => {
    if (dragged.current) return
    if (linking && linking.source !== node.id) {
      onConnect(linking.source, linking.output, node.id)
      stopLinking()
      return
    }
    stopLinking()
    onSelect(node.id, byKeyboard)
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

  const linkSource = linking && byId.get(linking.source)

  // Dots too close to one another are a grey veil: one in two is left out.
  let grid = GRID * viewport.zoom
  while (grid < 16) grid *= 2
  const thickness = 1 / Math.min(Math.max(viewport.zoom, 0.5), 1)
  const drawn = (id: string) =>
    ["ignored", undefined, "taken", "active"].indexOf(states[id])

  return (
    <div
      ref={canvas}
      role="group"
      aria-label={translate("Graph")}
      className={cn(
        "relative h-[max(min(36rem,80dvh),calc(100dvh-var(--workflow-top,20rem)-3rem))] min-h-96 cursor-grab touch-none overflow-clip rounded-xl border bg-muted/40 select-none active:cursor-grabbing",
        className
      )}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      // A link in a footer is not carried away when its node is dragged by it.
      onDragStart={(event) => event.preventDefault()}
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
        aria-hidden="true"
        data-slot="workflow-grid"
        className={cn(
          "pointer-events-none absolute inset-0 bg-[radial-gradient(circle,currentColor_1px,transparent_1.5px)] text-muted-foreground/25",
          viewport.glide &&
            "transition-[background-position,background-size] duration-300 ease-out motion-reduce:transition-none"
        )}
        style={{
          backgroundSize: `${grid}px ${grid}px`,
          backgroundPosition: `${viewport.x}px ${viewport.y}px`,
        }}
      />
      <div
        ref={layer}
        className={cn(
          "absolute top-0 left-0 origin-top-left",
          viewport.glide &&
            "transition-transform duration-300 ease-out motion-reduce:transition-none"
        )}
        style={{
          transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
        }}
      >
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-0 size-px overflow-visible"
        >
          {/* The path followed is drawn over the branches left aside. */}
          {graph.edges
            .filter((edge) => paths[edge.id])
            .sort((a, b) => drawn(a.id) - drawn(b.id))
            .map((edge) => {
              const state = states[edge.id]
              const end = inputAnchor(byId.get(edge.target)!)
              const near = edge.source === selected || edge.target === selected

              return (
                <g
                  key={edge.id}
                  data-edge={`${edge.source}:${edge.output}:${edge.target}`}
                  data-state={state}
                  className={cn(
                    "text-muted-foreground/70",
                    near && "text-ring",
                    state && LINK_STATES[state]
                  )}
                >
                  <path
                    d={paths[edge.id]}
                    className="fill-none stroke-current"
                    strokeWidth={
                      (state === "taken" || state === "active" || near
                        ? 2.5
                        : 1.75) * thickness
                    }
                    strokeDasharray={state === "ignored" ? "5 5" : undefined}
                  />
                  <path
                    d={`M ${end.x - 5} ${end.y - 9} L ${end.x + 5} ${end.y - 9} L ${end.x} ${end.y - 1} Z`}
                    className="fill-current"
                  />
                </g>
              )
            })}
          {linkSource && pointer && (
            <path
              className="fill-none stroke-ring"
              strokeDasharray="6 4"
              strokeWidth={2 * thickness}
              d={roundedPath(
                routeLink(
                  outputAnchor(linkSource, linking.output, heights[linkSource.id]),
                  {
                    x: (pointer.x - viewport.x) / viewport.zoom,
                    y: (pointer.y - viewport.y) / viewport.zoom,
                  }
                )
              )}
            />
          )}
        </svg>

        {ordered.map((entry, index) => {
          const node = byId.get(entry.id)
          if (!node) return null

          return (
            <WorkflowNodeCard
              key={node.id}
              node={node}
              number={index + 1}
              look={looks[node.id]}
              status={statuses[node.id]}
              warnings={nodeProblems(node, problems)}
              outputs={outputsOf(node).map((output) => {
                const edge = edgeFrom(graph, node.id, output)

                return {
                  id: output,
                  linked: !!edge,
                  state: edge && states[edge.id],
                  picked: linking?.source === node.id && linking.output === output,
                }
              })}
              selected={node.id === selected}
              target={!!linking && linking.source !== node.id}
              readOnly={readOnly}
              onChoose={(byKeyboard) => choose(node, byKeyboard)}
              onKeyDown={(event) => handleNodeKey(event, node)}
              onFocus={() => reveal(node.id)}
              onOutput={(output) => {
                if (dragged.current) return
                setPointer(undefined)
                setLinking(
                  linking?.source === node.id && linking.output === output
                    ? undefined
                    : { source: node.id, output }
                )
              }}
            />
          )
        })}
      </div>

      {linking && (
        <p
          role="status"
          className={cn(
            SOLID_POPOVER,
            "absolute inset-x-2 top-2 mx-auto w-fit max-w-[calc(100%-1rem)] rounded-lg border px-3 py-2 text-center text-sm shadow-md"
          )}
        >
          <Trans>Choose the node to link to — Escape cancels.</Trans>
        </p>
      )}

      <div
        data-canvas-controls
        className={cn(
          SOLID_POPOVER,
          "absolute bottom-2 left-2 flex cursor-default items-center gap-0.5 rounded-lg border p-1 shadow-sm"
        )}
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
          onClick={() => {
            touched.current = true
            frameGraph(MIN_ZOOM, true)
          }}
        >
          <Maximize />
        </Button>
      </div>
    </div>
  )
}
