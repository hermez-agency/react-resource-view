import type { TilesHeight } from "@/layout/layout"

/** The least a workspace is ever drawn at, in pixels. */
export const TILES_MIN_HEIGHT = 420

/** What stays free under a workspace that fills the window, in pixels. */
export const TILES_BOTTOM_GAP = 16

/**
 * The height of the workspace as a CSS value, or `undefined` for `"auto"`
 * (the panels give it its height). `"fill"` goes from the top of the
 * workspace, where it is on the page, down to the bottom of the window — no
 * ceiling, and no guess at how tall the page header above it is.
 */
export function tilesHeightOf(
  height: TilesHeight,
  top: number,
  viewportHeight: number
): string | undefined {
  if (height === "auto") return undefined
  if (height !== "fill") return height
  const available = Math.floor(viewportHeight - top - TILES_BOTTOM_GAP)
  return `${Math.max(TILES_MIN_HEIGHT, available)}px`
}
