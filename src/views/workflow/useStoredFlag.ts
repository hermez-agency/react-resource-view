import { useState } from "react"
import { getInStorage, setInStorage } from "ssr-safe-storage"

/** A choice of the reader about the graph, kept from one visit to the next. */
export function useStoredFlag(
  name: string,
  initial: boolean
): [boolean, () => void] {
  const key = `react-resource-view:workflow:${name}`
  const [value, setValue] = useState<boolean>(() => {
    try {
      return (getInStorage(key) as boolean | null | undefined) ?? initial
    } catch {
      return initial
    }
  })
  const toggle = () => {
    setValue(!value)
    try {
      setInStorage(key, !value)
    } catch {
      // Storage disabled: the choice lasts as long as the page.
    }
  }

  return [value, toggle]
}
