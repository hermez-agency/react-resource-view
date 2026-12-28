import {
  CircleCheck,
  CircleDashed,
  CircleSlash,
  CircleX,
  GitBranch,
  LoaderCircle,
  LucideIcon,
  MessageSquareText,
  Split,
} from "lucide-react"
import type { ReactNode } from "react"
import { translate } from "react-mini-i18n"
import { cn } from "@/ui/cn"
import {
  DEFAULT_OUTPUT,
  GraphNode,
  GraphProblems,
  WorkflowNodeStatus,
  WorkflowNodeType,
} from "@/views/workflow/workflowGraph"

export const NODE_TYPES: Record<
  WorkflowNodeType,
  {
    icon: LucideIcon
    label: () => string
    /** Its colour and the shape of its badge: a square, a diamond, a disc. */
    accent: string
    badge: string
  }
> = {
  prompt: {
    icon: MessageSquareText,
    label: () => translate("Prompt"),
    accent: "text-primary",
    badge: "inset-0 rounded-lg",
  },
  if: {
    icon: GitBranch,
    label: () => translate("If"),
    accent: "text-glory",
    badge: "inset-1 rotate-45 rounded-md",
  },
  switch: {
    icon: Split,
    label: () => translate("Switch"),
    accent: "text-chart-3",
    badge: "inset-0 rounded-full",
  },
}

/**
 * The card's and the window's colours, on the page's: a theme may give them some
 * transparency, and the grid, the links and the nodes pass behind these.
 */
export const SOLID_CARD = "bg-background bg-linear-to-b from-card to-card"
export const SOLID_POPOVER =
  "bg-background bg-linear-to-b from-popover to-popover text-popover-foreground"

/** What the application says of the look of a node. */
export interface NodeLook {
  icon?: ReactNode
  /** Any CSS colour. */
  accent?: string
  footer?: ReactNode
}

/** The icon of a node, in a badge whose shape says its type. */
export function NodeBadge({
  type,
  look,
}: {
  type: WorkflowNodeType
  look?: NodeLook
}) {
  const { icon: Icon, accent, badge } = NODE_TYPES[type]

  return (
    <span
      aria-hidden="true"
      data-slot="workflow-node-badge"
      className={cn("relative grid size-9 shrink-0 place-items-center", accent)}
      style={look?.accent ? { color: look.accent } : undefined}
    >
      <span
        className={cn("absolute border border-current/35 bg-current/12", badge)}
      />
      <span className="relative grid place-items-center [&_img]:size-5 [&_svg]:size-4.5">
        {look?.icon || <Icon />}
      </span>
    </span>
  )
}

/** What the application draws under a node: badges, a time taken, a link. */
export function NodeFooter({
  look,
  className,
}: {
  look?: NodeLook
  className?: string
}) {
  if (!look?.footer) return null

  return (
    <div
      data-slot="workflow-node-footer"
      className={cn(
        "flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground empty:hidden",
        className
      )}
    >
      {look.footer}
    </div>
  )
}

const STATUSES: Record<
  WorkflowNodeStatus,
  { icon: LucideIcon; label: () => string; className: string }
> = {
  pending: {
    icon: CircleDashed,
    label: () => translate("Pending"),
    className: "text-muted-foreground",
  },
  running: {
    icon: LoaderCircle,
    label: () => translate("Running"),
    className: "text-info [&_svg]:animate-spin motion-reduce:[&_svg]:animate-none",
  },
  done: {
    icon: CircleCheck,
    label: () => translate("Done"),
    className: "text-success",
  },
  failed: {
    icon: CircleX,
    label: () => translate("Failed"),
    className: "text-destructive",
  },
  skipped: {
    icon: CircleSlash,
    label: () => translate("Skipped"),
    className: "text-muted-foreground line-through",
  },
}

/** A node stands out of the canvas in dark too, where `border` barely shows. */
export const NODE_BORDER = "border border-muted-foreground/35"

/** What its status changes to it. */
export const STATUS_BORDERS: Record<WorkflowNodeStatus, string> = {
  pending: "",
  running: "border-info",
  done: "border-success/60",
  failed: "border-destructive",
  // Its content fades, not the card: nothing shows through it.
  skipped: "border-dashed [&>:not([data-outputs])]:opacity-60",
}

export function StatusLabel({ status }: { status: WorkflowNodeStatus }) {
  const { icon: Icon, label, className } = STATUSES[status]

  return (
    <span
      data-status={status}
      className={cn(
        "flex shrink-0 items-center gap-1 text-xs font-medium",
        className
      )}
    >
      <Icon aria-hidden="true" className="size-3.5" />
      {label()}
    </span>
  )
}

/** The line that names a node: its title, or the start of its text. */
export function nodeSummary(node: GraphNode): string {
  const own = node.type === "prompt" ? node.title || node.text : node.text

  return own.trim() || translate("Untitled")
}

/** What a prompt asks, under its title — nothing when it already names the node. */
export function nodeExcerpt(node: GraphNode): string {
  return node.type === "prompt" && node.title?.trim() ? node.text.trim() : ""
}

export function outputLabel(node: GraphNode, output: string): string {
  if (node.type === "prompt") return translate("Next step")
  if (node.type === "if") return translate(output === "yes" ? "Yes" : "No")
  if (output === DEFAULT_OUTPUT) return translate("Default")
  const index = (node.outputs ?? []).findIndex((entry) => entry.id === output)

  return (
    node.outputs?.[index]?.label.trim() ||
    translate("Output {{number}}", { number: index + 1 })
  )
}

/** What is wrong with one node, as sentences. */
export function nodeProblems(node: GraphNode, problems: GraphProblems): string[] {
  return [
    ...(problems.isolated.includes(node.id) ? [translate("Isolated node")] : []),
    ...problems.unconnected
      .filter((entry) => entry.node === node.id)
      .map((entry) =>
        translate("Output “{{output}}” leads nowhere", {
          output: outputLabel(node, entry.output),
        })
      ),
    ...(problems.loop.includes(node.id) ? [translate("Part of a loop")] : []),
    ...(problems.starts.includes(node.id)
      ? [translate("One of several starts")]
      : []),
  ]
}
