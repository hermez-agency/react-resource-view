import { useEffect, useRef, useState } from "react"
import { getInStorage, setInStorage } from "ssr-safe-storage"
import { isBrowser } from "@/internal/browser/isBrowser"
import { setUrlParam } from "@/internal/url/setUrlParam"
import {
  parseTilesState,
  type TilesState,
} from "@/views/list/component/tiles/tilesModel"

/** Where `layout.tiles({ persist })` keeps the workspace. */
export type TilesPersist = "url" | "storage" | false

/** The query parameter holding the workspace with `persist: "url"`. */
export const TILES_URL_PARAM = "tiles"

const STORAGE_PREFIX = "react-resource-view:tiles:"

/** The storage entry of a workspace: one per resource and layout. */
export function tilesStorageKey(key: string): string {
  return STORAGE_PREFIX + key
}

function readUrl(): unknown {
  if (!isBrowser()) return undefined
  return new URL(window.location.href).searchParams.get(TILES_URL_PARAM) ?? undefined
}

function readStorage(key: string): unknown {
  try {
    return getInStorage(tilesStorageKey(key)) ?? undefined
  } catch {
    // Unreadable entry, or storage disabled: the workspace starts from its grid.
    return undefined
  }
}

/**
 * The workspace's state, read back from where `persist` keeps it on mount and
 * written there on each change — not before: a workspace nobody touched leaves
 * no trace in the URL nor in the storage.
 */
export function useTilesState({
  key,
  persist,
  ownsUrl,
  maxTiles,
  initial,
}: {
  key: string
  persist: TilesPersist
  /** A list nested in another view does not own the URL. */
  ownsUrl: boolean
  maxTiles: number
  initial: () => TilesState
}): [TilesState, (state: TilesState) => void] {
  const [state, setState] = useState<TilesState>(() => {
    const stored =
      persist === "url" && ownsUrl
        ? readUrl()
        : persist === "storage"
          ? readStorage(key)
          : undefined
    return parseTilesState(stored, maxTiles) ?? initial()
  })
  const first = useRef(state)

  useEffect(() => {
    if (state === first.current) return
    if (persist === "url" && ownsUrl) {
      setUrlParam(TILES_URL_PARAM, JSON.stringify(state))
    } else if (persist === "storage") {
      try {
        setInStorage(tilesStorageKey(key), state)
      } catch {
        // Storage disabled or full: the workspace is forgotten on reload.
      }
    }
  }, [state, persist, ownsUrl, key])

  return [state, setState]
}
