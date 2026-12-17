import { afterEach, describe, expect, it, vi } from "vitest"
import { act, fireEvent, render, screen, within } from "@testing-library/react"
import { createItemMenuWithResource, createViewResource, layout } from "@/index"
import ResourceViewProvider from "@/provider/ResourceViewProvider"
import { AdminLayout, createAdminLayout } from "@/admin/AdminLayout"
import { ScopeInterface } from "@/scope/scopeInterface"
import { ViewResourceContextParams } from "@/ViewResourceContext"
import { ActionList } from "react-data-form"
import { Bug } from "lucide-react"

/**
 * `AdminLayout` used as a scope's `decoratorComponent`: a ready-made admin
 * shell built from nothing but the scope's `menu`.
 */
interface Article {
  "@id": string
  "@type": string
  id: string
  title: string
}

function ArticleList() {
  return <div data-testid="rows" />
}

const articlesResource = createViewResource<Article>("admin_articles", {
  name: "Articles",
  storage: "local",
  permissions: { create: false },
  repository: {
    getItem: async () => ({
      data: {
        "@id": "/api/articles/1",
        "@type": "Article",
        id: "1",
        title: "Describing a form as data",
      },
    }),
    getCollection: async () => ({
      data: {
        "@id": "admin_articles",
        "@type": "Collection",
        member: [],
        totalItems: 0,
      },
    }),
  },
  views: {
    list: { layouts: [layout.table({ components: { list: ArticleList } })] },
  },
})

const usersResource = createViewResource<Article>("admin_users", {
  name: "Users",
  storage: "local",
  repository: {
    getCollection: async () => ({
      data: {
        "@id": "admin_users",
        "@type": "Collection",
        member: [],
        totalItems: 0,
      },
    }),
  },
  views: {
    list: { layouts: [layout.table({ components: { list: ArticleList } })] },
  },
})

// A board: the one view of the scope that takes the page's whole width.
const tasksResource = createViewResource<Article>("admin_tasks", {
  name: "Tasks",
  storage: "local",
  repository: {
    getCollection: async () => ({
      data: {
        "@id": "admin_tasks",
        "@type": "Collection",
        member: [],
        totalItems: 0,
      },
    }),
  },
  fullWidth: true,
  views: {
    list: { layouts: [layout.table({ components: { list: ArticleList } })] },
  },
})

const adminScope: ScopeInterface = {
  name: "admin",
  label: "Back office",
  decoratorComponent: AdminLayout,
  resources: [articlesResource, usersResource, tasksResource],
  menu: [articlesResource, usersResource],
  defaultViewResourceContextParams: {
    resourceId: articlesResource["@id"],
  },
}

// `configuration.scopes` resolves the scope through `use()`, inside the
// `Suspense` boundary `ResourceViewProvider` sets up for that. Rendering
// outside `act` leaves that first suspend-and-resolve cycle unflushed.
async function renderAdmin(
  viewResourceContextParams?: ViewResourceContextParams,
  decoratorComponent?: ScopeInterface["decoratorComponent"]
) {
  let result!: ReturnType<typeof render>

  await act(async () => {
    result = render(
      <ResourceViewProvider
        viewResourceContextParams={viewResourceContextParams}
        configuration={{
          scopes: { admin: async () => adminScope },
          defaultScope: "admin",
          decoratorComponent,
        }}
      />
    )
  })

  return result
}

const helpMenu = [
  { name: "Documentation", href: "https://example.com/docs" },
  { name: "Contact", href: "mailto:support@example.com" },
  createItemMenuWithResource({ resource: usersResource, scope: "admin" }),
]

function mockNarrowScreen() {
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query) =>
      ({
        matches: true,
        media: query,
        onchange: null,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
        dispatchEvent: () => false,
      }) as MediaQueryList
  )
}

describe("AdminLayout", () => {
  afterEach(() => {
    vi.restoreAllMocks()
    document.cookie = "sidebar_state=; path=/; max-age=0"
  })

  it("renders the scope's menu as navigation links, and the current view", async () => {
    await renderAdmin()

    expect(screen.getByRole("heading", { name: "Articles" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Articles" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Users" })).toBeInTheDocument()
  })

  it("folds the sidebar away when the top bar button is pressed", async () => {
    // The regression this guards: the button only ever opened the mobile
    // drawer, so on the screen where it is shown — the wide one — pressing it
    // did nothing at all.
    await renderAdmin()

    const sidebar = document.querySelector('[data-slot="sidebar"]')
    expect(sidebar).toHaveAttribute("data-state", "expanded")

    await act(async () => {
      screen.getByRole("button", { name: "Toggle sidebar" }).click()
    })

    expect(sidebar).toHaveAttribute("data-state", "collapsed")
  })

  it("swaps the sidebar for a bottom navigation bar on narrow screens", async () => {
    mockNarrowScreen()

    await renderAdmin()

    expect(screen.getByRole("heading", { name: "Articles" })).toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "Articles" })).toBeNull()
    // Found by its slot, and the page on screen said by its entry.
    const bar = document.querySelector(
      '[data-slot="admin-mobile-nav"]'
    ) as HTMLElement
    expect(within(bar).getByRole("button", { name: "Articles" })).toHaveAttribute(
      "aria-current",
      "page"
    )
  })

  it("moves the entries past mobileNavMaxItems into the More drawer", async () => {
    mockNarrowScreen()

    await renderAdmin(
      undefined,
      createAdminLayout({ mobileNavMaxItems: 1, footerMenu: helpMenu.slice(0, 1) })
    )

    const bar = document.querySelector(
      '[data-slot="admin-mobile-nav"]'
    ) as HTMLElement
    expect(within(bar).getByRole("button", { name: "Articles" })).toBeInTheDocument()
    expect(within(bar).queryByRole("button", { name: "Users" })).toBeNull()
    // Articles is the page on screen, and it stays in the bar.
    expect(within(bar).getByRole("button", { name: "More" })).not.toHaveAttribute(
      "aria-current"
    )

    await act(async () => {
      within(bar).getByRole("button", { name: "More" }).click()
    })

    const names = screen
      .getAllByRole("button")
      .map((button) => button.textContent)
      .filter((name) => name === "Users" || name === "Documentation")
    expect(names).toEqual(["Users", "Documentation"].slice(0, names.length))
    expect(names).toHaveLength(1)
    expect(screen.getByRole("link", { name: "Documentation" })).toBeInTheDocument()
  })

  it("marks More as current when the page on screen is in the drawer", async () => {
    mockNarrowScreen()

    window.history.replaceState(null, "", "/admin/admin_users/list")
    try {
      await renderAdmin(undefined, createAdminLayout({ mobileNavMaxItems: 1 }))
    } finally {
      window.history.replaceState(null, "", "/")
    }

    const bar = document.querySelector(
      '[data-slot="admin-mobile-nav"]'
    ) as HTMLElement
    expect(within(bar).getByRole("button", { name: "More" })).toHaveAttribute(
      "aria-current",
      "page"
    )
  })

  it("names the record being edited, and leads back to its list", async () => {
    // The regression this guards: an edit page titled "Edit — Articles" and
    // nothing else, under a top bar with nothing in it — which record, and
    // how to get back, were left for the reader to work out.
    await renderAdmin({
      scope: "admin",
      resourceId: articlesResource["@id"],
      resourceAction: ActionList.update,
      id: "1",
    })

    expect(
      await screen.findByRole("heading", { name: "Describing a form as data" })
    ).toBeInTheDocument()
    expect(screen.getByText("Edit — Articles · #1")).toBeInTheDocument()

    const breadcrumb = screen.getByRole("navigation", { name: "Breadcrumb" })
    expect(breadcrumb).toHaveTextContent("Back office")
    expect(breadcrumb).toHaveTextContent("Describing a form as data")

    const backLinks = screen
      .getAllByRole("link", { name: "Articles" })
      .filter((link) => link.getAttribute("href")?.includes("admin_articles/list"))
    // The one in the breadcrumb, and the one above the title.
    expect(backLinks.length).toBeGreaterThanOrEqual(2)

    expect(screen.getByRole("link", { name: "delete" })).toBeInTheDocument()
  })

  it("lets a view write its own title and actions", async () => {
    const view = articlesResource.views!.update!
    const components = view.components
    view.components = {
      ...components,
      title: () => <h2>Custom title</h2>,
      actions: () => <button>Publish</button>,
    }

    try {
      await renderAdmin({
        scope: "admin",
        resourceId: articlesResource["@id"],
        resourceAction: ActionList.update,
        id: "1",
      })

      expect(
        await screen.findByRole("heading", { name: "Custom title" })
      ).toBeInTheDocument()
      expect(screen.getByRole("button", { name: "Publish" })).toBeInTheDocument()
      expect(screen.queryByRole("link", { name: "delete" })).toBeNull()
    } finally {
      view.components = components
    }
  })

  it("keeps views in a column, unless one asks for the whole width", async () => {
    await renderAdmin()

    const content = document.querySelector('[data-slot="admin-content"]')
    expect(content).toHaveClass("max-w-6xl")
    expect(content).not.toHaveAttribute("data-full-width")
  })

  it("gives the whole width to a view declared fullWidth", async () => {
    await renderAdmin({
      scope: "admin",
      resourceId: tasksResource["@id"],
      resourceAction: ActionList.list,
    })

    const content = document.querySelector('[data-slot="admin-content"]')
    expect(content).not.toHaveClass("max-w-6xl")
    expect(content).toHaveAttribute("data-full-width", "true")
    // The side margins stay.
    expect(content).toHaveClass("px-4")
  })

  it("renders no sidebar footer when none is given", async () => {
    await renderAdmin()

    expect(document.querySelector('[data-slot="sidebar-footer"]')).toBeNull()
    expect(screen.queryByRole("button", { name: "More" })).toBeNull()
  })

  it("pins the sidebarFooter at the bottom of the sidebar", async () => {
    await renderAdmin(
      undefined,
      createAdminLayout({
        sidebarFooter: <p>Plan: Pro</p>,
      })
    )

    const footer = document.querySelector('[data-slot="sidebar-footer"]')
    expect(footer).toHaveTextContent("Plan: Pro")
  })

  it("renders the footerMenu under its title, external links in a new tab", async () => {
    await renderAdmin(
      undefined,
      createAdminLayout({
        footerMenu: helpMenu,
        footerMenuTitle: "Need help?",
      })
    )

    const footer = document.querySelector('[data-slot="sidebar-footer"]')!
    expect(footer).toHaveTextContent("Need help?")

    const nav = screen.getByRole("navigation", { name: "Need help?" })
    expect(footer).toContainElement(nav)

    const docs = screen.getByRole("link", { name: "Documentation" })
    expect(docs).toHaveAttribute("href", "https://example.com/docs")
    expect(docs).toHaveAttribute("target", "_blank")
    expect(docs).toHaveAttribute("rel", "noopener noreferrer")

    const contact = screen.getByRole("link", { name: "Contact" })
    expect(contact).toHaveAttribute("href", "mailto:support@example.com")
    expect(contact).not.toHaveAttribute("target")

    // A page of the application stays a router link, in the same tab.
    const users = screen
      .getAllByRole("link", { name: "Users" })
      .find((link) => footer.contains(link))!
    expect(users.getAttribute("href")).toContain("admin_users")
    expect(users).not.toHaveAttribute("target")
  })

  it("lists the footerMenu behind a last entry of the bottom bar on narrow screens", async () => {
    mockNarrowScreen()

    await renderAdmin(
      undefined,
      createAdminLayout({
        footerMenu: helpMenu,
        footerMenuTitle: "Need help?",
      })
    )

    expect(screen.queryByRole("link", { name: "Documentation" })).toBeNull()

    await act(async () => {
      screen.getByRole("button", { name: "Need help?" }).click()
    })

    const docs = await screen.findByRole("link", { name: "Documentation" })
    expect(docs).toHaveAttribute("href", "https://example.com/docs")
    expect(docs).toHaveAttribute("target", "_blank")
    expect(screen.getByRole("link", { name: "Contact" })).toBeInTheDocument()
  })

  describe("command palette", () => {
    const press = (init: KeyboardEventInit) =>
      act(async () => {
        fireEvent.keyDown(document.body, init)
      })

    it("opens on Ctrl+K, lists the permitted destinations and actions, closes on Escape", async () => {
      await renderAdmin(undefined, createAdminLayout({ commandPalette: true }))
      expect(screen.queryByRole("dialog")).toBeNull()

      await press({ key: "k", ctrlKey: true })

      const dialog = await screen.findByRole("dialog")
      expect(within(dialog).getByRole("combobox")).toBeInTheDocument()
      expect(
        within(dialog).getByRole("option", { name: "Articles" })
      ).toBeInTheDocument()
      expect(
        within(dialog).getByRole("option", { name: "Users" })
      ).toBeInTheDocument()
      expect(
        within(dialog).getByRole("option", { name: "Create — Users" })
      ).toBeInTheDocument()
      // Articles refuses `create`: the action is not offered.
      expect(
        within(dialog).queryByRole("option", { name: "Create — Articles" })
      ).toBeNull()

      await act(async () => {
        fireEvent.keyDown(within(dialog).getByRole("combobox"), { key: "Escape" })
      })
      expect(screen.queryByRole("dialog")).toBeNull()
    })

    it("opens on Cmd+K and narrows the entries to what is typed", async () => {
      await renderAdmin(undefined, createAdminLayout({ commandPalette: true }))

      await press({ key: "K", metaKey: true })
      const box = await screen.findByRole("combobox")
      await act(async () => {
        fireEvent.change(box, { target: { value: "use" } })
      })

      expect(screen.getByRole("option", { name: "Users" })).toBeInTheDocument()
      expect(screen.queryByRole("option", { name: "Articles" })).toBeNull()
    })

    it("finds records by title when searchable, and only in permitted resources", async () => {
      const getCollection = vi.spyOn(usersResource, "getCollection")
      const titled = usersResource.views.list
      const previous = titled.titleField
      titled.titleField = "title"

      try {
        await renderAdmin(
          undefined,
          createAdminLayout({ commandPalette: { searchable: true } })
        )
        await press({ key: "k", ctrlKey: true })
        await act(async () => {
          fireEvent.change(await screen.findByRole("combobox"), {
            target: { value: "Ada" },
          })
          await new Promise((resolve) => setTimeout(resolve, 300))
        })

        expect(getCollection).toHaveBeenCalledWith(
          expect.objectContaining({ title: "Ada" }),
          expect.anything()
        )
      } finally {
        titled.titleField = previous
      }
    })

    it("opens on Ctrl+K without any option", async () => {
      await renderAdmin(undefined, createAdminLayout({}))

      await press({ key: "k", ctrlKey: true })

      expect(await screen.findByRole("dialog")).toBeInTheDocument()
    })

    it("does nothing when turned off with false", async () => {
      await renderAdmin(undefined, createAdminLayout({ commandPalette: false }))

      await press({ key: "k", ctrlKey: true })

      expect(screen.queryByRole("dialog")).toBeNull()
    })
  })

  describe("sidebarCollapse", () => {
    const toggle = () => screen.getByRole("button", { name: "Toggle sidebar" })
    const sidebarEl = () => document.querySelector('[data-slot="sidebar"]')!

    it("folds into an icon rail by default, keeping the entries reachable", async () => {
      await renderAdmin(undefined, createAdminLayout({ logo: <b>Full logo</b> }))

      await act(async () => toggle().click())

      expect(sidebarEl()).toHaveAttribute("data-state", "collapsed")
      expect(sidebarEl()).toHaveAttribute("data-collapsible", "icon")
      expect(sidebarEl()).not.toHaveAttribute("inert")
      expect(sidebarEl().className).toContain("w-(--sidebar-width-icon)")
      // Links stay, named by their label, which is no longer shown.
      expect(
        within(sidebarEl() as HTMLElement).getByRole("link", { name: "Users" })
      ).toBeInTheDocument()
    })

    it("shows logoCollapsed in the rail, and logo otherwise", async () => {
      await renderAdmin(
        undefined,
        createAdminLayout({ logo: <b>Full logo</b>, logoCollapsed: <i>Pict</i> })
      )
      const header = () => document.querySelector('[data-slot="sidebar-header"]')!

      expect(header()).toHaveTextContent("Full logo")
      await act(async () => toggle().click())
      expect(header()).toHaveTextContent("Pict")
      expect(header()).not.toHaveTextContent("Full logo")
    })

    it("falls back to the logo when there is no logoCollapsed", async () => {
      await renderAdmin(undefined, createAdminLayout({ logo: <b>Full logo</b> }))
      await act(async () => toggle().click())

      expect(
        document.querySelector('[data-slot="sidebar-header"]')
      ).toHaveTextContent("Full logo")
    })

    it("drops the sidebarFooter and keeps footerMenu icons in the rail", async () => {
      await renderAdmin(
        undefined,
        createAdminLayout({
          sidebarFooter: <p>Plan: Pro</p>,
          footerMenu: [
            { name: "Docs", href: "https://example.com", icon: Bug },
            { name: "No icon", href: "https://example.com/x" },
          ],
          footerMenuTitle: "Need help?",
        })
      )
      await act(async () => toggle().click())

      const footer = document.querySelector('[data-slot="sidebar-footer"]')!
      expect(footer).not.toHaveTextContent("Plan: Pro")
      expect(footer).not.toHaveTextContent("Need help?")
      expect(
        within(footer as HTMLElement).getByRole("link", { name: "Docs" })
      ).toBeInTheDocument()
      expect(
        within(footer as HTMLElement).queryByRole("link", { name: "No icon" })
      ).toBeNull()
    })

    it("remembers the open or folded state in a cookie", async () => {
      const first = await renderAdmin()
      await act(async () => toggle().click())
      expect(document.cookie).toContain("sidebar_state=false")
      first.unmount()

      await renderAdmin()
      expect(sidebarEl()).toHaveAttribute("data-state", "collapsed")
    })

    it('"offcanvas" hides the sidebar entirely', async () => {
      await renderAdmin(
        undefined,
        createAdminLayout({ sidebarCollapse: "offcanvas" })
      )
      await act(async () => toggle().click())

      expect(sidebarEl()).toHaveAttribute("data-state", "collapsed")
      expect(sidebarEl()).toHaveAttribute("data-collapsible", "offcanvas")
      expect(sidebarEl().className).toContain("w-0")
      expect(sidebarEl().firstElementChild).toHaveAttribute("inert")
    })

    it('"none" has no button and keeps the menu open', async () => {
      document.cookie = "sidebar_state=false; path=/"
      await renderAdmin(undefined, createAdminLayout({ sidebarCollapse: "none" }))

      expect(screen.queryByRole("button", { name: "Toggle sidebar" })).toBeNull()
      expect(sidebarEl()).toHaveAttribute("data-state", "expanded")
    })

    it("leaves the mobile bottom bar as it is", async () => {
      mockNarrowScreen()
      await renderAdmin(undefined, createAdminLayout({ sidebarCollapse: "icon" }))

      expect(document.querySelector('[data-slot="sidebar"]')).toBeNull()
      expect(screen.getByRole("button", { name: "Users" })).toBeInTheDocument()
    })
  })
})
