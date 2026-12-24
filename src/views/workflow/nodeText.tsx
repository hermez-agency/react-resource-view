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
  { icon: LucideIcon; label: () => string }
> = {
  prompt: { icon: MessageSquareText, label: () => translate("Prompt") },
  if: { icon: GitBranch, label: () => translate("If") },
  switch: { icon: Split, label: () => translate("Switch") },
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
    className: "text-info [&_svg]:animate-spin",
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

/** The border of a node, by its status. */
export const STATUS_BORDERS: Record<WorkflowNodeStatus, string> = {
  pending: "border-border",
  running: "border-info",
  done: "border-success",
  failed: "border-destructive",
  skipped: "border-dashed border-border opacity-70",
}

export function StatusLabel({ status }: { status: WorkflowNodeStatus }) {
  const { icon: Icon, label, className } = STATUSES[status]

  return (
    <span
      data-status={status}
      className={cn("flex items-center gap-1 text-xs", className)}
    >
      <Icon className="size-3.5" />
      {label()}
    </span>
  )
}

/** The line that names a node: its title, or the start of its text. */
export function nodeSummary(node: GraphNode): string {
  const own = node.type === "prompt" ? node.title || node.text : node.text

  return own.trim() || translate("Untitled")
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
