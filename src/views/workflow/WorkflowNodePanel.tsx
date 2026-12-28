import { useId } from "react"
import { ChevronDown, ChevronUp, X } from "lucide-react"
import { translate } from "react-mini-i18n"
import { Button } from "@/ui/button"
import { cn } from "@/ui/cn"
import { SOLID_POPOVER } from "@/views/workflow/nodeText"
import type { WorkflowNodeFrameProps } from "@/views/workflow/workflowView"

/**
 * The package's own frame for the detail of a node: over the right of the graph,
 * or over its bottom when it is narrow. It scrolls inside, and the graph stays
 * usable beside it.
 */
export function WorkflowNodePanel({
  title,
  description,
  icon,
  children,
  close,
  previous,
  next,
  frameRef,
}: WorkflowNodeFrameProps) {
  const id = useId()

  return (
    <section
      ref={frameRef}
      role="dialog"
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-description`}
      tabIndex={-1}
      data-slot="workflow-node-panel"
      className={cn(
        SOLID_POPOVER,
        "absolute inset-x-2 bottom-2 z-10 flex max-h-3/5 flex-col rounded-xl border shadow-lg transition-[opacity,translate] duration-200 ease-out outline-none focus-visible:border-ring motion-reduce:transition-none @xl/workflow:inset-y-2 @xl/workflow:left-auto @xl/workflow:max-h-none @xl/workflow:w-80 @4xl/workflow:w-96 starting:translate-y-4 starting:opacity-0 @xl/workflow:starting:translate-x-4 @xl/workflow:starting:translate-y-0"
      )}
    >
      <header className="flex items-start gap-3 border-b p-3">
        {icon}
        <div className="min-w-0 flex-1">
          <h2
            id={`${id}-title`}
            className="line-clamp-2 text-sm leading-5 font-semibold break-words"
          >
            {title}
          </h2>
          <p id={`${id}-description`} className="text-xs text-muted-foreground">
            {description}
          </p>
        </div>
        <div className="flex shrink-0">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={translate("Previous node")}
            title={previous?.title}
            disabled={!previous}
            focusableWhenDisabled
            className="aria-disabled:pointer-events-none aria-disabled:opacity-40"
            onClick={previous?.open}
          >
            <ChevronUp />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={translate("Next node")}
            title={next?.title}
            disabled={!next}
            focusableWhenDisabled
            className="aria-disabled:pointer-events-none aria-disabled:opacity-40"
            onClick={next?.open}
          >
            <ChevronDown />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={translate("Close")}
            onClick={close}
          >
            <X />
          </Button>
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">
        {children}
      </div>
    </section>
  )
}
