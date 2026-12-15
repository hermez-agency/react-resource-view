import { describe, expect, it } from "vitest"
import {
  addTile,
  applyGrid,
  closeTile,
  createGrid,
  dropZoneAt,
  leavesOf,
  moveTile,
  openInTile,
  parseGrid,
  parseTilesState,
  resizeSplit,
  splitTile,
  targetTileFor,
  type TilesState,
} from "@/views/list/component/tiles/tilesModel"

const records = (state: TilesState) =>
  leavesOf(state.root).map((leaf) => leaf.record)

describe("the grids", () => {
  it("reads rows × columns", () => {
    expect(parseGrid("1x2")).toEqual({ rows: 1, columns: 2 })
    expect(parseGrid("2×3")).toEqual({ rows: 2, columns: 3 })
    expect(parseGrid("two")).toBeUndefined()
    expect(parseGrid(undefined)).toBeUndefined()
  })

  it("lays 1x2 side by side, 2x1 one above the other, 2x2 in two rows", () => {
    expect(createGrid("1x1").root).toEqual({ kind: "tile", id: "n1" })

    const sideBySide = createGrid("1x2").root
    expect(sideBySide).toMatchObject({ kind: "split", direction: "row" })
    expect(leavesOf(sideBySide)).toHaveLength(2)

    expect(createGrid("2x1").root).toMatchObject({
      kind: "split",
      direction: "column",
    })

    const four = createGrid("2x2")
    expect(four.root).toMatchObject({
      direction: "column",
      children: [{ direction: "row" }, { direction: "row" }],
    })
    expect(leavesOf(four.root)).toHaveLength(4)
    expect(four.active).toBe(leavesOf(four.root)[0].id)
  })

  it("keeps the records open, in order, when another grid is picked", () => {
    let state = createGrid("1x3", ["a", "b", "c"])
    state = applyGrid(state, "2x2")
    expect(records(state)).toEqual(["a", "b", "c", undefined])
    expect(records(applyGrid(state, "1x2"))).toEqual(["a", "b"])
  })
})

describe("opening a record", () => {
  it("fills the panel named, which becomes the active one", () => {
    const state = createGrid("1x2")
    const second = leavesOf(state.root)[1].id
    const next = openInTile(state, second, "a")
    expect(records(next)).toEqual([undefined, "a"])
    expect(next.active).toBe(second)
  })

  it("goes, without a panel named, to the one showing it, an empty one, or the active one", () => {
    let state = createGrid("1x2")
    const [first, second] = leavesOf(state.root).map((leaf) => leaf.id)
    expect(targetTileFor(state, "a")).toBe(first)

    state = openInTile(state, first, "a")
    expect(targetTileFor(state, "b")).toBe(second)
    expect(targetTileFor(state, "a")).toBe(first)

    state = openInTile(state, second, "b")
    state = { ...state, active: first }
    expect(targetTileFor(state, "c")).toBe(first)
  })
})

describe("splitting a panel", () => {
  it("puts the new panel on the edge it was dropped on", () => {
    const state = createGrid("1x1", ["a"])
    const id = leavesOf(state.root)[0].id

    const right = splitTile(state, id, "right", "b")
    expect(right.state.root).toMatchObject({ direction: "row" })
    expect(records(right.state)).toEqual(["a", "b"])
    expect(right.state.active).toBe(right.tileId)

    expect(records(splitTile(state, id, "left", "b").state)).toEqual(["b", "a"])

    const bottom = splitTile(state, id, "bottom", "b").state
    expect(bottom.root).toMatchObject({ direction: "column" })
    expect(records(bottom)).toEqual(["a", "b"])
    expect(records(splitTile(state, id, "top", "b").state)).toEqual(["b", "a"])
  })

  it("adds a sibling rather than nesting, along the same direction", () => {
    const state = createGrid("1x2", ["a", "b"])
    const second = leavesOf(state.root)[1].id
    const { state: next } = splitTile(state, second, "right", "c")
    expect(next.root).toMatchObject({ kind: "split", direction: "row" })
    expect((next.root as { children: unknown[] }).children).toHaveLength(3)
    expect(records(next)).toEqual(["a", "b", "c"])
  })

  it("gives every panel an identifier of its own", () => {
    let state = createGrid("1x2")
    for (let i = 0; i < 4; i++) {
      state = splitTile(state, leavesOf(state.root)[0].id, "bottom").state
    }
    const ids = leavesOf(state.root).map((leaf) => leaf.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
})

describe("closing a panel", () => {
  it("gives its room to its neighbours", () => {
    const state = createGrid("1x3", ["a", "b", "c"])
    const next = closeTile(state, leavesOf(state.root)[1].id)
    expect(records(next)).toEqual(["a", "c"])
  })

  it("folds a split left with one panel into its parent", () => {
    const grid = createGrid("2x2", ["a", "b", "c", "d"])
    let state = closeTile(grid, leavesOf(grid.root)[1].id)
    // The first row holds "a" alone: it is no longer a split.
    expect(state.root).toMatchObject({
      direction: "column",
      children: [{ kind: "tile", record: "a" }, { direction: "row" }],
    })
    state = closeTile(state, leavesOf(state.root)[0].id)
    expect(state.root).toMatchObject({ kind: "split", direction: "row" })
    expect(records(state)).toEqual(["c", "d"])
  })

  it("empties the last panel rather than closing it", () => {
    const state = createGrid("1x1", ["a"])
    const id = leavesOf(state.root)[0].id
    expect(closeTile(state, id)).toEqual({ root: { kind: "tile", id }, active: id })
  })
})

describe("moving a panel", () => {
  it("swaps two panels dropped on each other's centre", () => {
    const state = createGrid("1x3", ["a", "b", "c"])
    const [first, , third] = leavesOf(state.root).map((leaf) => leaf.id)
    expect(records(moveTile(state, first, third, "center"))).toEqual(["c", "b", "a"])
  })

  it("places a panel dropped on an edge there", () => {
    const state = createGrid("1x3", ["a", "b", "c"])
    const [first, , third] = leavesOf(state.root).map((leaf) => leaf.id)
    const next = moveTile(state, first, third, "bottom")
    expect(records(next)).toEqual(["b", "c", "a"])
    expect(next.root).toMatchObject({
      direction: "row",
      children: [{ record: "b" }, { direction: "column" }],
    })
  })

  it("does nothing dropped on itself", () => {
    const state = createGrid("1x2", ["a", "b"])
    const first = leavesOf(state.root)[0].id
    expect(moveTile(state, first, first, "left")).toBe(state)
  })
})

describe("adding and resizing", () => {
  it("adds an empty panel on the right", () => {
    const { state, tileId } = addTile(createGrid("2x1", ["a", "b"]))
    expect(state.root).toMatchObject({ direction: "row" })
    expect(records(state)).toEqual(["a", "b", undefined])
    expect(state.active).toBe(tileId)
  })

  it("keeps the shares a split was resized to", () => {
    const state = createGrid("1x2")
    const resized = resizeSplit(state, state.root.id, [30, 70])
    expect(resized.root).toMatchObject({ sizes: [30, 70] })
    // Shares for a different number of children are ignored.
    expect(resizeSplit(state, state.root.id, [100]).root).not.toHaveProperty("sizes")
  })
})

describe("the drop zone under the pointer", () => {
  const rect = { left: 0, top: 0, width: 400, height: 200 }

  it("is the edge within a quarter of it, the centre elsewhere", () => {
    expect(dropZoneAt(rect, 20, 100)).toBe("left")
    expect(dropZoneAt(rect, 390, 100)).toBe("right")
    expect(dropZoneAt(rect, 200, 10)).toBe("top")
    expect(dropZoneAt(rect, 200, 190)).toBe("bottom")
    expect(dropZoneAt(rect, 200, 100)).toBe("center")
  })

  it("is always the centre when no panel may be added", () => {
    expect(dropZoneAt(rect, 20, 100, false)).toBe("center")
    expect(dropZoneAt({ left: 0, top: 0, width: 0, height: 0 }, 0, 0)).toBe("center")
  })
})

describe("a state read back", () => {
  it("survives a round trip through JSON", () => {
    const state = splitTile(createGrid("1x2", ["a"]), "n2", "bottom", "b").state
    expect(parseTilesState(JSON.stringify(state))).toEqual(state)
  })

  it("is refused when malformed or larger than maxTiles", () => {
    expect(parseTilesState("{nope")).toBeUndefined()
    expect(
      parseTilesState({ root: { kind: "split", id: "n1", children: [] } })
    ).toBeUndefined()
    expect(
      parseTilesState({
        root: {
          kind: "split",
          id: "n1",
          direction: "row",
          children: [
            { kind: "tile", id: "n2" },
            { kind: "tile", id: "n2" },
          ],
        },
      })
    ).toBeUndefined()
    expect(parseTilesState(createGrid("2x2"), 3)).toBeUndefined()
  })

  it("falls back on the first panel when the active one is gone", () => {
    const state = createGrid("1x2")
    expect(parseTilesState({ ...state, active: "n99" })?.active).toBe(
      leavesOf(state.root)[0].id
    )
  })
})
