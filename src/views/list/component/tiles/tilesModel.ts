/**
 * The workspace of `layout.tiles()`, as data: a tree of panels. A leaf is a
 * panel, showing one record or none; a split lays its children side by side
 * (`"row"`) or one above the other (`"column"`). Every change goes through the
 * functions below, which return a new state — the component only draws it, and
 * the state is what `persist` writes down.
 */

import { parseGrid, type TilesGrid } from "@/views/list/component/tiles/tilesGrid"

export { parseGrid, type TilesGrid }

/** The edge of a panel something is dropped on, to split it there. */
export type TileEdge = "left" | "right" | "top" | "bottom"

/** Where on a panel something is dropped: an edge splits it, the centre fills it. */
export type TileDropZone = TileEdge | "center"

export interface TileLeaf {
  kind: "tile"
  id: string
  /** The identifier of the record shown; none for an empty panel. */
  record?: string
}

export interface TileSplit {
  kind: "split"
  id: string
  direction: "row" | "column"
  children: TileNode[]
  /** Each child's share, in percent, once resized. Even shares without it. */
  sizes?: number[]
}

export type TileNode = TileLeaf | TileSplit

export interface TilesState {
  root: TileNode
  /** The panel a click on a row fills when every panel holds a record. */
  active?: string
}

/** The grids the workspace offers, from the smallest. */
export const TILE_GRIDS: readonly TilesGrid[] = [
  "1x1",
  "1x2",
  "2x1",
  "1x3",
  "2x2",
  "2x3",
  "3x3",
]

/** The panels, in reading order: left to right, top to bottom. */
export function leavesOf(node: TileNode): TileLeaf[] {
  return node.kind === "tile" ? [node] : node.children.flatMap(leavesOf)
}

export function countTiles(state: TilesState): number {
  return leavesOf(state.root).length
}

export function findTile(
  state: TilesState,
  id: string | undefined
): TileLeaf | undefined {
  return id ? leavesOf(state.root).find((leaf) => leaf.id === id) : undefined
}

/** The panel showing `record`, if one does. */
export function tileOfRecord(
  state: TilesState,
  record: string
): TileLeaf | undefined {
  return leavesOf(state.root).find((leaf) => leaf.record === record)
}

function idsOf(node: TileNode): string[] {
  return node.kind === "tile"
    ? [node.id]
    : [node.id, ...node.children.flatMap(idsOf)]
}

/** A fresh identifier: one more than the highest in the tree. */
function idFactory(state?: TilesState) {
  let last = 0
  for (const id of state ? idsOf(state.root) : []) {
    const number = Number(id.replace(/^n/, ""))
    if (Number.isInteger(number) && number > last) last = number
  }
  return () => `n${++last}`
}

/**
 * A workspace of `grid`, filled with `records` in reading order. An unknown
 * grid is a single panel.
 */
export function createGrid(
  grid: TilesGrid | string,
  records: string[] = []
): TilesState {
  const { rows, columns } = parseGrid(grid) ?? { rows: 1, columns: 1 }
  const nextId = idFactory()
  const queue = [...records]
  const leaf = (): TileLeaf => {
    const record = queue.shift()
    return record
      ? { kind: "tile", id: nextId(), record }
      : { kind: "tile", id: nextId() }
  }
  const row = (): TileNode => {
    if (columns === 1) return leaf()
    const id = nextId()
    return {
      kind: "split",
      id,
      direction: "row",
      children: Array.from({ length: columns }, leaf),
    }
  }

  let root: TileNode
  if (rows === 1) root = row()
  else {
    const id = nextId()
    root = {
      kind: "split",
      id,
      direction: "column",
      children: Array.from({ length: rows }, row),
    }
  }

  return { root, active: leavesOf(root)[0]?.id }
}

/** Swaps the workspace for `grid`, keeping the records open, in order, while they fit. */
export function applyGrid(state: TilesState, grid: TilesGrid | string): TilesState {
  const records = leavesOf(state.root)
    .map((leaf) => leaf.record)
    .filter((record): record is string => !!record)
  return createGrid(grid, records)
}

function mapLeaf(
  node: TileNode,
  id: string,
  replace: (leaf: TileLeaf) => TileNode
): TileNode {
  if (node.kind === "tile") return node.id === id ? replace(node) : node
  let changed = false
  const children = node.children.map((child) => {
    const next = mapLeaf(child, id, replace)
    if (next !== child) changed = true
    return next
  })
  return changed ? { ...node, children } : node
}

/** Shows `record` in the panel `tileId`, which becomes the active one. */
export function openInTile(
  state: TilesState,
  tileId: string,
  record: string
): TilesState {
  if (!findTile(state, tileId)) return state
  return {
    root: mapLeaf(state.root, tileId, (leaf) => ({ ...leaf, record })),
    active: tileId,
  }
}

/**
 * Where a record goes when no panel is named — a click on its row: the panel
 * already showing it, otherwise the first empty panel, otherwise the active one.
 */
export function targetTileFor(state: TilesState, record: string): string {
  const leaves = leavesOf(state.root)
  return (
    tileOfRecord(state, record)?.id ??
    leaves.find((leaf) => !leaf.record)?.id ??
    findTile(state, state.active)?.id ??
    leaves[0].id
  )
}

const DIRECTION: Record<TileEdge, TileSplit["direction"]> = {
  left: "row",
  right: "row",
  top: "column",
  bottom: "column",
}

/** Puts a split's children of the same direction back into it. */
function flatten(node: TileNode): TileNode {
  if (node.kind === "tile") return node
  const children: TileNode[] = []
  let merged = false
  for (const child of node.children.map(flatten)) {
    if (child.kind === "split" && child.direction === node.direction) {
      children.push(...child.children)
      merged = true
    } else children.push(child)
  }
  if (children.length === 1) return children[0]
  return { ...node, children, sizes: merged ? undefined : node.sizes }
}

/**
 * Splits the panel `tileId` on `edge`: a new panel takes that side, showing
 * `record` if one is given, and becomes the active one.
 */
export function splitTile(
  state: TilesState,
  tileId: string,
  edge: TileEdge,
  record?: string
): { state: TilesState; tileId: string } {
  if (!findTile(state, tileId)) return { state, tileId }
  const nextId = idFactory(state)
  const created: TileLeaf = record
    ? { kind: "tile", id: nextId(), record }
    : { kind: "tile", id: nextId() }
  const before = edge === "left" || edge === "top"
  const root = mapLeaf(state.root, tileId, (leaf) => ({
    kind: "split",
    id: nextId(),
    direction: DIRECTION[edge],
    children: before ? [created, leaf] : [leaf, created],
  }))

  return { state: { root: flatten(root), active: created.id }, tileId: created.id }
}

function removeLeaf(node: TileNode, id: string): TileNode | undefined {
  if (node.kind === "tile") return node.id === id ? undefined : node
  const children = node.children
    .map((child) => removeLeaf(child, id))
    .filter((child): child is TileNode => !!child)
  if (children.length === node.children.length) {
    const same = children.every((child, index) => child === node.children[index])
    if (same) return node
  }
  if (!children.length) return undefined
  if (children.length === 1) return children[0]
  // A share removed: the others grow back to even ones.
  const sizes = children.length === node.children.length ? node.sizes : undefined
  return { ...node, children, sizes }
}

/**
 * Closes the panel `tileId`; its neighbours take its room. The last panel is
 * emptied rather than closed: the workspace always has somewhere to drop.
 */
export function closeTile(state: TilesState, tileId: string): TilesState {
  if (!findTile(state, tileId)) return state
  const root = removeLeaf(state.root, tileId)
  if (!root) {
    return { root: { kind: "tile", id: tileId }, active: tileId }
  }
  const flat = flatten(root)
  const active =
    state.active && state.active !== tileId && findTile({ root: flat }, state.active)
      ? state.active
      : leavesOf(flat)[0].id
  return { root: flat, active }
}

/** Adds an empty panel on the right of the workspace. */
export function addTile(state: TilesState): { state: TilesState; tileId: string } {
  const nextId = idFactory(state)
  const created: TileLeaf = { kind: "tile", id: nextId() }
  const root: TileNode =
    state.root.kind === "split" && state.root.direction === "row"
      ? {
          ...state.root,
          children: [...state.root.children, created],
          sizes: undefined,
        }
      : {
          kind: "split",
          id: nextId(),
          direction: "row",
          children: [state.root, created],
        }
  return { state: { root, active: created.id }, tileId: created.id }
}

/**
 * Moves the panel `fromId` onto `toId`: on its centre the two swap their
 * records, on an edge the panel leaves its place and splits the target there.
 */
export function moveTile(
  state: TilesState,
  fromId: string,
  toId: string,
  zone: TileDropZone
): TilesState {
  const from = findTile(state, fromId)
  const to = findTile(state, toId)
  if (!from || !to || fromId === toId) return state

  if (zone === "center") {
    const swapped = mapLeaf(
      mapLeaf(state.root, fromId, (leaf) => ({ ...leaf, record: to.record })),
      toId,
      (leaf) => ({ ...leaf, record: from.record })
    )
    return { root: stripEmptyRecords(swapped), active: toId }
  }

  const closed = closeTile(state, fromId)
  return splitTile(closed, toId, zone, from.record).state
}

/** Drops `record: undefined` keys, so a state compares and serialises cleanly. */
function stripEmptyRecords(node: TileNode): TileNode {
  if (node.kind === "tile") {
    return node.record ? node : { kind: "tile", id: node.id }
  }
  return { ...node, children: node.children.map(stripEmptyRecords) }
}

/** Keeps the shares a split was resized to. */
export function resizeSplit(
  state: TilesState,
  splitId: string,
  sizes: number[]
): TilesState {
  const visit = (node: TileNode): TileNode => {
    if (node.kind === "tile") return node
    if (node.id === splitId) {
      return sizes.length === node.children.length ? { ...node, sizes } : node
    }
    return { ...node, children: node.children.map(visit) }
  }
  return { ...state, root: visit(state.root) }
}

/**
 * The zone of a panel a pointer is over: within a quarter of an edge, that
 * edge; elsewhere, the centre. `canSplit: false` — the panels are at
 * `maxTiles` — leaves only the centre.
 */
export function dropZoneAt(
  rect: { left: number; top: number; width: number; height: number },
  x: number,
  y: number,
  canSplit = true
): TileDropZone {
  if (!canSplit || rect.width <= 0 || rect.height <= 0) return "center"
  const dx = (x - rect.left) / rect.width
  const dy = (y - rect.top) / rect.height
  const distances: Array<[TileEdge, number]> = [
    ["left", dx],
    ["right", 1 - dx],
    ["top", dy],
    ["bottom", 1 - dy],
  ]
  const [edge, distance] = distances.reduce((closest, current) =>
    current[1] < closest[1] ? current : closest
  )
  return distance < 0.25 ? edge : "center"
}

function parseNode(value: unknown, ids: Set<string>): TileNode | undefined {
  if (!value || typeof value !== "object") return undefined
  const node = value as Record<string, unknown>
  if (typeof node.id !== "string" || ids.has(node.id)) return undefined
  ids.add(node.id)

  if (node.kind === "tile") {
    if (node.record !== undefined && typeof node.record !== "string")
      return undefined
    return node.record
      ? { kind: "tile", id: node.id, record: node.record as string }
      : { kind: "tile", id: node.id }
  }

  if (node.kind !== "split") return undefined
  if (node.direction !== "row" && node.direction !== "column") return undefined
  if (!Array.isArray(node.children) || node.children.length < 2) return undefined
  const children: TileNode[] = []
  for (const child of node.children) {
    const parsed = parseNode(child, ids)
    if (!parsed) return undefined
    children.push(parsed)
  }
  const sizes =
    Array.isArray(node.sizes) &&
    node.sizes.length === children.length &&
    node.sizes.every((size) => typeof size === "number" && size >= 0)
      ? (node.sizes as number[])
      : undefined
  return sizes
    ? { kind: "split", id: node.id, direction: node.direction, children, sizes }
    : { kind: "split", id: node.id, direction: node.direction, children }
}

/**
 * A state read back from the URL or the storage, checked: anything malformed,
 * or holding more than `maxTiles` panels, is `undefined` — the workspace then
 * starts from its grid.
 */
export function parseTilesState(
  value: unknown,
  maxTiles = Infinity
): TilesState | undefined {
  if (typeof value === "string") {
    try {
      return parseTilesState(JSON.parse(value), maxTiles)
    } catch {
      return undefined
    }
  }
  if (!value || typeof value !== "object") return undefined
  const { root, active } = value as Record<string, unknown>
  const parsed = parseNode(root, new Set())
  if (!parsed) return undefined
  const state: TilesState = { root: parsed }
  if (countTiles(state) > maxTiles) return undefined
  state.active =
    typeof active === "string" && findTile(state, active)
      ? active
      : leavesOf(parsed)[0].id
  return state
}
