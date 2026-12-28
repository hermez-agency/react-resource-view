import {
  Fragment,
  KeyboardEvent,
  MouseEvent,
  PointerEvent,
  ReactNode,
  RefObject,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react"
import {
  CircleQuestionMark,
  Copy,
  CopyPlus,
  Magnet,
  Map as MapIcon,
  Maximize,
  Minus,
  PanelRightOpen,
  Plus,
  Scissors,
  Search,
  SquareDashedMousePointer,
  Trash2,
  Waypoints,
} from "lucide-react"
import { translate, Trans } from "react-mini-i18n"
import { cn } from "@/ui/cn"
import { Button } from "@/ui/button"
import { useIsMobile } from "@/internal/browser/useIsMobile"
import {
  edgeFrom,
  Graph,
  GraphEdge,
  GraphNode,
  GraphProblems,
  GRID,
  NodeHeights,
  outputAnchor,
  outputsOf,
  snapToGrid,
  WorkflowNodeStatus,
  WorkflowNodeType,
  WorkflowPosition,
} from "@/views/workflow/workflowGraph"
import { linkStates, roundedPath, routeLink } from "@/views/workflow/workflowLinks"
import {
  NodeLook,
  nodeProblems,
  outputLabel,
  SOLID_POPOVER,
} from "@/views/workflow/nodeText"
import { useClipboardKeys } from "@/views/workflow/useClipboard"
import { useNodeHeights } from "@/views/workflow/useNodeHeights"
import { useLinkRoutes } from "@/views/workflow/useLinkRoutes"
import { useStoredFlag } from "@/views/workflow/useStoredFlag"
import {
  boundsOf,
  boxOf,
  MIN_ZOOM,
  READABLE_ZOOM,
  useGridStyle,
  useViewport,
  Viewport,
  zoomed,
} from "@/views/workflow/useViewport"
import {
  INSERT_GAP,
  InsertPlace,
  WorkflowInsertButton,
  WorkflowLinks,
} from "@/views/workflow/WorkflowLinks"
import {
  nodeTypeEntries,
  WorkflowMenu,
  WorkflowMenuState,
} from "@/views/workflow/WorkflowMenu"
import { MAP_FROM, WorkflowMiniMap } from "@/views/workflow/WorkflowMiniMap"
import { CardOutput, WorkflowNodeCard } from "@/views/workflow/WorkflowNodeCard"
import { WorkflowSearch } from "@/views/workflow/WorkflowSearch"
import { WorkflowSelectionBar } from "@/views/workflow/WorkflowSelectionBar"
import {
  commandOf,
  isTyping,
  modKeys,
  WorkflowCommand,
  WorkflowShortcuts,
} from "@/views/workflow/WorkflowShortcuts"

/** How far a pointer goes before a press becomes a drag. */
const DRAG_THRESHOLD = 4
/** How far an arrow moves the view, in pixels. */
const PAN_STEP = 60

interface Link {
  source: string
  output: string
}

/** Where a new node goes: after an output, at a point of the graph, or both. */
export interface NewNodePlace {
  after?: Link
  at?: WorkflowPosition
}

type Drag =
  | { kind: "pan"; from: WorkflowPosition; origin: Viewport }
  | { kind: "nodes"; from: WorkflowPosition; node: GraphNode; ids: string[] }
  | { kind: "link"; from: WorkflowPosition; link: Link }
  | { kind: "area"; from: WorkflowPosition }
  | { kind: "pinch"; distance: number; middle: WorkflowPosition; origin: Viewport }

/** What the graph changes in the workflow, each one step of its history. */
export interface CanvasActions {
  /** `byKeyboard`: chosen without a pointer. */
  open: (id: string, byKeyboard?: boolean) => void
  /** Selects several nodes, or one without opening it. */
  select: (ids: string[]) => void
  selectLink: (id?: string) => void
  clear: () => void
  add: (type: WorkflowNodeType, place: NewNodePlace) => void
  move: (ids: string[], by: WorkflowPosition, key?: string) => void
  connect: (source: string, output: string, target: string) => void
  remove: (ids: string[]) => void
  removeLink: (id: string) => void
  duplicate: (ids: string[]) => void
  copy: (ids: string[]) => Graph
  paste: (nodes: Graph) => void
  tidy: () => void
}

/** What the toolbar asks the canvas. */
export interface CanvasHandle {
  focus: () => void
  /** Brings the whole graph on screen, once drawn. */
  frame: () => void
  /** Brings nodes on screen, once drawn, the focus on the first one. */
  show: (ids: string[]) => void
  /** The middle of what is seen of the graph. */
  center: () => WorkflowPosition
}

interface Props {
  graph: Graph
  ordered: GraphNode[]
  problems: GraphProblems
  statuses: Record<string, WorkflowNodeStatus>
  looks: Record<string, NodeLook>
  /** The node whose detail is shown. */
  opened?: string
  /** The nodes selected together, none of them open. */
  selection: string[]
  /** The link selected. */
  selectedLink?: string
  /** What covers the canvas while a node is open, which stays beside it. */
  cover?: HTMLElement | null
  readOnly: boolean
  className?: string
  /** The height nodes are drawn at, for whoever places others. */
  heightsRef: RefObject<NodeHeights>
  handle: RefObject<CanvasHandle | null>
  actions: CanvasActions
  /** What an empty workflow says, in the middle. */
  empty: ReactNode
}

/** The graph drawn: moved and zoomed, its nodes added, dragged and linked. */
export function WorkflowCanvas({
  graph,
  ordered,
  problems,
  statuses,
  looks,
  opened,
  selection,
  selectedLink,
  cover,
  readOnly,
  className,
  heightsRef,
  handle,
  actions,
  empty,
}: Props) {
  const canvas = useRef<HTMLDivElement>(null)
  const layer = useRef<HTMLDivElement>(null)
  const heights = useNodeHeights(layer, graph.nodes)
  heightsRef.current = heights
  const pointers = useRef(new Map<number, WorkflowPosition>())
  const drag = useRef<Drag>(null)
  const dragged = useRef(false)
  const [moving, setMoving] = useState<{ ids: string[]; by: WorkflowPosition }>()
  /** The rectangle being drawn, in pixels of the canvas, and what it holds. */
  const [area, setArea] = useState<{
    from: WorkflowPosition
    to: WorkflowPosition
    ids: string[]
  }>()
  /** The output being linked: dragged from, or picked and waiting for a node. */
  const [linking, setLinking] = useState<Link>()
  const [pointer, setPointer] = useState<WorkflowPosition>()
  const [menu, setMenu] = useState<WorkflowMenuState>()
  /** The link whose "+" has the focus. */
  const [focusedLink, setFocusedLink] = useState<string>()
  const [searching, setSearching] = useState(false)
  const [helping, setHelping] = useState(false)
  const [snaps, toggleSnap] = useStoredFlag("snap", true)
  const [showsMap, toggleMap] = useStoredFlag("map", !useIsMobile())

  const view = useViewport({
    canvas,
    nodes: graph.nodes,
    ordered,
    heights,
    statuses,
    opened,
    cover,
    isHeld: () => pointers.current.size > 0,
  })
  const { viewport, setViewport, touched } = view

  const nodes = useMemo(
    () =>
      moving
        ? graph.nodes.map((node) =>
            moving.ids.includes(node.id)
              ? {
                  ...node,
                  position: {
                    x: node.position.x + moving.by.x,
                    y: node.position.y + moving.by.y,
                  },
                }
              : node
          )
        : graph.nodes,
    [graph.nodes, moving]
  )
  const byId = useMemo(() => new Map(nodes.map((node) => [node.id, node])), [nodes])
  const states = useMemo(() => linkStates(graph, statuses), [graph, statuses])
  const routes = useLinkRoutes(graph.edges, graph.nodes, nodes, moving?.ids, heights)
  const highlighted = useMemo(
    () =>
      area
        ? [...new Set([...selection, ...area.ids])]
        : opened
          ? [opened]
          : selection,
    [area, opened, selection]
  )
  const link = graph.edges.find((edge) => edge.id === (focusedLink ?? selectedLink))
  const numberOf = useMemo(
    () => new Map(ordered.map((node, index) => [node.id, index + 1])),
    [ordered]
  )
  const cards = useMemo(
    () =>
      new Map(
        graph.nodes.map((node) => [
          node.id,
          {
            warnings: nodeProblems(node, problems),
            outputs: outputsOf(node).map((output): CardOutput => {
              const edge = edgeFrom(graph, node.id, output)

              return {
                id: output,
                linked: !!edge,
                state: edge && states[edge.id],
                picked: linking?.source === node.id && linking.output === output,
              }
            }),
          },
        ])
      ),
    [graph, problems, states, linking]
  )

  /** Where a node can be added, after each node. */
  const places = useMemo(() => {
    const all = new Map<string, InsertPlace[]>()
    if (readOnly) return all
    for (const node of nodes) {
      const number = numberOf.get(node.id)
      const own = outputsOf(node).flatMap((output): InsertPlace[] => {
        const edge = edgeFrom(graph, node.id, output)
        if (edge) {
          return routes[edge.id]
            ? [
                {
                  source: node.id,
                  output,
                  edge: edge.id,
                  at: routes[edge.id].middle,
                  label: translate(
                    "Insert a node between steps {{from}} and {{to}}",
                    {
                      from: number,
                      to: numberOf.get(edge.target),
                    }
                  ),
                },
              ]
            : []
        }
        const { x, y } = outputAnchor(node, output, heights[node.id])

        return [
          {
            source: node.id,
            output,
            at: { x, y: y + INSERT_GAP },
            label: translate("Add a node after “{{output}}” of step {{number}}", {
              output: outputLabel(node, output),
              number,
            }),
          },
        ]
      })
      all.set(node.id, own)
    }

    return all
  }, [readOnly, nodes, graph, routes, heights, numberOf])

  const local = (event: { clientX: number; clientY: number }) => {
    const box = canvas.current!.getBoundingClientRect()

    return { x: event.clientX - box.left, y: event.clientY - box.top }
  }
  const toGraph = ({ x, y }: WorkflowPosition) => ({
    x: (x - viewport.x) / viewport.zoom,
    y: (y - viewport.y) / viewport.zoom,
  })
  const elementOf = (id: string) =>
    Array.from(
      layer.current?.querySelectorAll<HTMLElement>("[data-node-id]") ?? []
    ).find((element) => element.dataset.nodeId === id)
  const focusCanvas = () => canvas.current?.focus({ preventScroll: true })

  const stopLinking = () => {
    setLinking(undefined)
    setPointer(undefined)
  }

  /** What an action is about: what is selected, else what has the focus. */
  const targetsOf = (id?: string) =>
    selection.length > 0 ? selection : id ? [id] : opened ? [opened] : []

  const search = () => setSearching(true)

  /* ---------------------------------------------------------------------- */
  /* Menus                                                                  */
  /* ---------------------------------------------------------------------- */

  const openAddMenu = (anchor: WorkflowMenuState["anchor"], place: NewNodePlace) =>
    setMenu({
      anchor,
      label: translate("Add a node"),
      groups: [{ entries: nodeTypeEntries((type) => actions.add(type, place)) }],
    })

  /** Adds after a node: on its first free output, else in the way of its first. */
  const addAfter = (node: GraphNode): NewNodePlace => {
    const outputs = outputsOf(node)
    const output = outputs.find((id) => !edgeFrom(graph, node.id, id)) ?? outputs[0]

    return { after: { source: node.id, output } }
  }

  const rewire = (edge: GraphEdge) => {
    setPointer(undefined)
    setLinking({ source: edge.source, output: edge.output })
  }

  const selectionActions = (ids: string[]) => [
    {
      label: translate("Duplicate"),
      icon: CopyPlus,
      keys: modKeys("D"),
      run: () => actions.duplicate(ids),
    },
    {
      label: translate("Copy"),
      icon: Copy,
      keys: modKeys("C"),
      run: () => void actions.copy(ids),
    },
    {
      label: translate("Cut"),
      icon: Scissors,
      keys: modKeys("X"),
      run: () => {
        actions.copy(ids)
        actions.remove(ids)
      },
    },
    {
      label: translate("Delete"),
      icon: Trash2,
      keys: translate("Del"),
      destructive: true,
      run: () => actions.remove(ids),
    },
  ]

  const linkActions = (edge: GraphEdge) => [
    {
      label: translate("Change where it leads"),
      icon: Waypoints,
      keys: "R",
      run: () => {
        rewire(edge)
        focusCanvas()
      },
    },
    {
      label: translate("Delete the link"),
      icon: Trash2,
      keys: translate("Del"),
      destructive: true,
      run: () => actions.removeLink(edge.id),
    },
  ]

  const openNodeMenu = (anchor: WorkflowMenuState["anchor"], node: GraphNode) => {
    const several = selection.length > 1 && selection.includes(node.id)
    if (several) {
      setMenu({
        anchor,
        label: translate("{{count}} selected", { count: selection.length }),
        groups: [{ entries: selectionActions(selection) }],
      })
      return
    }
    const isSelected = selection.includes(node.id)
    setMenu({
      anchor,
      label: translate("Actions"),
      groups: [
        {
          entries: [
            {
              label: translate("Open"),
              icon: PanelRightOpen,
              keys: translate("Enter"),
              run: () => actions.open(node.id, true),
            },
            {
              label: isSelected
                ? translate("Remove from the selection")
                : translate("Add to the selection"),
              icon: SquareDashedMousePointer,
              keys: `${translate("Shift")} + ${translate("Enter")}`,
              run: () => toggle(node.id),
            },
          ],
        },
        {
          label: translate("Add a node after"),
          entries: nodeTypeEntries((type) => actions.add(type, addAfter(node))),
        },
        { entries: selectionActions([node.id]) },
      ],
    })
  }

  const openLinkMenu = (anchor: WorkflowMenuState["anchor"], edge: GraphEdge) =>
    setMenu({
      anchor,
      label: translate("Actions"),
      groups: [
        {
          label: translate("Insert a node"),
          entries: nodeTypeEntries((type) => actions.add(type, { after: edge })),
        },
        { entries: linkActions(edge) },
      ],
    })

  const handleContextMenu = (event: MouseEvent) => {
    const target = event.target as HTMLElement
    // A link of the application's has the browser's menu.
    if (readOnly || !canvas.current?.contains(target)) return
    if (target.closest("a[href], input, textarea")) return
    const held = target.closest<HTMLElement>("[data-edge-id], [data-node-id]")
    if (!held) return
    const box = target.getBoundingClientRect()
    // Asked from the keyboard, the event comes from nowhere in particular.
    const anchor =
      event.clientX >= box.left &&
      event.clientX <= box.right &&
      event.clientY >= box.top &&
      event.clientY <= box.bottom &&
      event.button === 2
        ? { x: event.clientX, y: event.clientY }
        : held
    const edge = graph.edges.find((other) => other.id === held.dataset.edgeId)
    const node = byId.get(held.dataset.nodeId ?? "")
    if (!edge && !node) return
    event.preventDefault()
    stopLinking()
    if (edge) {
      actions.selectLink(edge.id)
      openLinkMenu(anchor, edge)
    } else if (node) {
      openNodeMenu(anchor, node)
    }
  }

  /* ---------------------------------------------------------------------- */
  /* Pointers                                                               */
  /* ---------------------------------------------------------------------- */

  const pinchState = () => {
    const [a, b] = [...pointers.current.values()]

    return {
      distance: Math.hypot(a.x - b.x, a.y - b.y) || 1,
      middle: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    }
  }

  const handlePointerDown = (event: PointerEvent) => {
    const target = event.target as HTMLElement
    if (event.button !== 0 || !canvas.current?.contains(target)) return
    if (target.closest("[data-canvas-controls]")) return
    const from = local(event)
    // No other pointer is down: one released out of sight is forgotten.
    if (event.isPrimary) pointers.current.clear()
    pointers.current.set(event.pointerId, from)
    dragged.current = false

    if (pointers.current.size === 2) {
      setMoving(undefined)
      setArea(undefined)
      drag.current = { kind: "pinch", ...pinchState(), origin: viewport }
      return
    }

    const id = target.closest<HTMLElement>("[data-node-id]")?.dataset.nodeId
    const output = target.closest<HTMLElement>("[data-output]")?.dataset.output
    const rewired = target.closest("[data-rewire]")
    const node = id ? byId.get(id) : undefined
    if (readOnly) {
      drag.current = { kind: "pan", from, origin: viewport }
    } else if (rewired && link) {
      drag.current = { kind: "link", from, link }
    } else if (node && output) {
      drag.current = { kind: "link", from, link: { source: node.id, output } }
    } else if (node) {
      const ids = selection.includes(node.id) ? selection : [node.id]
      drag.current = { kind: "nodes", from, node, ids }
    } else if (event.shiftKey) {
      drag.current = { kind: "area", from }
    } else {
      drag.current = { kind: "pan", from, origin: viewport }
    }
  }

  const handlePointerMove = (event: PointerEvent) => {
    const at = local(event)
    const current = drag.current
    // An output picked without dragging: its link follows the mouse.
    if (!current) {
      if (linking && !menu) setPointer(at)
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
    } else if (current.kind === "nodes") {
      const { node, ids } = current
      const wanted = {
        x: Math.round(node.position.x + dx / viewport.zoom),
        y: Math.round(node.position.y + dy / viewport.zoom),
      }
      const { x, y } = snaps ? snapToGrid(node, wanted) : wanted
      const by = { x: x - node.position.x, y: y - node.position.y }
      // From one line of the grid to the next, there is nothing to draw.
      setMoving((last) =>
        last?.by.x === by.x && last.by.y === by.y ? last : { ids, by }
      )
    } else if (current.kind === "area") {
      const [a, b] = [toGraph(current.from), toGraph(at)]
      const ids = graph.nodes
        .filter((node) => {
          const box = boxOf(node, heights)

          return (
            box.left < Math.max(a.x, b.x) &&
            box.right > Math.min(a.x, b.x) &&
            box.top < Math.max(a.y, b.y) &&
            box.bottom > Math.min(a.y, b.y)
          )
        })
        .map((node) => node.id)
      setArea({ from: current.from, to: at, ids })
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
    const cancelled = event.type === "pointercancel"

    if (current.kind === "nodes" && moving && !cancelled) {
      actions.move(moving.ids, moving.by)
    }
    setMoving(undefined)

    if (current.kind === "area") {
      if (area && !cancelled && highlighted.length > 0) actions.select(highlighted)
      setArea(undefined)
    }

    if (current.kind === "link") {
      const { source, output } = current.link
      const under = document.elementFromPoint?.(event.clientX, event.clientY)
      const target = under?.closest<HTMLElement>("[data-node-id]")?.dataset.nodeId
      if (cancelled || target || !under || !canvas.current?.contains(under)) {
        if (target && target !== source && !cancelled) {
          actions.connect(source, output, target)
        }
        stopLinking()
        return
      }
      // Let go in the empty: the link waits for the node to create there.
      openAddMenu(
        { x: event.clientX, y: event.clientY },
        { after: current.link, at: toGraph(local(event)) }
      )
    }
  }

  /* ---------------------------------------------------------------------- */
  /* Nodes and links                                                        */
  /* ---------------------------------------------------------------------- */

  const toggle = (id: string) => {
    // The node open is selected already: the others join it.
    const current = opened ? [opened] : selection
    const next = current.includes(id)
      ? current.filter((other) => other !== id)
      : [...current, id]
    if (next.length > 0) actions.select(next)
    else actions.clear()
  }

  const events = {
    choose: (id: string, byKeyboard: boolean, extend: boolean) => {
      if (dragged.current) return
      if (linking) {
        if (linking.source !== id) {
          actions.connect(linking.source, linking.output, id)
        }
        stopLinking()
        if (linking.source !== id) return
      }
      if (extend && !readOnly) toggle(id)
      else actions.open(id, byKeyboard)
    },
    focusNode: (id: string) => view.revealNode(id),
    pickOutput: (id: string, output: string) => {
      if (dragged.current) return
      setPointer(undefined)
      setLinking(
        linking?.source === id && linking.output === output
          ? undefined
          : { source: id, output }
      )
    },
    insert: (source: string, output: string, button: Element) => {
      if (dragged.current) return
      stopLinking()
      openAddMenu(button, { after: { source, output } })
    },
    focusInsert: ({ x, y }: WorkflowPosition, edge?: string) => {
      setFocusedLink(edge)
      view.reveal({ left: x - 16, right: x + 16, top: y - 16, bottom: y + 4 })
    },
  }
  // What the cards and the links are given never changes, for them not to be
  // drawn again each time the view moves.
  const latest = useRef(events)
  latest.current = events
  const choose = useCallback(
    (id: string, byKeyboard: boolean, extend: boolean) =>
      latest.current.choose(id, byKeyboard, extend),
    []
  )
  const focusNode = useCallback((id: string) => latest.current.focusNode(id), [])
  const pickOutput = useCallback(
    (id: string, output: string) => latest.current.pickOutput(id, output),
    []
  )
  const insert = useCallback(
    (source: string, output: string, button: Element) =>
      latest.current.insert(source, output, button),
    []
  )
  const focusInsert = useCallback(
    (at: WorkflowPosition, edge?: string) => latest.current.focusInsert(at, edge),
    []
  )
  const blurInsert = useCallback(() => setFocusedLink(undefined), [])

  /* ---------------------------------------------------------------------- */
  /* Keyboard                                                               */
  /* ---------------------------------------------------------------------- */

  const run = (command: WorkflowCommand, id?: string, button?: Element) => {
    const targets = targetsOf(id)
    const node = targets.length === 1 ? byId.get(targets[0]) : undefined
    const element = node && elementOf(node.id)
    switch (command) {
      case "add":
        if (button instanceof HTMLElement) button.click()
        else if (node && element) openAddMenu(element, addAfter(node))
        else if (canvas.current) {
          const at = view.center()
          const box = canvas.current.getBoundingClientRect()
          openAddMenu(
            {
              x: box.left + viewport.x + at.x * viewport.zoom,
              y: box.top + viewport.y + at.y * viewport.zoom,
            },
            { at }
          )
        }
        break
      case "remove":
        if (link && !id) actions.removeLink(link.id)
        else if (targets.length > 0) actions.remove(targets)
        break
      case "duplicate":
        if (targets.length > 0) actions.duplicate(targets)
        break
      case "selectAll":
        if (graph.nodes.length > 0) actions.select(graph.nodes.map((n) => n.id))
        break
      case "rewire":
        if (link) rewire(link)
        break
      case "tidy":
        actions.tidy()
        break
      case "snap":
        toggleSnap()
        break
      case "map":
        toggleMap()
        break
      case "search":
        search()
        break
      case "help":
        setHelping(true)
        break
      case "zoomIn":
        view.zoomBy(1.2)
        break
      case "zoomOut":
        view.zoomBy(1 / 1.2)
        break
      case "frame":
        frame()
    }
  }

  const frame = () => {
    touched.current = true
    view.frameGraph(MIN_ZOOM, true)
  }

  const handleKeyDown = (event: KeyboardEvent) => {
    const target = event.target as HTMLElement
    // A menu or a window opened from here is not the graph.
    if (!canvas.current?.contains(target)) return
    // A click made with the keyboard is not the end of the last drag.
    dragged.current = false
    // What is typed, and what the application drew in a node, is not for us.
    if (isTyping(target)) return
    if (target.closest('[data-slot="workflow-node-footer"]')) return
    const id = target.closest<HTMLElement>("[data-node-id]")?.dataset.nodeId
    const node = id ? byId.get(id) : undefined

    if (event.key === "Escape") {
      if (linking) stopLinking()
      else if (!opened && (selection.length > 0 || selectedLink)) actions.clear()
      else return
      event.stopPropagation()
      return
    }

    const arrows: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    }
    const arrow = arrows[event.key]
    if (arrow && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault()
      const [dx, dy] = arrow
      const times = event.shiftKey ? 4 : 1
      const ids = readOnly ? [] : selection.length > 0 ? selection : id ? [id] : []
      const lead = node && ids.includes(node.id) ? node : byId.get(ids[0] ?? "")
      if (!lead) {
        view.panBy(-dx * PAN_STEP * times, -dy * PAN_STEP * times)
        return
      }
      const step = (snaps ? GRID : 1) * times
      const wanted = {
        x: lead.position.x + dx * step,
        y: lead.position.y + dy * step,
      }
      const { x, y } = snaps ? snapToGrid(lead, wanted) : wanted
      actions.move(
        ids,
        // Along the arrow only, a node off the grid included.
        { x: dx && x - lead.position.x, y: dy && y - lead.position.y },
        `move:${ids.join()}`
      )
      return
    }

    // Shift with Enter or Space is Shift with a click.
    const onCard = target.closest("[data-node-card]")
    if (node && onCard && event.shiftKey && /^( |Enter)$/.test(event.key)) {
      event.preventDefault()
      choose(node.id, true, true)
      return
    }

    const command = commandOf(event, readOnly)
    if (!command) return
    event.preventDefault()
    run(command, id, target.closest("[data-insert]") ?? undefined)
  }

  useClipboardKeys({
    isActive: () => {
      const focused = document.activeElement

      return (
        !readOnly &&
        !!focused &&
        !!canvas.current?.contains(focused) &&
        !isTyping(focused)
      )
    },
    copy: () => {
      const targets = targetsOf(focusedNode())

      return targets.length > 0 ? actions.copy(targets) : undefined
    },
    cut: () => {
      const targets = targetsOf(focusedNode())
      if (targets.length === 0) return undefined
      const copied = actions.copy(targets)
      actions.remove(targets)

      return copied
    },
    paste: actions.paste,
  })
  const focusedNode = () =>
    document.activeElement?.closest<HTMLElement>("[data-node-id]")?.dataset.nodeId

  /* ---------------------------------------------------------------------- */
  /* What the toolbar asks                                                  */
  /* ---------------------------------------------------------------------- */

  const show = (ids: string[]) => {
    const boxes = nodes
      .filter((node) => ids.includes(node.id))
      .map((node) => boxOf(node, heights))
    if (boxes.length === 0) return
    view.reveal(boundsOf(boxes))
    elementOf(ids[0])?.querySelector("button")?.focus({ preventScroll: true })
  }
  const drawn = useRef({ frame, show, center: view.center })
  drawn.current = { frame, show, center: view.center }
  useImperativeHandle(
    handle,
    () => ({
      focus: focusCanvas,
      // On the next frame: what was just changed is drawn by then.
      frame: () => requestAnimationFrame(() => drawn.current.frame()),
      show: (ids) => requestAnimationFrame(() => drawn.current.show(ids)),
      center: () => drawn.current.center(),
    }),
    []
  )

  const goTo = (id: string) => {
    const node = byId.get(id)
    if (!node) return
    const { left, top, right, bottom } = boxOf(node, heights)
    view.centerOn(
      { x: (left + right) / 2, y: (top + bottom) / 2 },
      true,
      READABLE_ZOOM
    )
    setSearching(false)
    if (readOnly) actions.clear()
    else actions.select([id])
    elementOf(id)?.querySelector("button")?.focus({ preventScroll: true })
  }

  const isEmpty = graph.nodes.length === 0
  useEffect(() => {
    if (isEmpty) setLinking(undefined)
  }, [isEmpty])

  const linkSource = linking && byId.get(linking.source)
  const gridStyle = useGridStyle(viewport)
  const hasMap = graph.nodes.length >= MAP_FROM
  const selected = selection.length > 0 && !opened
  const selectedEdge = graph.edges.find((edge) => edge.id === selectedLink)

  return (
    <div
      ref={canvas}
      role="group"
      aria-label={translate("Graph")}
      tabIndex={0}
      className={cn(
        "relative h-[max(min(36rem,80dvh),calc(100dvh-var(--workflow-top,20rem)-3rem))] min-h-96 cursor-grab touch-none overflow-clip rounded-xl border bg-muted/40 outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 active:cursor-grabbing",
        area && "cursor-crosshair active:cursor-crosshair",
        className
      )}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onContextMenu={handleContextMenu}
      // A link in a footer is not carried away when its node is dragged by it.
      onDragStart={(event) => event.preventDefault()}
      onClick={(event) => {
        const target = event.target as HTMLElement
        if (dragged.current || !canvas.current?.contains(target)) return
        const edge =
          target.closest<HTMLElement>("path[data-edge-id]")?.dataset.edgeId
        if (edge) {
          stopLinking()
          actions.selectLink(edge)
          return
        }
        if (target.closest("[data-node-id], [data-canvas-controls], [data-insert]"))
          return
        stopLinking()
        actions.clear()
      }}
      onKeyDown={handleKeyDown}
    >
      <div
        aria-hidden="true"
        data-slot="workflow-grid"
        className={cn(
          "pointer-events-none absolute inset-0 bg-[radial-gradient(circle,currentColor_1px,transparent_1.5px)] text-muted-foreground/25",
          viewport.glide &&
            "transition-[background-position,background-size] duration-300 ease-out motion-reduce:transition-none"
        )}
        style={gridStyle}
      />
      <div
        ref={layer}
        className={cn(
          "absolute top-0 left-0 origin-top-left",
          viewport.glide &&
            "transition-transform duration-300 ease-out motion-reduce:transition-none"
        )}
        style={
          {
            transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
            "--workflow-line": 1 / Math.min(Math.max(viewport.zoom, 0.5), 1),
          } as React.CSSProperties
        }
      >
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-0 size-px overflow-visible"
        >
          <WorkflowLinks
            edges={graph.edges}
            routes={routes}
            states={states}
            near={highlighted}
            selected={link?.id}
            rewired={linking && edgeFrom(graph, linking.source, linking.output)?.id}
            readOnly={readOnly}
          />
          {linkSource && pointer && (
            <path
              className="fill-none stroke-ring"
              strokeDasharray="6 4"
              style={{ strokeWidth: "calc(var(--workflow-line) * 2px)" }}
              d={roundedPath(
                routeLink(
                  outputAnchor(linkSource, linking.output, heights[linkSource.id]),
                  toGraph(pointer)
                )
              )}
            />
          )}
        </svg>

        {ordered.map((entry, index) => {
          const node = byId.get(entry.id)
          const card = cards.get(entry.id)
          if (!node || !card) return null

          return (
            <Fragment key={node.id}>
              <WorkflowNodeCard
                node={node}
                number={index + 1}
                look={looks[node.id]}
                status={statuses[node.id]}
                warnings={card.warnings}
                outputs={card.outputs}
                opened={node.id === opened}
                selected={highlighted.includes(node.id)}
                target={!!linking && linking.source !== node.id}
                readOnly={readOnly}
                onChoose={choose}
                onFocus={focusNode}
                onOutput={pickOutput}
              />
              {places.get(node.id)?.map(({ at, ...place }) => (
                <WorkflowInsertButton
                  key={place.output}
                  {...place}
                  x={at.x}
                  y={at.y}
                  selected={!!place.edge && place.edge === link?.id}
                  onInsert={insert}
                  onFocus={focusInsert}
                  onBlur={blurInsert}
                />
              ))}
            </Fragment>
          )
        })}

        {!readOnly && selectedEdge && routes[selectedEdge.id] && (
          <span
            data-rewire
            aria-hidden="true"
            title={translate("Drag it to another node")}
            className="absolute grid size-8 -translate-1/2 cursor-grab touch-none place-items-center"
            style={{
              left: routes[selectedEdge.id].end.x,
              top: routes[selectedEdge.id].end.y - 5,
            }}
          >
            <span className="size-3.5 rounded-full border-2 border-ring bg-background" />
          </span>
        )}
      </div>

      {area && (
        <span
          aria-hidden="true"
          data-slot="workflow-area"
          className="pointer-events-none absolute rounded-sm border border-ring bg-ring/10"
          style={{
            left: Math.min(area.from.x, area.to.x),
            top: Math.min(area.from.y, area.to.y),
            width: Math.abs(area.to.x - area.from.x),
            height: Math.abs(area.to.y - area.from.y),
          }}
        />
      )}

      {isEmpty && (
        <div
          data-canvas-controls
          className="absolute inset-0 m-auto flex h-fit w-fit max-w-full cursor-default flex-col items-center gap-3 p-4 text-center"
        >
          {empty}
        </div>
      )}

      {linking && !menu ? (
        <p
          role="status"
          className={cn(
            SOLID_POPOVER,
            "absolute inset-x-2 top-2 mx-auto w-fit max-w-[calc(100%-1rem)] rounded-lg border px-3 py-2 text-center text-sm shadow-md"
          )}
        >
          <Trans>Choose the node to link to — Escape cancels.</Trans>
        </p>
      ) : !readOnly && selected ? (
        <WorkflowSelectionBar
          actions={selectionActions(selection)}
          onClear={actions.clear}
        >
          {translate("{{count}} selected", { count: selection.length })}
        </WorkflowSelectionBar>
      ) : !readOnly && selectedEdge ? (
        <WorkflowSelectionBar
          actions={linkActions(selectedEdge)}
          onClear={actions.clear}
        >
          {translate("Link from step {{from}} to step {{to}}", {
            from: numberOf.get(selectedEdge.source),
            to: numberOf.get(selectedEdge.target),
          })}
        </WorkflowSelectionBar>
      ) : null}

      {searching && (
        <WorkflowSearch
          ordered={ordered}
          onPick={goTo}
          onClose={() => {
            setSearching(false)
            focusCanvas()
          }}
        />
      )}

      <div
        data-canvas-controls
        className="absolute bottom-2 left-2 flex max-w-[calc(100%-1rem)] cursor-default flex-col items-start gap-2"
      >
        {hasMap && showsMap && (
          <WorkflowMiniMap
            nodes={nodes}
            heights={heights}
            selected={highlighted}
            viewport={viewport}
            size={view.size}
            onGo={view.centerOn}
          />
        )}
        <div
          className={cn(
            SOLID_POPOVER,
            "flex max-w-full items-center gap-0.5 rounded-lg border p-1 shadow-sm"
          )}
        >
          <CanvasButton label={translate("Zoom out")} onClick={() => run("zoomOut")}>
            <Minus />
          </CanvasButton>
          <span className="w-11 text-center text-xs tabular-nums">
            {Math.round(viewport.zoom * 100)} %
          </span>
          <CanvasButton label={translate("Zoom in")} onClick={() => run("zoomIn")}>
            <Plus />
          </CanvasButton>
          <CanvasButton label={translate("Center the graph")} onClick={frame}>
            <Maximize />
          </CanvasButton>
          <CanvasButton
            label={translate("Search a node")}
            keys="/"
            pressed={searching}
            onClick={() => (searching ? setSearching(false) : search())}
          >
            <Search />
          </CanvasButton>
          {hasMap && (
            <CanvasButton
              label={translate("Mini-map")}
              keys="M"
              pressed={showsMap}
              onClick={toggleMap}
            >
              <MapIcon />
            </CanvasButton>
          )}
          {!readOnly && (
            <>
              <CanvasButton
                label={translate("Align on the grid")}
                keys="G"
                pressed={snaps}
                onClick={toggleSnap}
              >
                <Magnet />
              </CanvasButton>
              <CanvasButton
                label={translate("Keyboard shortcuts")}
                keys="?"
                onClick={() => setHelping(true)}
              >
                <CircleQuestionMark />
              </CanvasButton>
            </>
          )}
        </div>
      </div>

      <WorkflowMenu
        menu={menu}
        onClose={() => {
          setMenu(undefined)
          stopLinking()
        }}
      />
      {!readOnly && <WorkflowShortcuts open={helping} onOpenChange={setHelping} />}
    </div>
  )
}

/** A button of the bar at the bottom of the graph. */
function CanvasButton({
  label,
  keys,
  pressed,
  onClick,
  children,
}: {
  label: string
  keys?: string
  pressed?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <Button
      variant={pressed ? "secondary" : "ghost"}
      size="icon-sm"
      aria-label={label}
      aria-pressed={pressed}
      title={keys ? `${label} (${keys})` : label}
      onClick={onClick}
    >
      {children}
    </Button>
  )
}
