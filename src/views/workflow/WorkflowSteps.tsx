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
  nodeProblems,
  nodeSummary,
  outputLabel,
  STATUS_BORDERS,
  StatusLabel,
} from "@/views/workflow/nodeText"
import {
  WorkflowNodeActions,
  WorkflowNodeFields,
} from "@/views/workflow/WorkflowNodeFields"

interface Props {
  graph: Graph
  ordered: GraphNode[]
  problems: GraphProblems
  statuses: Record<string, WorkflowNodeStatus>
  selected?: string
  readOnly: boolean
  onSelect: (id?: string) => void
  actions: WorkflowNodeActions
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
  selected,
  readOnly,
  onSelect,
  actions,
}: Props) {
  return (
    <ol aria-label={translate("Steps")} className="flex flex-col gap-2">
      {ordered.map((node, index) => {
        const open = node.id === selected
        const { icon: Icon, label } = NODE_TYPES[node.type]
        const status = statuses[node.id]
        const warnings = nodeProblems(node, problems)

        return (
          <li
            key={node.id}
            className={cn(
              "rounded-lg border bg-card text-card-foreground",
              status && STATUS_BORDERS[status],
              open && "border-ring"
            )}
          >
            <button
              type="button"
              aria-expanded={open}
              onClick={() => onSelect(open ? undefined : node.id)}
              className="flex w-full items-start gap-3 rounded-lg p-3 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/30"
            >
              <span className="w-6 shrink-0 text-right text-sm text-muted-foreground tabular-nums">
                {index + 1}.
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
                    <Icon className="size-3.5" />
                    {label()}
                  </span>
                  {status && <StatusLabel status={status} />}
                </span>
                <span className="truncate text-sm font-medium">
                  {nodeSummary(node)}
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
            {open && (
              <div className="border-t p-3">
                <WorkflowNodeFields
                  node={node}
                  ordered={ordered}
                  graph={graph}
                  readOnly={readOnly}
                  actions={actions}
                />
              </div>
            )}
          </li>
        )
      })}
    </ol>
  )
}
