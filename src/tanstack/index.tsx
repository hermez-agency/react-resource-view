import {
  Link as TanstackLink,
  Navigate as TanstackNavigate,
  useLocation as useTanstackLocation,
  useNavigate as useTanstackNavigate,
  useRouter,
  useRouterState,
} from "@tanstack/react-router"
import type { NavigationPortInterface } from "@/ports"

/**
 * Ready-made navigation adapter for [TanStack Router](https://tanstack.com/router).
 *
 * ```ts
 * import { configurePorts } from "react-resource-view"
 * import { tanstackAdapter } from "react-resource-view/tanstack"
 *
 * configurePorts({ navigation: tanstackAdapter })
 * ```
 *
 * Importing this entry point is what pulls TanStack Router in — the core of the
 * package never references it, so an application on another router installs
 * nothing extra.
 */
export const tanstackAdapter: NavigationPortInterface = {
  useNavigate: () => {
    const navigate = useTanstackNavigate()
    // TanStack types `to` against the generated route tree; the views build
    // their paths at runtime from the resource and action, so it is widened here.
    return ({ to, replace, resetScroll }) =>
      navigate({ to: to as never, replace, resetScroll })
  },

  // TanStack Router goes back to the top on the browser's Back too, unless its
  // `scrollRestoration` is on: the position is put back once it has rendered.
  useBack: () => {
    const router = useRouter()
    return () => {
      const { scrollX, scrollY } = window
      const index = router.history.location.state.__TSR_index
      // Subscribed after the router's own scroll handling, so it runs after it.
      const release = router.subscribe("onRendered", () => {
        release()
        // Not if something blocked the way back and another navigation came.
        if (router.history.location.state.__TSR_index !== index - 1) return
        window.scrollTo(scrollX, scrollY)
      })
      router.history.back()
    }
  },

  useLocation: () => {
    const location = useTanstackLocation()
    return {
      pathname: location.pathname,
      searchStr: location.searchStr,
      search: location.search as Record<string, unknown>,
    }
  },

  Link: ({ to, children, ...rest }) => (
    <TanstackLink to={to as never} {...rest}>
      {children}
    </TanstackLink>
  ),

  Navigate: ({ to, replace }) => (
    <TanstackNavigate to={to as never} replace={replace} />
  ),

  // Pending while the router loads the next route's code and loaders.
  useIsNavigating: () =>
    useRouterState({ select: (state) => state.status === "pending" }),
}
