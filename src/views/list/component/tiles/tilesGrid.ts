/**
 * The grids of `layout.tiles()`, apart from the rest of the workspace's model:
 * the declaration's checks read them, and must not pull the model into the
 * bundle every application loads.
 */

/** A grid, rows × columns: `"1x2"` is two panels side by side. */
export type TilesGrid = `${number}x${number}`

/** `"2x3"` → 2 rows of 3 panels; `undefined` for anything else. */
export function parseGrid(
  grid: unknown
): { rows: number; columns: number } | undefined {
  if (typeof grid !== "string") return undefined
  const match = /^([1-9])\s*[x×]\s*([1-9])$/.exec(grid.trim())
  if (!match) return undefined
  return { rows: Number(match[1]), columns: Number(match[2]) }
}
