import * as React from "react"
import { ChevronRight } from "lucide-react"
import { Link } from "@/ports"
import { useScopeContext } from "@/scope/Scope"
import { MenuItemInterface } from "@/menu/menu"
import { useIsActiveMenuEntry } from "@/admin/useIsActiveMenuEntry"
import { cn } from "@/ui/cn"
import { externalLinkProps, isExternalHref } from "@/internal/url/externalLink"
import { ScrollArea } from "@/ui/scroll-area"
import { Popover, PopoverContent, PopoverTrigger } from "@/ui/popover"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/ui/tooltip"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/ui/collapsible"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar,
} from "@/ui/sidebar"

const OPEN_GROUPS_STORAGE_KEY = "react-resource-view:admin-sidebar-open-groups"

function readOpenGroups(): Record<string, boolean> {
  if (typeof window === "undefined") return {}

  try {
    return JSON.parse(window.localStorage.getItem(OPEN_GROUPS_STORAGE_KEY) ?? "{}")
  } catch {
    return {}
  }
}

function writeOpenGroups(groups: Record<string, boolean>) {
  if (typeof window === "undefined") return

  try {
    window.localStorage.setItem(OPEN_GROUPS_STORAGE_KEY, JSON.stringify(groups))
  } catch {
    // Storage disabled or full: the menu just forgets which groups were open.
  }
}

export interface AdminSidebarNavProps {
  logo?: React.ReactNode
  /** Replaces `logo` in the sidebar folded into its icon rail — a pictogram. */
  logoCollapsed?: React.ReactNode
  /** Pinned at the bottom of the sidebar, below `footerMenu`. */
  footer?: React.ReactNode
  /** Links pinned at the bottom of the sidebar — help, support, docs... */
  footerMenu?: MenuItemInterface[]
  /** Heading above `footerMenu` — "Need help?". */
  footerMenuTitle?: string
}

/**
 * The desktop sidebar of a ready-made admin layout: the scope's `menu`
 * rendered as a two-level navigation, with sub-groups collapsible and their
 * open state remembered across reloads, and an optional block pinned at the
 * bottom. Folded into its icon rail, it keeps the logo and the icons of the
 * entries, each with its label in a tooltip; a group opens in a small floating
 * menu, and `footer` is dropped.
 *
 * Nothing here is specific to a project — swap it out entirely by passing a
 * different `decoratorComponent` to a scope if this shape doesn't fit.
 */
export function AdminSidebarNav({
  logo,
  logoCollapsed,
  footer,
  footerMenu,
  footerMenuTitle,
}: AdminSidebarNavProps) {
  const scope = useScopeContext()?.scope
  const items = (scope?.menu ?? []).filter((item) => !item.hidden)
  const { iconRail } = useSidebar()
  // The rail only has room for an icon: an entry without one is left out.
  const footerItems = (footerMenu ?? []).filter(
    (item) => !item.hidden && (!iconRail || item.icon)
  )
  const headerLogo = iconRail ? (logoCollapsed ?? logo) : logo

  return (
    <Sidebar>
      {headerLogo && (
        <SidebarHeader
          className={cn(
            "h-16 justify-center px-4",
            // Whatever the logo is, it stays inside the rail.
            iconRail &&
              "items-center overflow-hidden px-2 [&>*]:max-w-full [&_img]:max-w-full [&_svg]:max-w-full"
          )}
        >
          {headerLogo}
        </SidebarHeader>
      )}
      <SidebarContent>
        <SidebarGroup>
          <ScrollArea className="min-h-0 flex-1">
            <SidebarMenu>
              {items.map((item) => (
                <NavItem key={item.name} item={item} />
              ))}
            </SidebarMenu>
          </ScrollArea>
        </SidebarGroup>
      </SidebarContent>
      {(footerItems.length > 0 || (footer && !iconRail)) && (
        <SidebarFooter>
          {footerItems.length > 0 && (
            <nav aria-label={footerMenuTitle}>
              {footerMenuTitle && !iconRail && (
                <div className="fc px-3 pb-1 text-xs font-medium text-muted-foreground">
                  {footerMenuTitle}
                </div>
              )}
              <SidebarMenu>
                {footerItems.map((item) =>
                  isExternalHref(item.href) ? (
                    <SidebarMenuItem key={item.name}>
                      <ExternalNavLink item={item} />
                    </SidebarMenuItem>
                  ) : (
                    <NavItem key={item.name} item={item} />
                  )
                )}
              </SidebarMenu>
            </nav>
          )}
          {!iconRail && footer}
        </SidebarFooter>
      )}
    </Sidebar>
  )
}

// Leaves the application: a plain anchor, not a router link that would try to
// resolve it as one of its pages.
function ExternalNavLink({ item }: { item: MenuItemInterface }) {
  const { iconRail } = useSidebar()

  return (
    <WithTooltip label={item.name} enabled={iconRail}>
      <SidebarMenuButton
        className={iconRail ? RAIL_BUTTON : undefined}
        render={<a {...externalLinkProps(item.href!)} />}
      >
        {item.icon && <item.icon />}
        <Label iconRail={iconRail}>{item.name}</Label>
      </SidebarMenuButton>
    </WithTooltip>
  )
}

// A button of the icon rail: the icon alone, centred.
const RAIL_BUTTON = "justify-center px-0"

// The label stays in the DOM when folded — the accessible name of the entry —
// but is only read, not shown.
function Label({
  iconRail,
  children,
}: {
  iconRail: boolean
  children: React.ReactNode
}) {
  return <span className={cn("fc truncate", iconRail && "sr-only")}>{children}</span>
}

// The label of an entry of the icon rail, in a tooltip on hover and focus.
function WithTooltip({
  label,
  enabled,
  children,
}: {
  label: string
  enabled: boolean
  children: React.ReactElement
}) {
  if (!enabled) return children

  return (
    <Tooltip>
      <TooltipTrigger render={children} />
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

function NavItem({ item }: { item: MenuItemInterface }) {
  const hasChildren = !!item.items && item.items.length > 0

  // A group with sub-navigation opens on its first page; the header shows the
  // sibling pages as tabs (see AdminHeader), so the sidebar only needs one
  // link for the whole group.
  if (hasChildren && item.subNavigation) {
    return (
      <SidebarMenuItem>
        <GroupLink item={item} />
      </SidebarMenuItem>
    )
  }

  if (hasChildren) {
    return <NavItemWithChildren item={item} />
  }

  return (
    <SidebarMenuItem>
      <NavLink item={item} />
    </SidebarMenuItem>
  )
}

function NavItemWithChildren({ item }: { item: MenuItemInterface }) {
  const { iconRail } = useSidebar()

  return iconRail ? <RailGroup item={item} /> : <ExpandedGroup item={item} />
}

// A group in the icon rail: its icon, lit when a page of the group is on
// screen, opening the sub-entries in a floating menu on hover or click.
function RailGroup({ item }: { item: MenuItemInterface }) {
  const isActive = useIsActiveMenuEntry()
  const [open, setOpen] = React.useState(false)
  const children = item.items?.filter((subItem) => !subItem.hidden) ?? []
  const hasActiveChild = children.some(isActive)

  return (
    <SidebarMenuItem>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          openOnHover
          delay={100}
          render={
            <SidebarMenuButton
              isActive={hasActiveChild}
              data-active-child={hasActiveChild || undefined}
              className={RAIL_BUTTON}
            >
              {item.icon && <item.icon />}
              <span className="sr-only">{item.name}</span>
            </SidebarMenuButton>
          }
        />
        <PopoverContent
          side="right"
          align="start"
          sideOffset={8}
          className="w-52 gap-1 rounded-2xl p-2"
        >
          <div className="px-3 py-1 text-xs font-medium text-muted-foreground">
            {item.name}
          </div>
          <ul className="flex flex-col gap-1">
            {children.map((subItem) => (
              <li key={subItem.name} onClick={() => setOpen(false)}>
                <NavSubLink item={subItem} />
              </li>
            ))}
          </ul>
        </PopoverContent>
      </Popover>
    </SidebarMenuItem>
  )
}

function ExpandedGroup({ item }: { item: MenuItemInterface }) {
  const isActive = useIsActiveMenuEntry()
  const hasActiveChild = item.items?.some(isActive) ?? false
  const [open, setOpen] = React.useState<boolean>(
    () => hasActiveChild || (readOpenGroups()[item.name] ?? true)
  )

  // Reaching one of its pages — a click, the back button, a link from inside a
  // view — unfolds the group even if the reader had folded it: the entry lit
  // for the page on screen must be in sight. Adjusted during render rather
  // than in an effect, so the group never paints folded first.
  const [hadActiveChild, setHadActiveChild] = React.useState(hasActiveChild)
  if (hasActiveChild !== hadActiveChild) {
    setHadActiveChild(hasActiveChild)
    if (hasActiveChild) setOpen(true)
  }

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen)
    writeOpenGroups({ ...readOpenGroups(), [item.name]: nextOpen })
  }

  return (
    <Collapsible open={open} onOpenChange={handleOpenChange}>
      <SidebarMenuItem>
        <CollapsibleTrigger
          render={
            // Marked more quietly than the page itself: the accent colour and
            // a heavier weight, no background, so the sub-entry stays the one
            // that reads as selected.
            <SidebarMenuButton
              data-active-child={hasActiveChild || undefined}
              className={cn(hasActiveChild && "font-semibold text-primary")}
            >
              {item.icon && <item.icon />}
              <span className="fc">{item.name}</span>
              <ChevronRight
                className={cn(
                  "ml-auto transition-transform duration-200",
                  open && "rotate-90"
                )}
              />
            </SidebarMenuButton>
          }
        />
        <CollapsibleContent>
          <SidebarMenuSub>
            {item.items
              ?.filter((subItem) => !subItem.hidden)
              .map((subItem) => (
                <SidebarMenuSubItem key={subItem.name}>
                  <NavSubLink item={subItem} />
                </SidebarMenuSubItem>
              ))}
          </SidebarMenuSub>
        </CollapsibleContent>
      </SidebarMenuItem>
    </Collapsible>
  )
}

function GroupLink({ item }: { item: MenuItemInterface }) {
  const isActive = useIsActiveMenuEntry()
  const children = item.items?.filter((subItem) => !subItem.hidden) ?? []
  const href = item.href ?? children[0]?.href ?? "/"
  const active = children.some(isActive)
  const { iconRail } = useSidebar()

  return (
    <WithTooltip label={item.name} enabled={iconRail}>
      <SidebarMenuButton
        isActive={active}
        aria-current={active ? "page" : undefined}
        className={iconRail ? RAIL_BUTTON : undefined}
        render={<Link to={href} />}
      >
        {item.icon && <item.icon />}
        <Label iconRail={iconRail}>{item.name}</Label>
      </SidebarMenuButton>
    </WithTooltip>
  )
}

function NavLink({ item }: { item: MenuItemInterface }) {
  const isActive = useIsActiveMenuEntry()
  const { iconRail } = useSidebar()

  if (item.component) {
    const Component = item.component
    return <Component menuItem={item} />
  }

  const active = isActive(item)

  return (
    <WithTooltip label={item.name} enabled={iconRail}>
      <SidebarMenuButton
        isActive={active}
        aria-current={active ? "page" : undefined}
        className={iconRail ? RAIL_BUTTON : undefined}
        render={<Link to={item.href || "/"} />}
      >
        {item.icon && <item.icon />}
        <Label iconRail={iconRail}>{item.name}</Label>
        {!iconRail && <EntryBadge item={item} />}
      </SidebarMenuButton>
    </WithTooltip>
  )
}

function EntryBadge({ item }: { item: MenuItemInterface }) {
  if (!item.badge) return null
  const Badge = item.badge

  return (
    <span
      data-slot="sidebar-menu-badge"
      className="ml-auto shrink-0 font-mono text-[0.7rem] tabular-nums opacity-80"
    >
      <Badge menuItem={item} />
    </span>
  )
}

function NavSubLink({ item }: { item: MenuItemInterface }) {
  const isActive = useIsActiveMenuEntry()

  if (item.component) {
    const Component = item.component
    return <Component menuItem={item} />
  }

  const active = isActive(item)

  return (
    <SidebarMenuSubButton
      isActive={active}
      aria-current={active ? "page" : undefined}
      render={<Link to={item.href || "/"} />}
    >
      {item.icon && <item.icon />}
      <span className="fc truncate">{item.name}</span>
      <EntryBadge item={item} />
    </SidebarMenuSubButton>
  )
}
