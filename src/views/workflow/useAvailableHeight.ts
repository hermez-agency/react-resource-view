import { RefObject, useLayoutEffect } from "react"

/** How far down its page an element starts, whatever has been scrolled. */
function pageTop(element: HTMLElement): number {
  let top = element.getBoundingClientRect().top + window.scrollY
  for (
    let parent = element.parentElement;
    parent && parent !== document.documentElement && parent !== document.body;
    parent = parent.parentElement
  ) {
    top += parent.scrollTop
  }

  return top
}

/**
 * Writes where `area` starts into its `--workflow-top`, for the canvas in it to
 * fill what is left of the screen: a page's header, a form's fields and a
 * window's title take a room no stylesheet knows. `mounted` changes when the
 * area does.
 */
export function useAvailableHeight(
  area: RefObject<HTMLElement | null>,
  mounted: unknown
) {
  useLayoutEffect(() => {
    const element = area.current
    if (!element) return
    let last = 0
    const measure = () => {
      const top = Math.round(pageTop(element))
      if (Math.abs(top - last) < 2) return
      last = top
      element.style.setProperty("--workflow-top", `${top}px`)
    }
    measure()
    window.addEventListener("resize", measure)
    // What comes before it grows: a field loaded late, a warning.
    const observer =
      typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(measure)
    for (const before of element.parentElement?.children ?? []) {
      if (before !== element) observer?.observe(before)
    }

    return () => {
      window.removeEventListener("resize", measure)
      observer?.disconnect()
    }
  }, [area, mounted])
}
