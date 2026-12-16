import {
  createContext,
  Fragment,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type DragEvent,
  type FC,
} from "react"
import { ActionList } from "react-data-form"
import { Trans, translate } from "react-mini-i18n"
import { getIdFromIri } from "jsonld-item"
import { GripVertical, LayoutGrid, PanelsTopLeft, Plus, X } from "lucide-react"
import type { ListComponentPropsInterface, RowInterface } from "@/ViewResource"
import type { TileComponentProps, TilesLayoutOptions } from "@/layout/layout"
import { useLayout } from "@/layout/useLayout"
import useCurrentViewResourceContext from "@/provider/useCurrentViewResourceContext"
import ViewResourceContextProvider from "@/provider/ViewResourceContextProvider"
import getIdFromObject from "@/internal/id/getIdFromObject"
import { getRecordTitle } from "@/internal/object/getRecordTitle"
import {
  tilesHeightOf,
  TILES_MIN_HEIGHT,
} from "@/views/list/component/tiles/tilesHeight"
import { useIsMobile } from "@/internal/browser/useIsMobile"
import { cn } from "@/ui/cn"
import { Button } from "@/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/ui/popover"
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/ui/resizable"
import ListPagination from "@/views/list/component/ListPagination"
import { DefaultRowComponent } from "@/views/list/component/DefaultRowComponent"
import { rowKey } from "@/views/list/component/rowKey"
import {
  addTile,
  applyGrid,
  closeTile,
  countTiles,
  createGrid,
  dropZoneAt,
  findTile,
  leavesOf,
  moveTile,
  openInTile,
  resizeSplit,
  splitTile,
  targetTileFor,
  TILE_GRIDS,
  parseGrid,
  type TileDropZone,
  type TileLeaf,
  type TileNode,
  type TilesGrid,
  type TilesState,
} from "@/views/list/component/tiles/tilesModel"
import { useTilesState } from "@/views/list/component/tiles/useTilesState"

/**
 * The type a drag carries a record of `resourceId` under: one per resource, so
 * a workspace only takes the records of its own resource — a row of another
 * list dragged over it is refused before it is dropped.
 */
export function tilesDragType(resourceId: string): string {
  const slug = resourceId
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
  return `application/x-react-resource-view-${slug || "resource"}`
}

interface TilesContextValue {
  state: TilesState
  maxTiles: number
  dragType: string
  tileDragType: string
  /** A drag of this resource is under way: the panels show where to drop. */
  dragging: boolean
  rowOf: (record: string | undefined) => RowInterface | undefined
  titleOf: (record: string | undefined) => string | undefined
  numberOf: (tileId: string) => number
  open: (record: string, tileId?: string) => void
  split: (
    tileId: string,
    edge: Exclude<TileDropZone, "center">,
    record: string
  ) => void
  close: (tileId: string) => void
  move: (fromId: string, toId: string, zone: TileDropZone) => void
  activate: (tileId: string) => void
  resize: (splitId: string, sizes: number[]) => void
  startDrag: (message: string) => void
  endDrag: () => void
}

const TilesContext = createContext<TilesContextValue | null>(null)

function useTiles(): TilesContextValue {
  const context = useContext(TilesContext)
  if (!context) throw new Error("A panel is drawn inside ListTiles.")
  return context
}

/** The grid the workspace is in, when it is still one — nothing once a panel was split. */
function gridOf(root: TileNode): TilesGrid | undefined {
  if (root.kind === "tile") return "1x1"
  const allLeaves = (nodes: TileNode[]) =>
    nodes.every((node) => node.kind === "tile")
  if (allLeaves(root.children)) {
    return root.direction === "row"
      ? `1x${root.children.length}`
      : `${root.children.length}x1`
  }
  if (root.direction !== "column") return undefined
  const columns = root.children.map((child) =>
    child.kind === "split" && child.direction === "row" && allLeaves(child.children)
      ? child.children.length
      : -1
  )
  return columns.every((count) => count > 1 && count === columns[0])
    ? `${root.children.length}x${columns[0]}`
    : undefined
}

/**
 * A workspace of panels beside the list: a record dragged onto a panel opens
 * in it, onto a panel's edge splits that panel. The panels are resized by
 * their handles, moved by their header and closed by their button; the
 * workspace starts from `grid` and is kept as `persist` says.
 */
export default function ListTiles({ rows = [] }: ListComponentPropsInterface) {
  const layout = useLayout<TilesLayoutOptions>()
  const options = layout.options
  const currentResource = useCurrentViewResourceContext()
  const resourceId = currentResource.resource["@id"]
  const isMobile = useIsMobile()
  const maxTiles = options.maxTiles ?? 6
  const grid = options.grid ?? "1x2"
  const EmptyComponent = options.emptyState ?? DefaultEmptyState
  const heightOption = options.height ?? "fill"
  const rootRef = useRef<HTMLDivElement>(null)
  const [height, setHeight] = useState<string | undefined>(undefined)

  // "fill" is measured from where the workspace really starts, again when the
  // window resizes or the content above it changes size.
  useLayoutEffect(() => {
    const root = rootRef.current
    if (!root) return
    const measure = () =>
      setHeight(
        tilesHeightOf(
          heightOption,
          root.getBoundingClientRect().top,
          window.innerHeight
        )
      )
    measure()
    if (heightOption !== "fill") return
    window.addEventListener("resize", measure)
    const observer =
      typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(measure)
    observer?.observe(document.body)
    return () => {
      window.removeEventListener("resize", measure)
      observer?.disconnect()
    }
  }, [heightOption])

  const [state, setState] = useTilesState({
    key: `${resourceId}:${layout.id || "tiles"}`,
    persist: options.persist ?? "storage",
    ownsUrl: !currentResource.parentResource,
    maxTiles,
    initial: () => createGrid(grid),
  })
  const [announcement, setAnnouncement] = useState("")
  const [dragging, setDragging] = useState(false)
  // On a phone: the list, or one of the panels.
  const [mobileTab, setMobileTab] = useState<string>("list")

  const dragType = tilesDragType(resourceId)
  const tileDragType = `${dragType}-panel`

  const recordOf = (row: RowInterface): string | undefined =>
    getIdFromObject(row.data, false, currentResource.resource) ?? undefined
  // An IRI after a drag, a bare id from the URL: compared normalised.
  const rowOf = (record: string | undefined) =>
    record
      ? rows.find((row) => {
          const id = recordOf(row)
          return id !== undefined && getIdFromIri(id) === getIdFromIri(record)
        })
      : undefined
  const titleOf = (record: string | undefined) =>
    getRecordTitle(rowOf(record)?.data, currentResource.view?.titleField) ??
    (record ? getIdFromIri(record) : undefined)
  const numberOf = (tileId: string) =>
    leavesOf(state.root).findIndex((leaf) => leaf.id === tileId) + 1

  const announce = (message: string) => setAnnouncement(message)

  const open = (record: string, tileId?: string) => {
    const target = tileId ?? targetTileFor(state, record)
    const next = openInTile(state, target, record)
    setState(next)
    setMobileTab(target)
    announce(
      translate("{{title}} opened in panel {{number}}", {
        title: titleOf(record) ?? "",
        number: leavesOf(next.root).findIndex((leaf) => leaf.id === target) + 1,
      })
    )
  }

  const openInNewTile = (record: string) => {
    const added = addTile(state)
    setState(openInTile(added.state, added.tileId, record))
    setMobileTab(added.tileId)
    announce(
      translate("{{title}} opened in panel {{number}}", {
        title: titleOf(record) ?? "",
        number: countTiles(added.state),
      })
    )
  }

  const context: TilesContextValue = {
    state,
    maxTiles,
    dragType,
    tileDragType,
    dragging,
    rowOf,
    titleOf,
    numberOf,
    open,
    split: (tileId, edge, record) => {
      if (countTiles(state) >= maxTiles) return open(record, tileId)
      const result = splitTile(state, tileId, edge, record)
      setState(result.state)
      setMobileTab(result.tileId)
      announce(
        translate("Panel split: {{title}} opened in panel {{number}}", {
          title: titleOf(record) ?? "",
          number:
            leavesOf(result.state.root).findIndex(
              (leaf) => leaf.id === result.tileId
            ) + 1,
        })
      )
    },
    close: (tileId) => {
      const number = numberOf(tileId)
      const next = closeTile(state, tileId)
      setState(next)
      if (mobileTab === tileId) setMobileTab(next.active ?? "list")
      announce(translate("Panel {{number}} closed", { number }))
    },
    move: (fromId, toId, zone) => {
      if (fromId === toId) return
      setState(moveTile(state, fromId, toId, zone))
      announce(translate("Panel moved"))
    },
    activate: (tileId) => {
      if (state.active !== tileId) setState({ ...state, active: tileId })
    },
    resize: (splitId, sizes) => setState(resizeSplit(state, splitId, sizes)),
    startDrag: (message) => {
      setDragging(true)
      announce(message)
    },
    endDrag: () => setDragging(false),
  }

  const tiles = leavesOf(state.root)
  const tileCount = tiles.length
  const currentGrid = gridOf(state.root)
  const grids = TILE_GRIDS.filter((candidate) => {
    const parsed = parseGrid(candidate)!
    return parsed.rows * parsed.columns <= maxTiles
  })

  const list = (
    <TilesList
      rows={rows}
      recordOf={recordOf}
      onOpen={(record) => open(record)}
      onOpenIn={(record, tileId) => open(record, tileId)}
      onOpenInNew={openInNewTile}
    />
  )

  const toolbar = (
    <div className="flex flex-wrap items-center gap-2">
      <div
        role="group"
        aria-label={translate("Grid")}
        className="flex items-center gap-1 rounded-lg bg-muted p-1"
      >
        <LayoutGrid className="mx-1 size-4 text-muted-foreground" aria-hidden />
        {grids.map((candidate) => (
          <Button
            key={candidate}
            type="button"
            size="sm"
            variant={currentGrid === candidate ? "default" : "ghost"}
            aria-pressed={currentGrid === candidate}
            aria-label={translate("Grid {{grid}}", { grid: candidate })}
            className="h-7 px-2 tabular-nums"
            onClick={() => {
              setState(applyGrid(state, candidate))
              announce(translate("Grid {{grid}}", { grid: candidate }))
            }}
          >
            {candidate.replace("x", "×")}
          </Button>
        ))}
      </div>
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={tileCount >= maxTiles}
        onClick={() => {
          const added = addTile(state)
          setState(added.state)
          setMobileTab(added.tileId)
          announce(translate("Panel {{number}} added", { number: tileCount + 1 }))
        }}
      >
        <Plus />
        <Trans>Add a panel</Trans>
      </Button>
    </div>
  )

  return (
    <TilesContext.Provider value={context}>
      <div
        ref={rootRef}
        data-slot="tiles"
        className="flex flex-col gap-3"
        style={{
          height,
          minHeight: heightOption === "auto" ? undefined : TILES_MIN_HEIGHT,
        }}
      >
        <div role="status" aria-live="polite" className="sr-only">
          {announcement}
        </div>
        {isMobile ? (
          <div className="flex min-h-0 flex-1 flex-col gap-3">
            <div
              role="tablist"
              aria-label={translate("Panels")}
              className="flex gap-1 overflow-x-auto [scrollbar-width:thin] [scrollbar-color:var(--border)_transparent] rounded-lg bg-muted p-1"
            >
              {[
                { id: "list", label: translate("List") },
                ...tiles.map((tile, index) => ({
                  id: tile.id,
                  label:
                    titleOf(tile.record) ??
                    translate("Panel {{number}}", { number: index + 1 }),
                })),
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={mobileTab === tab.id}
                  onClick={() => setMobileTab(tab.id)}
                  className={cn(
                    "shrink-0 max-w-40 truncate rounded-md px-3 py-1.5 text-sm",
                    mobileTab === tab.id
                      ? "bg-background font-medium shadow-sm"
                      : "text-muted-foreground"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            {mobileTab === "list" || !findTile(state, mobileTab) ? (
              <div className="flex min-h-0 flex-1 flex-col gap-3">
                {toolbar}
                {list}
              </div>
            ) : (
              <TileView
                leaf={findTile(state, mobileTab)!}
                EmptyComponent={EmptyComponent}
              />
            )}
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 gap-3">
            <aside className="flex w-72 shrink-0 flex-col">{list}</aside>
            <section
              aria-label={translate("Panels")}
              className="flex min-w-0 flex-1 flex-col gap-3"
            >
              {toolbar}
              <div className="min-h-0 flex-1">
                <TileNodeView node={state.root} EmptyComponent={EmptyComponent} />
              </div>
            </section>
          </div>
        )}
      </div>
    </TilesContext.Provider>
  )
}

/** The records, each draggable onto a panel and opened by a click or its menu. */
function TilesList({
  rows,
  recordOf,
  onOpen,
  onOpenIn,
  onOpenInNew,
}: {
  rows: RowInterface[]
  recordOf: (row: RowInterface) => string | undefined
  onOpen: (record: string) => void
  onOpenIn: (record: string, tileId: string) => void
  onOpenInNew: (record: string) => void
}) {
  const tiles = useTiles()
  const currentResource = useCurrentViewResourceContext()
  const hint = useId()
  const activeRecord = findTile(tiles.state, tiles.state.active)?.record

  return (
    <div className="flex min-h-0 flex-1 flex-col rounded-2xl bg-muted">
      <span id={hint} className="sr-only">
        <Trans>
          Drag it onto a panel to open it there, onto the edge of a panel to split
          it. Its menu does the same from the keyboard.
        </Trans>
      </span>
      <div className="h-full w-full overflow-y-auto [scrollbar-width:thin] [scrollbar-color:var(--border)_transparent]">
        <div className="flex flex-col gap-2 p-3">
          {rows.map((row, index) => {
            const record = recordOf(row)
            const title = tiles.titleOf(record) ?? ""
            const shownIn = record
              ? leavesOf(tiles.state.root).find(
                  (leaf) =>
                    leaf.record && getIdFromIri(leaf.record) === getIdFromIri(record)
                )
              : undefined
            const isActive = Boolean(
              record &&
              activeRecord &&
              getIdFromIri(activeRecord) === getIdFromIri(record)
            )

            return (
              <div
                key={rowKey(row, index, currentResource.resource)}
                data-tiles-row={record}
                draggable={!!record}
                onDragStart={(event) => {
                  if (!record) return
                  event.dataTransfer.setData(tiles.dragType, record)
                  event.dataTransfer.setData("text/plain", title)
                  event.dataTransfer.effectAllowed = "copyMove"
                  tiles.startDrag(
                    translate(
                      "Dragging {{title}}. Drop it on a panel to open it, on its edge to split it.",
                      { title }
                    )
                  )
                }}
                onDragEnd={tiles.endDrag}
                className={cn(
                  "group relative cursor-grab rounded-2xl border bg-background/60 transition-colors hover:bg-secondary active:cursor-grabbing",
                  "focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2",
                  isActive
                    ? "border-primary bg-primary/5 shadow-sm"
                    : shownIn
                      ? "border-primary/40"
                      : "border-transparent"
                )}
              >
                <button
                  type="button"
                  aria-describedby={hint}
                  aria-current={isActive ? "true" : undefined}
                  onClick={() => record && onOpen(record)}
                  className="absolute inset-0 z-10 rounded-2xl focus:outline-none"
                >
                  <span className="sr-only">
                    {translate("Open {{title}}", { title })}
                  </span>
                </button>
                <DefaultRowComponent row={row} />
                {record && (
                  <OpenInPanelMenu
                    title={title}
                    shownIn={shownIn ? tiles.numberOf(shownIn.id) : undefined}
                    onOpenIn={(tileId) => onOpenIn(record, tileId)}
                    onOpenInNew={() => onOpenInNew(record)}
                  />
                )}
              </div>
            )
          })}
          <ListPagination />
          {rows.length === 0 && (
            <div className="py-12 text-center text-sm text-muted-foreground">
              <Trans>Nothing found yet</Trans>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

/** "Open in a panel…": every panel by its number, or a new one — the drag, without a mouse. */
function OpenInPanelMenu({
  title,
  shownIn,
  onOpenIn,
  onOpenInNew,
}: {
  title: string
  /** The number of the panel showing the record, which the button wears. */
  shownIn?: number
  onOpenIn: (tileId: string) => void
  onOpenInNew: () => void
}) {
  const tiles = useTiles()
  const [open, setOpen] = useState(false)
  const leaves = leavesOf(tiles.state.root)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={translate("Open {{title}} in a panel…", { title })}
            className={cn(
              "absolute right-1 top-1 z-20 size-7 group-hover:opacity-100 focus-visible:opacity-100",
              shownIn
                ? "rounded-full bg-primary/10 text-xs font-medium tabular-nums text-primary"
                : "opacity-70"
            )}
          />
        }
      >
        {shownIn ?? <PanelsTopLeft />}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-auto min-w-48 gap-1 p-2">
        <p className="px-2 py-1 text-xs font-medium text-muted-foreground">
          <Trans>Open in a panel…</Trans>
        </p>
        <div className="flex flex-col gap-1 [&>*]:w-full [&>*]:justify-start">
          {leaves.map((leaf, index) => (
            <Button
              key={leaf.id}
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setOpen(false)
                onOpenIn(leaf.id)
              }}
            >
              <span className="tabular-nums">
                {translate("Panel {{number}}", { number: index + 1 })}
              </span>
              <span className="truncate text-muted-foreground">
                {tiles.titleOf(leaf.record) ?? translate("empty")}
              </span>
            </Button>
          ))}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={leaves.length >= tiles.maxTiles}
            onClick={() => {
              setOpen(false)
              onOpenInNew()
            }}
          >
            <Plus />
            <Trans>A new panel</Trans>
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}

/** A split, its children resized by the handles between them. */
function TileNodeView({
  node,
  EmptyComponent,
}: {
  node: TileNode
  EmptyComponent: FC
}) {
  const tiles = useTiles()
  if (node.kind === "tile") {
    return <TileView leaf={node} EmptyComponent={EmptyComponent} />
  }

  const ids = node.children.map((child) => child.id)

  // The handles measure their group with a ResizeObserver: where there is none
  // — a server, a test runner — the panels keep their shares, unresizable.
  if (typeof ResizeObserver === "undefined") {
    return (
      <div
        data-tiles-split={node.id}
        className={cn(
          "flex h-full w-full gap-2",
          node.direction === "column" && "flex-col"
        )}
      >
        {node.children.map((child, index) => (
          <div
            key={child.id}
            className="min-h-0 min-w-0"
            style={{ flex: `${node.sizes?.[index] ?? 1} 1 0` }}
          >
            <TileNodeView node={child} EmptyComponent={EmptyComponent} />
          </div>
        ))}
      </div>
    )
  }

  // Each panel's share from the first render: a panel measured only after it
  // mounts is drawn 0 px wide first, and what it holds measures itself then.
  const share = (index: number) =>
    String(node.sizes?.[index] ?? 100 / node.children.length)

  return (
    <ResizablePanelGroup
      // A new set of children is a new group: the sizes start over from the state.
      key={ids.join(":")}
      id={node.id}
      orientation={node.direction === "row" ? "horizontal" : "vertical"}
      onLayoutChanged={(layout, meta) => {
        if (!meta?.isUserInteraction) return
        tiles.resize(
          node.id,
          ids.map((id) => Math.round((layout[id] ?? 0) * 100) / 100)
        )
      }}
    >
      {node.children.map((child, index) => (
        <Fragment key={child.id}>
          {index > 0 && (
            <ResizableHandle withHandle className="mx-1 my-1 bg-transparent" />
          )}
          <ResizablePanel id={child.id} defaultSize={share(index)} minSize="12">
            <TileNodeView node={child} EmptyComponent={EmptyComponent} />
          </ResizablePanel>
        </Fragment>
      ))}
    </ResizablePanelGroup>
  )
}

const ZONE_CLASS: Record<TileDropZone, string> = {
  center: "inset-1",
  left: "inset-y-1 left-1 w-1/2",
  right: "inset-y-1 right-1 w-1/2",
  top: "inset-x-1 top-1 h-1/2",
  bottom: "inset-x-1 bottom-1 h-1/2",
}

/** One panel: its header, moved by a drag and closed by its button, and its record. */
function TileView({ leaf, EmptyComponent }: { leaf: TileLeaf; EmptyComponent: FC }) {
  const tiles = useTiles()
  const [zone, setZone] = useState<TileDropZone | undefined>()
  const number = tiles.numberOf(leaf.id)
  const title = tiles.titleOf(leaf.record)
  const isActive = tiles.state.active === leaf.id
  const canSplit = countTiles(tiles.state) < tiles.maxTiles

  const accepts = (event: DragEvent) => {
    const types = Array.from(event.dataTransfer?.types ?? [])
    if (types.includes(tiles.tileDragType)) return "tile"
    if (types.includes(tiles.dragType)) return "record"
    return undefined
  }
  const zoneOf = (event: DragEvent<HTMLElement>, kind: "tile" | "record") =>
    dropZoneAt(
      event.currentTarget.getBoundingClientRect(),
      event.clientX,
      event.clientY,
      // Moving a panel keeps their number: only a new record needs room.
      kind === "tile" || canSplit
    )

  return (
    <div
      data-tile={leaf.id}
      role="region"
      aria-label={
        title
          ? translate("Panel {{number}}: {{title}}", { number, title })
          : translate("Panel {{number}}", { number })
      }
      onPointerDownCapture={() => tiles.activate(leaf.id)}
      onFocusCapture={() => tiles.activate(leaf.id)}
      onDragOver={(event) => {
        const kind = accepts(event)
        if (!kind) return
        event.preventDefault()
        if (event.dataTransfer)
          event.dataTransfer.dropEffect = kind === "tile" ? "move" : "copy"
        setZone(zoneOf(event, kind))
      }}
      onDragLeave={(event) => {
        const next = event.relatedTarget as Node | null
        if (!next || !event.currentTarget.contains(next)) setZone(undefined)
      }}
      onDrop={(event) => {
        const kind = accepts(event)
        setZone(undefined)
        tiles.endDrag()
        if (!kind) return
        event.preventDefault()
        const where = zoneOf(event, kind)
        if (kind === "tile") {
          const from = event.dataTransfer.getData(tiles.tileDragType)
          if (from) tiles.move(from, leaf.id, where)
          return
        }
        const record = event.dataTransfer.getData(tiles.dragType)
        if (!record) return
        if (where === "center") tiles.open(record, leaf.id)
        else tiles.split(leaf.id, where, record)
      }}
      className={cn(
        "relative flex h-full min-h-0 flex-col overflow-hidden rounded-xl border bg-card",
        isActive && "border-primary/60 ring-1 ring-primary/30",
        tiles.dragging && !zone && "border-dashed"
      )}
    >
      <header
        draggable
        onDragStart={(event) => {
          event.dataTransfer.setData(tiles.tileDragType, leaf.id)
          event.dataTransfer.effectAllowed = "move"
          tiles.startDrag(
            translate(
              "Moving panel {{number}}. Drop it on another panel to swap them, on its edge to place it there.",
              { number }
            )
          )
        }}
        onDragEnd={tiles.endDrag}
        className="flex shrink-0 cursor-grab items-center gap-2 border-b px-2 py-1.5 active:cursor-grabbing"
      >
        <GripVertical
          className="size-4 shrink-0 text-muted-foreground"
          aria-hidden
        />
        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
          {number}
        </span>
        <span className="min-w-0 flex-1 truncate text-sm font-medium">
          {title ?? <Trans>Empty panel</Trans>}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-7"
          aria-label={translate("Close panel {{number}}", { number })}
          onClick={() => tiles.close(leaf.id)}
        >
          <X />
        </Button>
      </header>
      <div className="flex min-h-0 flex-1 flex-col">
        {leaf.record ? (
          <TileBody key={leaf.record} leaf={leaf as TileLeaf & { record: string }} />
        ) : (
          <EmptyComponent />
        )}
      </div>
      {zone && (
        <div
          aria-hidden
          data-drop-zone={zone}
          className={cn(
            "pointer-events-none absolute z-30 rounded-lg border-2 border-primary bg-primary/10 transition-all",
            ZONE_CLASS[zone]
          )}
        />
      )}
    </div>
  )
}

/** What a panel shows of its record: its `read` or `update` view, or the layout's own component. */
function TileBody({ leaf }: { leaf: TileLeaf & { record: string } }) {
  const tiles = useTiles()
  const currentResource = useCurrentViewResourceContext()
  const action = useLayout<TilesLayoutOptions>().options.action ?? ActionList.read
  // Drawn once the panel has its size. The resizable group sets it after its
  // panels mount, and what a panel holds would measure itself in a 0 px box
  // first — a text field growing to its full height, a chart laid out flat.
  const [sized, setSized] = useState(typeof ResizeObserver === "undefined")
  useEffect(() => {
    if (sized) return
    const frame = requestAnimationFrame(() => setSized(true))
    return () => cancelAnimationFrame(frame)
  }, [sized])

  if (!sized) return null

  if (typeof action === "function") {
    const Component = action as FC<TileComponentProps>
    return (
      <Component
        id={leaf.record}
        row={tiles.rowOf(leaf.record)}
        tileId={leaf.id}
        close={() => tiles.close(leaf.id)}
      />
    )
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto [scrollbar-width:thin] [scrollbar-color:var(--border)_transparent] px-4 py-3">
      <ViewResourceContextProvider
        resource={currentResource.resource}
        id={leaf.record}
        resourceAction={action === "update" ? ActionList.update : ActionList.read}
      />
    </div>
  )
}

function DefaultEmptyState() {
  return (
    <div className="flex flex-1 items-center justify-center p-6">
      <div className="flex max-w-56 flex-col items-center gap-2 rounded-xl border-2 border-dashed px-6 py-8 text-center">
        <PanelsTopLeft className="size-6 text-muted-foreground" aria-hidden />
        <p className="text-sm font-medium">
          <Trans>Drop an item here</Trans>
        </p>
        <p className="text-xs text-muted-foreground">
          <Trans>Or pick one in the list: its menu opens it in a panel.</Trans>
        </p>
      </div>
    </div>
  )
}
