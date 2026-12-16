import type { ComponentType } from "react"
import { layout } from "react-resource-view"

/**
 * What a panel of `layout.tiles({ action })` is given — spelled here rather
 * than imported: the site installs the library from npm, and the version it
 * runs on may predate the layout and its types.
 */
export interface TileComponentProps<Item = any> {
  id: string
  row?: { data: Item }
  tileId: string
  close: () => void
}

/** The options the site passes to `layout.tiles()`, spelled out for the same reason. */
export interface TilesLayoutOptions<Item = any> {
  label?: string
  grid?: `${number}x${number}`
  maxTiles?: number
  action?: "read" | "update" | ComponentType<TileComponentProps<Item>>
  emptyState?: ComponentType
  persist?: "url" | "storage" | false
  /**
   * `"fill"` down to the bottom of the window, a CSS length (`"44rem"`,
   * `"70vh"`) or `"auto"`; a version that predates it ignores it.
   */
  height?: "fill" | "auto" | (string & {})
  components?: { row?: ComponentType<any> }
}

type AnyLayout = ReturnType<typeof layout.table>

const tiles = (
  layout as unknown as {
    tiles?: (options: TilesLayoutOptions) => AnyLayout
  }
).tiles

/**
 * Whether the installed `react-resource-view` ships `layout.tiles()` — true
 * from the release that brings it, and always when the site runs on the
 * working tree (`RRV_SOURCE=src|dist`).
 */
export const hasTilesLayout = typeof tiles === "function"

/**
 * `layout.tiles(options)` as a list of zero or one layout, to spread into
 * `layouts`. On a published version without it, the resource keeps its other
 * layouts instead of failing to declare — the site follows the version npm
 * serves, and the workspace appears with the release that brings it.
 */
export function tilesLayout<Item>(options: TilesLayoutOptions<Item>): AnyLayout[] {
  return tiles ? [tiles(options as TilesLayoutOptions)] : []
}
