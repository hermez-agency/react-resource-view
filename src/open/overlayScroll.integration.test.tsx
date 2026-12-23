import { useSyncExternalStore } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import {
  createBrowserHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider as TanstackProvider,
} from "@tanstack/react-router"
import { createBrowserRouter, RouterProvider, ScrollRestoration } from "react-router"
import { configurePorts, getPorts, type NavigationPortInterface } from "@/ports"
import { parseLink } from "@/routes/routes"
import ResourceViewProvider from "@/provider/ResourceViewProvider"
import { createViewResource } from "@/utils/createViewResource"
import { layout } from "@/layout/layout"
import { tanstackAdapter } from "@/tanstack"
import { reactRouterAdapter } from "@/react-router"
import { nextAdapter } from "@/next"
import type { ResourceConfigInterface } from "@/ResourceConfig"
import type { ReadViewDefinition } from "@/ResourceDefinition"

/**
 * A record opened over a list leaves the page where the reader had scrolled it,
 * under each router the package has an adapter for.
 *
 * TanStack Router and React Router are the real ones — the latter with its
 * `<ScrollRestoration />`, without which it never moves the page. Next.js' App
 * Router does
 * not run in jsdom: its stand-in keeps the one rule at stake, `push` and
 * `replace` going back to the top unless told `scroll: false`.
 */

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
  Toaster: () => null,
}))

const next = vi.hoisted(() => {
  const listeners = new Set<() => void>()
  const notify = () => listeners.forEach((listener) => listener())
  const go = (
    method: "pushState" | "replaceState",
    to: string,
    scroll: boolean | undefined
  ) => {
    window.history[method](null, "", to)
    if (scroll !== false) window.scrollTo(0, 0)
    notify()
  }

  return {
    router: {
      push: (to: string, options?: { scroll?: boolean }) =>
        go("pushState", to, options?.scroll),
      replace: (to: string, options?: { scroll?: boolean }) =>
        go("replaceState", to, options?.scroll),
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      window.addEventListener("popstate", listener)
      return () => {
        listeners.delete(listener)
        window.removeEventListener("popstate", listener)
      }
    },
  }
})

const useUrl = () =>
  useSyncExternalStore(
    next.subscribe,
    () => window.location.pathname + window.location.search
  )

vi.mock("next/navigation", () => ({
  useRouter: () => next.router,
  usePathname: () => useUrl().split("?")[0],
  useSearchParams: () => new URLSearchParams(useUrl().split("?")[1] ?? ""),
}))
vi.mock("next/link", () => ({
  default: ({ href, scroll, onClick, children, ...rest }: any) => (
    <a
      href={href}
      {...rest}
      onClick={(event) => {
        onClick?.(event)
        if (event.defaultPrevented) return
        event.preventDefault()
        next.router.push(href, { scroll })
      }}
    >
      {children}
    </a>
  ),
}))

// The page, scrolled: jsdom has no layout, and no `scrollTo` of its own.
let scrolled = 0
const scrollTo = (x: number | ScrollToOptions, y?: number) => {
  scrolled = typeof x === "number" ? (y ?? 0) : (x.top ?? 0)
}
Object.defineProperty(window, "scrollY", {
  configurable: true,
  get: () => scrolled,
})

/** Long enough for a router to have rendered and settled its scroll. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 50))

let count = 0

function setUp({
  read = "drawer",
  update = "dialog",
}: {
  read?: ReadViewDefinition["open"]
  update?: ReadViewDefinition["open"]
} = {}) {
  const id = `scroll_tasks_${++count}`
  localStorage.setItem(
    id,
    JSON.stringify({
      "@id": id,
      "@type": "Collection",
      member: [
        { "@id": `/${id}/1`, "@type": id, id: "1", title: "Roast", status: "todo" },
      ],
      totalItems: 1,
    })
  )
  const tasks = createViewResource(id, {
    name: "Tasks",
    storage: "local",
    form: { inputs: { title: { label: "Title" }, status: { label: "Status" } } },
    views: {
      list: {
        layouts: [
          layout.table(),
          layout.board({
            groupBy: "status",
            columns: [{ value: "todo", label: "To do" }],
          }),
          layout.feed({ dateField: "title" }),
        ],
        rowActions: ["read", "update"],
      },
      create: { open: "dialog" },
      read: { title: "Task", open: read },
      update: { title: "Edit the task", open: update },
    },
  })

  return { id, configuration: { resources: [tasks], defaultScope: id } }
}

/** The application under one router: the views of whatever the URL says. */
function Views({ configuration }: { configuration: ResourceConfigInterface }) {
  const { pathname, searchStr } = getPorts().navigation.useLocation()

  return (
    <ResourceViewProvider
      viewResourceContextParams={parseLink(pathname + searchStr)}
      configuration={configuration}
    />
  )
}

const mountTanstack =
  (scrollRestoration: boolean) => (configuration: ResourceConfigInterface) => {
    const root = createRootRoute()
    const splat = createRoute({
      getParentRoute: () => root,
      path: "$",
      component: () => <Views configuration={configuration} />,
    })
    const router = createRouter({
      routeTree: root.addChildren([splat]),
      history: createBrowserHistory(),
      scrollRestoration,
    })
    render(<TanstackProvider router={router} />)
  }

const ROUTERS: [
  string,
  NavigationPortInterface,
  (configuration: ResourceConfigInterface) => void,
][] = [
  ["TanStack Router", tanstackAdapter, mountTanstack(false)],
  ["TanStack Router with scrollRestoration", tanstackAdapter, mountTanstack(true)],
  [
    "React Router",
    reactRouterAdapter,
    (configuration) => {
      const router = createBrowserRouter([
        {
          path: "*",
          element: (
            <>
              <Views configuration={configuration} />
              <ScrollRestoration />
            </>
          ),
        },
      ])
      render(<RouterProvider router={router} />)
    },
  ],
  [
    "Next.js",
    nextAdapter,
    (configuration) => {
      render(<Views configuration={configuration} />)
    },
  ],
]

const originalNavigation = getPorts().navigation
const originalScrollTo = window.scrollTo

beforeEach(() => {
  scrolled = 0
  window.scrollTo = scrollTo as typeof window.scrollTo
})

afterEach(() => {
  cleanup()
  configurePorts({ navigation: originalNavigation })
  window.scrollTo = originalScrollTo
  localStorage.clear()
})

const rowLink = async (name: RegExp) => {
  const cell = await screen.findByText("Roast")
  return within(cell.closest("tr")!).getByRole("link", { name })
}

const card = () =>
  waitFor(() => {
    const found = document.querySelector<HTMLElement>("[data-record-card='1']")
    expect(found).not.toBeNull()
    return found!
  })

const closeFrame = async () => {
  fireEvent.click(
    screen
      .getByRole("dialog")
      .querySelector<HTMLElement>(
        "[data-slot='dialog-close'], [data-slot='drawer-close']"
      )!
  )
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  await settle()
}

describe.each(ROUTERS)("under %s", (_name, adapter, mount) => {
  const start = async (url: string, configuration: ResourceConfigInterface) => {
    window.history.replaceState(null, "", url)
    configurePorts({ navigation: adapter })
    mount(configuration)
    await settle()
  }

  const scrollDown = () => {
    scrolled = 500
    document.dispatchEvent(new Event("scroll"))
  }

  it.each(["dialog", "drawer"] as const)(
    "opens, edits and closes a record in a %s without moving the page",
    async (frame) => {
      const { id, configuration } = setUp({ read: frame, update: frame })
      await start(`/${id}/${id}/list`, configuration)
      const link = await rowLink(/read/i)
      scrollDown()

      fireEvent.click(link)
      const dialog = await screen.findByRole("dialog")
      await settle()
      expect(scrolled).toBe(500)

      fireEvent.click(within(dialog).getByRole("link", { name: /update/i }))
      await waitFor(() => expect(window.location.pathname).toContain("/update/1"))
      await settle()
      expect(scrolled).toBe(500)

      await closeFrame()
      expect(window.location.pathname).toBe(`/${id}/${id}/list`)
      expect(scrolled).toBe(500)
    }
  )

  it("opens a board's card without moving the page", async () => {
    const { id, configuration } = setUp()
    await start(`/${id}/${id}/list?variant=board`, configuration)
    const found = await card()
    scrollDown()

    fireEvent.click(found)
    await screen.findByRole("dialog")
    await settle()
    expect(scrolled).toBe(500)

    await closeFrame()
    expect(scrolled).toBe(500)
  })

  it("opens a feed's event without moving the page", async () => {
    const { id, configuration } = setUp()
    await start(`/${id}/${id}/list?variant=feed`, configuration)
    const link = await screen.findByRole("link", { name: "Roast" })
    scrollDown()

    fireEvent.click(link)
    await screen.findByRole("dialog")
    await settle()
    expect(scrolled).toBe(500)
  })

  it("closes a record reached by its URL without moving the page", async () => {
    const { id, configuration } = setUp()
    await start(`/${id}/${id}/list/${id}/read/1`, configuration)
    await screen.findByRole("dialog")
    scrollDown()

    await closeFrame()
    expect(window.location.pathname).toBe(`/${id}/${id}/list`)
    expect(scrolled).toBe(500)
  })

  it("arrives at the top of a record opened on its own page", async () => {
    const { id, configuration } = setUp({ read: "page" })
    await start(`/${id}/${id}/list`, configuration)
    const link = await rowLink(/read/i)
    scrollDown()

    fireEvent.click(link)
    await waitFor(() => expect(window.location.pathname).toContain("/read/1"))
    await waitFor(() => expect(scrolled).toBe(0))
  })

  it("arrives at the top of a board card opened on its own page", async () => {
    const { id, configuration } = setUp({ read: "page" })
    await start(`/${id}/${id}/list?variant=board`, configuration)
    const found = await card()
    scrollDown()

    fireEvent.click(found)
    await waitFor(() => expect(window.location.pathname).toContain("/read/1"))
    await waitFor(() => expect(scrolled).toBe(0))
  })
})
