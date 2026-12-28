import { useCallback, useEffect, useRef, useState } from "react"
import { translate } from "react-mini-i18n"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/ui/alert-dialog"
import { useOverlay } from "@/action/overlayContext"
import { addLeaveGuard } from "@/navigation/leaveGuard"
import { parseLink } from "@/routes/routes"
import type { ViewResourceContextParams } from "@/ViewResourceContext"

const viewOf = ({
  scope,
  resourceId,
  resourceAction,
  id,
  subResource,
}: ViewResourceContextParams = {}) =>
  [scope, resourceId, resourceAction, id, subResource].join("\n")

/**
 * Whether the view stays on screen at that address: the same page, scrolled
 * elsewhere or with another view opened over it.
 */
function staysAt(url: string, inFrame: boolean): boolean {
  const here = new URL(window.location.href)
  const there = new URL(url, here)
  if (there.origin !== here.origin) return false
  if (there.pathname === here.pathname && there.search === here.search) return true
  const [from, to] = [here, there].map(({ pathname, search }) =>
    parseLink(pathname + search)
  )

  return (
    !!from.resourceId &&
    viewOf(from) === viewOf(to) &&
    (!inFrame || viewOf(from.childViewResource) === viewOf(to.childViewResource))
  )
}

/**
 * Asks before the reader loses changes they have not saved: on a link of the
 * page, on Back, on closing the window the view is in, and — in the browser's
 * own words — on closing the tab. Returns the question, to be drawn, and
 * `letGo`, which lets the next departure through: the one that follows a save.
 */
export function useLeaveWarning(unsaved: boolean) {
  const inFrame = useOverlay() !== null
  /** What the reader was doing, waiting for their answer. */
  const [leave, setLeave] = useState<{ go: () => void }>()
  const leaving = useRef(false)

  useEffect(() => {
    if (!unsaved) return
    const ask = (go: () => void) => {
      if (leaving.current) go()
      else setLeave({ go })
    }

    const onUnload = (event: BeforeUnloadEvent) => {
      if (!leaving.current) event.preventDefault()
    }
    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest?.("a[href]")
      if (!(link instanceof HTMLAnchorElement) || leaving.current) return
      if (event.button !== 0 || event.defaultPrevented) return
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      if ((link.target && link.target !== "_self") || link.download) return
      if (!/^https?:$/.test(link.protocol) || staysAt(link.href, inFrame)) return
      event.preventDefault()
      event.stopPropagation()
      ask(() => link.click())
    }
    // Back and Forward, where the browser lets them be held back.
    const navigation = "navigation" in window ? window.navigation : undefined
    const onNavigate = (event: NavigateEvent) => {
      if (event.navigationType !== "traverse" || !event.cancelable) return
      if (leaving.current || staysAt(event.destination.url, inFrame)) return
      event.preventDefault()
      const { key } = event.destination
      ask(() => navigation?.traverseTo(key))
    }

    window.addEventListener("beforeunload", onUnload)
    // Before the router's own listener, on the link.
    document.addEventListener("click", onClick, true)
    navigation?.addEventListener("navigate", onNavigate)
    const removeGuard = addLeaveGuard({ inFrame, ask })

    return () => {
      window.removeEventListener("beforeunload", onUnload)
      document.removeEventListener("click", onClick, true)
      navigation?.removeEventListener("navigate", onNavigate)
      removeGuard()
    }
  }, [unsaved, inFrame])

  const letGo = useCallback(() => {
    leaving.current = true
    // A page that stays after all is guarded again.
    setTimeout(() => (leaving.current = false), 1000)
  }, [])

  const answer = (accepted: boolean) => {
    setLeave(undefined)
    if (!leave || !accepted) return
    letGo()
    leave.go()
  }

  const warning = (
    <AlertDialog open={!!leave} onOpenChange={(open) => !open && answer(false)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{translate("Leave without saving?")}</AlertDialogTitle>
          <AlertDialogDescription>
            {translate("Your changes to this workflow will be lost.")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{translate("Stay")}</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={() => answer(true)}>
            {translate("Leave")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )

  return { warning, letGo }
}
