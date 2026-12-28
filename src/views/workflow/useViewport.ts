import {
  RefObject,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import {
  GRID,
  GraphNode,
  NODE_HEIGHT,
  NodeHeights,
  nodeWidth,
  WorkflowNodeStatus,
  WorkflowPosition,
} from "@/views/workflow/workflowGraph"
import type { Box } from "@/views/workflow/workflowLinks"

export const MIN_ZOOM = 0.25
const MAX_ZOOM = 2
/** The graph opens no smaller than this: its texts are there to be read. */
export const READABLE_ZOOM = 0.75
const PADDING = 32

export interface Viewport {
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

const clampZoom = (zoom: number) => Math.min(Math.max(zoom, MIN_ZOOM), MAX_ZOOM)

/** `viewport` at another zoom, the point `at` of the canvas staying put. */
export function zoomed(
  viewport: Viewport,
  zoom: number,
  at: WorkflowPosition
): Viewport {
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

/** What a node covers of the graph. */
export function boxOf(node: GraphNode, heights: NodeHeights = {}): Box {
  return {
    left: node.position.x,
    top: node.position.y,
    right: node.position.x + nodeWidth(node),
    bottom: node.position.y + (heights[node.id] ?? NODE_HEIGHT),
  }
}

/** What several boxes cover together. */
export function boundsOf(boxes: Box[]): Box {
  return {
    left: Math.min(...boxes.map((box) => box.left)),
    top: Math.min(...boxes.map((box) => box.top)),
    right: Math.max(...boxes.map((box) => box.right)),
    bottom: Math.max(...boxes.map((box) => box.bottom)),
  }
}

/**
 * Where the graph stands on the canvas: framed when first drawn, then moved and
 * zoomed by the reader, and by the view to keep in sight what is being read.
 */
export function useViewport({
  canvas,
  nodes,
  ordered,
  heights,
  statuses,
  opened,
  cover,
  isHeld,
}: {
  canvas: RefObject<HTMLElement | null>
  nodes: GraphNode[]
  ordered: GraphNode[]
  heights: NodeHeights
  statuses: Record<string, WorkflowNodeStatus>
  /** The node being read, which stays beside what covers the canvas. */
  opened?: string
  cover?: HTMLElement | null
  /** Whether a pointer is down: the view then stays under it. */
  isHeld: () => boolean
}) {
  /** Moved or zoomed by the reader: the view no longer frames the graph itself. */
  const touched = useRef(false)
  /** Framed once, its nodes measured: a node being read then keeps the view. */
  const framed = useRef(false)
  const [viewport, setViewport] = useState<Viewport>({
    x: PADDING,
    y: PADDING,
    zoom: 1,
  })
  const [size, setSize] = useState({ width: 0, height: 0 })

  /** The whole graph on screen — or, not to go under `minZoom`, where it starts. */
  const frameGraph = (minZoom: number, glide: boolean) => {
    const element = canvas.current
    if (!element?.clientWidth || nodes.length === 0) return
    const area = areaBeside(element, cover)
    const { left, top, right, bottom } = boundsOf(
      nodes.map((node) => boxOf(node, heights))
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
    const anchor = boxOf(
      nodes.find((node) => node.id === opened) ??
        ordered.find((node) => statuses[node.id] === "running") ??
        ordered[0],
      heights
    )
    /** Centred when it fits; else around the anchor, without empty space. */
    const place = (
      start: number,
      room: number,
      from: number,
      to: number,
      at: number
    ) =>
      (to - from) * zoom <= room - 2 * PADDING
        ? start + (room - (to - from) * zoom) / 2 - from * zoom
        : Math.min(
            Math.max(
              start + room / 2 - at * zoom,
              start + room - PADDING - to * zoom
            ),
            start + PADDING - from * zoom
          )

    setViewport({
      zoom,
      glide,
      x: place(area.x, area.width, left, right, (anchor.left + anchor.right) / 2),
      y: place(area.y, area.height, top, bottom, (anchor.top + anchor.bottom) / 2),
    })
  }

  /** Brings a part of the graph in sight, moving as little as it takes. */
  const reveal = ({ left, top, right, bottom }: Box) => {
    const element = canvas.current
    if (!element?.clientWidth || isHeld()) return
    const area = areaBeside(element, cover)
    const margin = PADDING / 2
    setViewport((current) => {
      const { x, y, zoom } = current
      const dx = shift(
        left * zoom + x,
        right * zoom + x,
        area.x + margin,
        area.x + area.width - margin
      )
      const dy = shift(
        top * zoom + y,
        // The names of the outputs hang below a node.
        (bottom + 12) * zoom + y,
        area.y + margin,
        area.y + area.height - margin
      )
      if (dx === 0 && dy === 0) return current

      return { ...current, x: x + dx, y: y + dy, glide: true }
    })
  }

  const revealNode = (id: string) => {
    const node = nodes.find((candidate) => candidate.id === id)
    if (node) reveal(boxOf(node, heights))
  }

  /** Puts a point of the graph in the middle of what is seen, large enough to read. */
  const centerOn = (at: WorkflowPosition, glide: boolean, minZoom = 0) => {
    if (!canvas.current) return
    touched.current = true
    const area = areaBeside(canvas.current, cover)
    setViewport((current) => {
      const zoom = Math.max(current.zoom, minZoom)

      return {
        zoom,
        glide,
        x: area.x + area.width / 2 - at.x * zoom,
        y: area.y + area.height / 2 - at.y * zoom,
      }
    })
  }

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

  const panBy = (dx: number, dy: number) => {
    touched.current = true
    setViewport((current) => ({
      ...current,
      x: current.x + dx,
      y: current.y + dy,
      glide: false,
    }))
  }

  /** The middle of what is seen, in the graph. */
  const center = (): WorkflowPosition => {
    if (!canvas.current) return { x: 0, y: 0 }
    const area = areaBeside(canvas.current, cover)

    return {
      x: (area.x + area.width / 2 - viewport.x) / viewport.zoom,
      y: (area.y + area.height / 2 - viewport.y) / viewport.zoom,
    }
  }

  // What the listeners below call, as of the last render.
  const settle = () => {
    if (!touched.current && !(opened && framed.current)) {
      frameGraph(READABLE_ZOOM, false)
      framed.current = Object.keys(heights).length > 0
    }
    if (opened) revealNode(opened)
  }
  const latest = useRef({ revealNode, settle })
  latest.current = { revealNode, settle }

  // Framed when first drawn, once its nodes are measured, then left where the
  // reader puts it: only the node being read is kept on screen.
  useLayoutEffect(() => latest.current.settle(), [heights])

  useEffect(() => {
    const element = canvas.current
    if (!element || typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(() => {
      setSize({ width: element.clientWidth, height: element.clientHeight })
      latest.current.settle()
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [canvas])

  useEffect(() => {
    if (!opened) return
    latest.current.revealNode(opened)
    if (!cover) return
    // A frame that slides in covers its place only once arrived.
    const arrived = (event: Event) => {
      if (event.target === cover) latest.current.revealNode(opened)
    }
    cover.addEventListener("transitionend", arrived)
    cover.addEventListener("animationend", arrived)
    return () => {
      cover.removeEventListener("transitionend", arrived)
      cover.removeEventListener("animationend", arrived)
    }
  }, [opened, cover])

  // Listened to by hand: React's wheel listener cannot keep the page from
  // scrolling.
  useEffect(() => {
    const element = canvas.current
    if (!element) return
    const onWheel = (event: WheelEvent) => {
      // A list in the canvas scrolls by itself.
      if ((event.target as HTMLElement).closest("[data-canvas-scrolls]")) return
      event.preventDefault()
      touched.current = true
      const box = element.getBoundingClientRect()
      const at = { x: event.clientX - box.left, y: event.clientY - box.top }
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
  }, [canvas])

  return {
    viewport,
    setViewport,
    size,
    touched,
    frameGraph,
    reveal,
    revealNode,
    centerOn,
    zoomBy,
    panBy,
    center,
  }
}

/** The dots of the background, moved and zoomed with the graph. */
export function useGridStyle({ x, y, zoom }: Viewport) {
  return useMemo(() => {
    // Dots too close to one another are a grey veil: one in two is left out.
    let space = GRID * zoom
    while (space < 16) space *= 2

    return {
      backgroundSize: `${space}px ${space}px`,
      backgroundPosition: `${x}px ${y}px`,
    }
  }, [x, y, zoom])
}
