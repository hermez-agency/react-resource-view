"use client"

import * as React from "react"
import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { cva, type VariantProps } from "class-variance-authority"
import { PanelLeftIcon } from "lucide-react"
import { Trans } from "react-mini-i18n"

import { cn } from "@/ui/cn"
import { Button } from "@/ui/button"
import { Drawer, DrawerContent } from "@/ui/drawer"
import { useIsMobile } from "@/internal/browser/useIsMobile"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/ui/tooltip"

const SIDEBAR_WIDTH = "16rem"
const SIDEBAR_WIDTH_MOBILE = "18rem"
const SIDEBAR_WIDTH_ICON = "3.5rem"
const SIDEBAR_COOKIE_NAME = "sidebar_state"
const SIDEBAR_COOKIE_MAX_AGE = 60 * 60 * 24 * 365

/**
 * How the desktop column folds: `"icon"` keeps a narrow rail of icons,
 * `"offcanvas"` hides it entirely, `"none"` never folds.
 */
type SidebarCollapsible = "icon" | "offcanvas" | "none"

type SidebarContextProps = {
  /** Whether the column is unfolded, on a screen wide enough to hold one. */
  open: boolean
  /** The column is folded into its icon rail (`collapsible="icon"` only). */
  iconRail: boolean
  collapsible: SidebarCollapsible
  openMobile: boolean
  setOpenMobile: (open: boolean) => void
  isMobile: boolean
  toggleSidebar: () => void
}

const SidebarContext =
  /* @__PURE__ */ React.createContext<SidebarContextProps | null>(null)

function useSidebar() {
  const context = React.useContext(SidebarContext)
  if (!context) {
    throw new Error("useSidebar must be used within a SidebarProvider.")
  }

  return context
}

function readSidebarCookie(): boolean {
  if (typeof document === "undefined") return true

  const match = document.cookie
    .split("; ")
    .find((entry) => entry.startsWith(`${SIDEBAR_COOKIE_NAME}=`))

  return match ? match.split("=")[1] !== "false" : true
}

function writeSidebarCookie(open: boolean) {
  if (typeof document === "undefined") return

  document.cookie = `${SIDEBAR_COOKIE_NAME}=${open}; path=/; max-age=${SIDEBAR_COOKIE_MAX_AGE}; SameSite=Lax`
}

/**
 * Minimal version of the shadcn sidebar: a drawer on mobile, and on desktop a
 * column that folds into an icon rail, folds away, or never folds
 * (`collapsible`). Its open state is kept in the `sidebar_state` cookie, like
 * the shadcn one.
 */
function SidebarProvider({
  className,
  style,
  children,
  collapsible = "icon",
  ...props
}: React.ComponentProps<"div"> & { collapsible?: SidebarCollapsible }) {
  const isMobile = useIsMobile()
  const [openState, setOpenState] = React.useState(readSidebarCookie)
  // "none" never folds, whatever an earlier cookie says.
  const open = collapsible === "none" || openState
  const setOpen = React.useCallback((next: boolean) => {
    setOpenState(next)
    writeSidebarCookie(next)
  }, [])
  const [openMobile, setOpenMobile] = React.useState(false)

  // One trigger, two sidebars: the drawer on mobile, the column on desktop.
  // Toggling the one that is not on screen is what made the button look dead.
  const toggleSidebar = React.useCallback(() => {
    if (isMobile) {
      setOpenMobile((current) => !current)
      return
    }

    if (collapsible !== "none") setOpen(!open)
  }, [isMobile, collapsible, open, setOpen])

  const iconRail = !isMobile && collapsible === "icon" && !open

  const contextValue = React.useMemo<SidebarContextProps>(
    () => ({
      isMobile,
      open,
      iconRail,
      collapsible,
      openMobile,
      setOpenMobile,
      toggleSidebar,
    }),
    [isMobile, open, iconRail, collapsible, openMobile, toggleSidebar]
  )

  return (
    <SidebarContext.Provider value={contextValue}>
      <div
        data-slot="sidebar-wrapper"
        style={
          {
            "--sidebar-width": SIDEBAR_WIDTH,
            "--sidebar-width-icon": SIDEBAR_WIDTH_ICON,
            ...style,
          } as React.CSSProperties
        }
        className={cn("flex min-h-svh w-full", className)}
        {...props}
      >
        {children}
      </div>
    </SidebarContext.Provider>
  )
}

function Sidebar({ className, children, ...props }: React.ComponentProps<"div">) {
  const { isMobile, open, iconRail, collapsible, openMobile, setOpenMobile } =
    useSidebar()

  if (isMobile) {
    return (
      <Drawer
        open={openMobile}
        onOpenChange={setOpenMobile}
        swipeDirection="left"
        modal
      >
        <DrawerContent
          className="h-full w-(--sidebar-width) rounded-none border-r border-border p-0"
          style={{ "--sidebar-width": SIDEBAR_WIDTH_MOBILE } as React.CSSProperties}
        >
          <div className="flex h-full w-full flex-col">{children}</div>
        </DrawerContent>
      </Drawer>
    )
  }

  return (
    <div
      data-slot="sidebar"
      data-state={open ? "expanded" : "collapsed"}
      data-collapsible={open ? undefined : collapsible}
      className={cn(
        "sticky top-0 hidden h-svh shrink-0 overflow-hidden border-r border-border bg-card text-foreground transition-[width] duration-200 md:flex",
        open
          ? "w-(--sidebar-width)"
          : iconRail
            ? "w-(--sidebar-width-icon)"
            : "w-0 border-r-0",
        className
      )}
      {...props}
    >
      {/* Offcanvas: the column keeps its width while the frame around it
          closes, so the menu slides out of sight rather than being squeezed on
          the way. The icon rail is squeezed instead, its labels being gone. */}
      <div
        className={cn(
          "flex h-full flex-col",
          iconRail ? "w-full" : "w-(--sidebar-width)"
        )}
        inert={!open && !iconRail}
      >
        {children}
      </div>
    </div>
  )
}

function SidebarTrigger({
  className,
  onClick,
  ...props
}: React.ComponentProps<typeof Button>) {
  const { toggleSidebar } = useSidebar()

  return (
    <Button
      data-slot="sidebar-trigger"
      variant="ghost"
      size="icon-sm"
      className={cn(className)}
      onClick={(event) => {
        onClick?.(event)
        toggleSidebar()
      }}
      {...props}
    >
      <PanelLeftIcon />
      <span className="sr-only">
        <Trans>Toggle sidebar</Trans>
      </span>
    </Button>
  )
}

function SidebarInset({ className, ...props }: React.ComponentProps<"main">) {
  return (
    <main
      data-slot="sidebar-inset"
      // `min-w-0`: a flex item grows to its content otherwise, and a page
      // wider than the screen — a board of seven columns — took the bar over
      // it past the right edge instead of scrolling inside.
      className={cn(
        "relative flex w-full min-w-0 flex-1 flex-col bg-background",
        className
      )}
      {...props}
    />
  )
}

function SidebarHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sidebar-header"
      className={cn("flex flex-col gap-2 p-2", className)}
      {...props}
    />
  )
}

function SidebarFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sidebar-footer"
      className={cn("flex flex-col gap-2 p-2", className)}
      {...props}
    />
  )
}

function SidebarContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sidebar-content"
      className={cn(
        "flex min-h-0 flex-1 flex-col gap-2 overflow-auto [scrollbar-width:thin] [scrollbar-color:var(--border)_transparent]",
        className
      )}
      {...props}
    />
  )
}

function SidebarGroup({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sidebar-group"
      className={cn("relative flex w-full min-w-0 flex-col p-2", className)}
      {...props}
    />
  )
}

function SidebarMenu({ className, ...props }: React.ComponentProps<"ul">) {
  return (
    <ul
      data-slot="sidebar-menu"
      className={cn("flex w-full min-w-0 flex-col gap-0.5", className)}
      {...props}
    />
  )
}

function SidebarMenuItem({ className, ...props }: React.ComponentProps<"li">) {
  return (
    <li
      data-slot="sidebar-menu-item"
      className={cn("group/menu-item relative", className)}
      {...props}
    />
  )
}

const sidebarMenuButtonVariants = /* @__PURE__ */ cva(
  "peer/menu-button flex w-full items-center gap-2 overflow-hidden rounded-xl px-3 py-2 text-left text-sm font-medium outline-hidden transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring/30 data-active:bg-primary data-active:text-primary-foreground data-active:hover:bg-primary data-active:hover:text-primary-foreground [&_svg]:size-4 [&_svg]:shrink-0"
)

function SidebarMenuButton({
  render,
  isActive = false,
  tooltip,
  className,
  ...props
}: useRender.ComponentProps<"button"> &
  React.ComponentProps<"button"> & {
    isActive?: boolean
    /**
     * Shown beside the button on hover and keyboard focus, only while the
     * sidebar is folded into its icon rail (never on mobile, where the sidebar
     * is a drawer). The button keeps its own accessible name: keep the label in
     * the DOM, `sr-only` when folded.
     */
    tooltip?: React.ReactNode
  } & VariantProps<typeof sidebarMenuButtonVariants>) {
  const { iconRail } = useSidebar()
  const button = useRender({
    defaultTagName: "button",
    props: mergeProps<"button">(
      { className: cn(sidebarMenuButtonVariants(), className) },
      props
    ),
    render,
    state: { slot: "sidebar-menu-button", active: isActive },
  })

  if (!tooltip || !iconRail) return button

  return (
    <Tooltip>
      <TooltipTrigger render={button} />
      <TooltipContent>{tooltip}</TooltipContent>
    </Tooltip>
  )
}

function SidebarMenuSub({ className, ...props }: React.ComponentProps<"ul">) {
  return (
    <ul
      data-slot="sidebar-menu-sub"
      className={cn(
        "mx-3.5 flex min-w-0 flex-col gap-1 border-l border-border px-2.5 py-0.5",
        className
      )}
      {...props}
    />
  )
}

function SidebarMenuSubItem({ className, ...props }: React.ComponentProps<"li">) {
  return (
    <li
      data-slot="sidebar-menu-sub-item"
      className={cn("relative", className)}
      {...props}
    />
  )
}

function SidebarMenuSubButton({
  render,
  isActive = false,
  className,
  ...props
}: useRender.ComponentProps<"a"> &
  React.ComponentProps<"a"> & {
    isActive?: boolean
  }) {
  return useRender({
    defaultTagName: "a",
    props: mergeProps<"a">(
      {
        className: cn(
          "flex h-8 min-w-0 items-center gap-2 overflow-hidden rounded-xl px-3 text-sm outline-hidden transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring/30 data-active:bg-primary data-active:text-primary-foreground data-active:hover:bg-primary data-active:hover:text-primary-foreground [&_svg]:size-4 [&_svg]:shrink-0",
          className
        ),
      },
      props
    ),
    render,
    state: { slot: "sidebar-menu-sub-button", active: isActive },
  })
}

export {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
}
export type { SidebarCollapsible }
