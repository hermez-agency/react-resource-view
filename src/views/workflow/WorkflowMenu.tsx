import { useEffect, useRef } from "react"
import { Menu } from "@base-ui/react/menu"
import type { LucideIcon } from "lucide-react"
import { cn } from "@/ui/cn"
import type {
  WorkflowNodeType,
  WorkflowPosition,
} from "@/views/workflow/workflowGraph"
import { NODE_TYPES } from "@/views/workflow/nodeText"

export interface WorkflowMenuEntry {
  label: string
  icon: LucideIcon
  /** The keys doing the same without the menu. */
  keys?: string
  destructive?: boolean
  disabled?: boolean
  run: () => void
}

export interface WorkflowMenuState {
  /** What it opens beside: an element, or a point of the window. */
  anchor: Element | WorkflowPosition
  label: string
  groups: { label?: string; entries: WorkflowMenuEntry[] }[]
}

/** One entry per type of node: what every "+" opens. */
export const nodeTypeEntries = (
  add: (type: WorkflowNodeType) => void
): WorkflowMenuEntry[] =>
  (Object.keys(NODE_TYPES) as WorkflowNodeType[]).map((type) => ({
    label: NODE_TYPES[type].label(),
    icon: NODE_TYPES[type].icon,
    run: () => add(type),
  }))

/** The menu of the view: of a "+", a node, a link or a step. */
export function WorkflowMenu({
  menu,
  onClose,
}: {
  menu?: WorkflowMenuState
  onClose: () => void
}) {
  // Still drawn while it fades out.
  const last = useRef(menu)
  if (menu) last.current = menu
  const popup = useRef<HTMLDivElement>(null)
  // Opened from the keyboard, it starts on its first entry.
  useEffect(() => {
    if (!menu || !document.activeElement?.matches(":focus-visible")) return
    const frame = requestAnimationFrame(() =>
      popup.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
    )

    return () => cancelAnimationFrame(frame)
  }, [menu])
  const { anchor, label, groups } = last.current ?? {}
  if (!anchor || !groups) return null

  return (
    <Menu.Root
      open={!!menu}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <Menu.Portal>
        <Menu.Positioner
          className="isolate z-50 outline-none"
          side="bottom"
          align={anchor instanceof Element ? "center" : "start"}
          sideOffset={anchor instanceof Element ? 6 : 0}
          anchor={
            anchor instanceof Element
              ? anchor
              : {
                  getBoundingClientRect: () =>
                    DOMRect.fromRect({ x: anchor.x, y: anchor.y }),
                }
          }
        >
          <Menu.Popup
            ref={popup}
            data-slot="workflow-menu"
            aria-label={label}
            // Back to what it was opened from, unless the action took the focus.
            finalFocus
            className="max-h-(--available-height) min-w-48 origin-(--transform-origin) overflow-y-auto rounded-xl bg-popover p-1 text-sm text-popover-foreground shadow-lg ring-1 ring-foreground/10 transition-[opacity,scale] duration-150 ease-out outline-none data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0 motion-reduce:transition-none"
          >
            {groups.map((group, index) => (
              <Menu.Group
                key={index}
                className={cn(index > 0 && "mt-1 border-t pt-1")}
              >
                {group.label && (
                  <Menu.GroupLabel className="px-2.5 py-1.5 text-xs font-medium text-muted-foreground">
                    {group.label}
                  </Menu.GroupLabel>
                )}
                {group.entries.map((entry) => (
                  <Menu.Item
                    key={entry.label}
                    disabled={entry.disabled}
                    closeOnClick={false}
                    onClick={(event) => {
                      // It would take back the focus the action gives.
                      event.preventBaseUIHandler()
                      onClose()
                      entry.run()
                    }}
                    className={cn(
                      "flex cursor-default items-center gap-2.5 rounded-lg px-2.5 py-1.5 outline-none select-none data-disabled:opacity-50 data-highlighted:bg-muted pointer-coarse:py-2.5 [&_svg]:size-4 [&_svg]:shrink-0",
                      entry.destructive && "text-destructive"
                    )}
                  >
                    <entry.icon aria-hidden="true" />
                    <span className="flex-1">{entry.label}</span>
                    {entry.keys && (
                      <span
                        aria-hidden="true"
                        className="pl-4 text-xs text-muted-foreground"
                      >
                        {entry.keys}
                      </span>
                    )}
                  </Menu.Item>
                ))}
              </Menu.Group>
            ))}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  )
}
