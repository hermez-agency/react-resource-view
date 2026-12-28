import { useEffect, useRef } from "react"
import type { Graph } from "@/views/workflow/workflowGraph"
import { readClipboard, writeClipboard } from "@/views/workflow/workflowEditing"

/**
 * The nodes last copied in this page. The browser's clipboard takes them to
 * another tab, but does not always let a page read it, or write in it.
 */
let last: string | undefined

/** Copies nodes from a button or a menu. */
export function copyToClipboard(nodes: Graph): void {
  last = writeClipboard(nodes)
  navigator.clipboard?.writeText(last).catch(() => {})
}

/** The nodes to paste from a button, if there are any. */
export async function readFromClipboard(): Promise<Graph | undefined> {
  return (
    readClipboard(last) ??
    readClipboard(await navigator.clipboard?.readText().catch(() => undefined))
  )
}

/**
 * Copy, cut and paste from the keyboard, by the browser's own events: they ask
 * no permission. They reach the document whatever has the focus, hence
 * `isActive`.
 */
export function useClipboardKeys(handlers: {
  isActive: () => boolean
  /** The nodes to copy, or nothing. */
  copy: () => Graph | undefined
  cut: () => Graph | undefined
  paste: (nodes: Graph) => void
}): void {
  const latest = useRef(handlers)
  latest.current = handlers

  useEffect(() => {
    const take = (event: ClipboardEvent) => {
      if (event.defaultPrevented || !latest.current.isActive()) return
      const nodes =
        event.type === "cut" ? latest.current.cut() : latest.current.copy()
      if (!nodes) return
      last = writeClipboard(nodes)
      event.clipboardData?.setData("text/plain", last)
      event.preventDefault()
    }
    const paste = (event: ClipboardEvent) => {
      if (event.defaultPrevented || !latest.current.isActive()) return
      const nodes =
        readClipboard(event.clipboardData?.getData("text/plain")) ??
        readClipboard(last)
      if (!nodes) return
      latest.current.paste(nodes)
      event.preventDefault()
    }
    // Safari sends the events above out of a field only when told so by these.
    const allow = (event: Event) => {
      if (latest.current.isActive()) event.preventDefault()
    }
    const before = ["beforecopy", "beforecut", "beforepaste"]
    document.addEventListener("copy", take)
    document.addEventListener("cut", take)
    document.addEventListener("paste", paste)
    for (const type of before) document.addEventListener(type, allow)

    return () => {
      document.removeEventListener("copy", take)
      document.removeEventListener("cut", take)
      document.removeEventListener("paste", paste)
      for (const type of before) document.removeEventListener(type, allow)
    }
  }, [])
}
