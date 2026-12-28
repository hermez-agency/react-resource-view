import type { ReactNode } from "react"
import type { LucideIcon } from "lucide-react"
import { X } from "lucide-react"
import { translate } from "react-mini-i18n"
import { Button } from "@/ui/button"
import { cn } from "@/ui/cn"
import { SOLID_POPOVER } from "@/views/workflow/nodeText"

export interface SelectionAction {
  label: string
  icon: LucideIcon
  keys?: string
  run: () => void
}

/** What is selected, and what to do with it, over the top of the graph. */
export function WorkflowSelectionBar({
  children,
  actions,
  onClear,
}: {
  children: ReactNode
  actions: SelectionAction[]
  onClear: () => void
}) {
  return (
    <div
      data-canvas-controls
      data-slot="workflow-selection-bar"
      className={cn(
        SOLID_POPOVER,
        "absolute inset-x-2 top-2 z-5 mx-auto flex w-fit max-w-[calc(100%-1rem)] cursor-default items-center gap-1 rounded-lg border p-1 pl-3 shadow-md"
      )}
    >
      <span role="status" className="mr-1 truncate text-sm tabular-nums">
        {children}
      </span>
      {actions.map(({ label, icon: Icon, keys, run }) => (
        <Button
          key={label}
          variant="ghost"
          size="icon-sm"
          aria-label={label}
          title={keys ? `${label} (${keys})` : label}
          onClick={run}
        >
          <Icon />
        </Button>
      ))}
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={translate("Deselect all")}
        title={translate("Deselect all")}
        onClick={onClear}
      >
        <X />
      </Button>
    </div>
  )
}
