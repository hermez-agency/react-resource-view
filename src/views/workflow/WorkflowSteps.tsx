import type { ReactNode } from "react"
import { ChevronDown, ChevronRight, TriangleAlert } from "lucide-react"
import { translate } from "react-mini-i18n"
import { cn } from "@/ui/cn"
import {
  edgeFrom,
  Graph,
  GraphNode,
  GraphProblems,
  outputsOf,
  WorkflowNodeStatus,
} from "@/views/workflow/workflowGraph"
import {
  NODE_TYPES,
  NodeBadge,
  NodeFooter,
  NodeLook,
  nodeProblems,
  nodeSummary,
  outputLabel,
  NODE_BORDER,
  STATUS_BORDERS,
  StatusLabel,
} from "@/views/workflow/nodeText"

interface Props {
  graph: Graph
  ordered: GraphNode[]
  problems: GraphProblems
  statuses: Record<string, WorkflowNodeStatus>
  looks: Record<string, NodeLook>
  selected?: string
  onSelect: (id?: string) => void
  /** The fields of the selected step, drawn under it. */
  fields: ReactNode
}

/**
 * The workflow as an ordered list of its steps: what a phone shows, and a way
 * to read and edit it without the graph.
 */
export function WorkflowSteps({
  graph,
  ordered,
  problems,
  statuses,
  looks,
  selected,
  onSelect,
  fields,
}: Props) {
  return (
    <ol aria-label={translate("Steps")} className="flex flex-col gap-2">
      {ordered.map((node, index) => {
        const open = node.id === selected
        const status = statuses[node.id]
        const warnings = nodeProblems(node, problems)

        return (
          <li
            key={node.id}
            className={cn(
              "rounded-xl bg-card text-card-foreground",
              NODE_BORDER,
              status && STATUS_BORDERS[status],
              open && "border-solid border-ring [&>:not([data-outputs])]:opacity-100"
            )}
          >
            <button
              type="button"
              aria-expanded={open}
              onClick={() => onSelect(open ? undefined : node.id)}
              className="flex w-full items-start gap-3 rounded-xl p-3 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/30"
            >
              <NodeBadge type={node.type} look={looks[node.id]} />
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="line-clamp-2 text-sm font-semibold break-words">
                  {nodeSummary(node)}
                </span>
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  <span>
                    {index + 1}. {NODE_TYPES[node.type].label()}
                  </span>
                  {status && <StatusLabel status={status} />}
                </span>
                <span className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                  {outputsOf(node).map((output) => {
                    const target = edgeFrom(graph, node.id, output)?.target
                    const position =
                      ordered.findIndex((other) => other.id === target) + 1

                    return (
                      <span key={output}>
                        {outputLabel(node, output)} → {position || "—"}
                      </span>
                    )
                  })}
                </span>
                {warnings.map((warning) => (
                  <span
                    key={warning}
                    className="flex items-center gap-1 text-xs text-warning"
                  >
                    <TriangleAlert className="size-3.5 shrink-0" />
                    {warning}
                  </span>
                ))}
              </span>
              {open ? (
                <ChevronDown className="size-4 shrink-0" />
              ) : (
                <ChevronRight className="size-4 shrink-0" />
              )}
            </button>
            <NodeFooter look={looks[node.id]} className="border-t px-3 py-2" />
            {open && <div className="border-t p-3">{fields}</div>}
          </li>
        )
      })}
    </ol>
  )
}
