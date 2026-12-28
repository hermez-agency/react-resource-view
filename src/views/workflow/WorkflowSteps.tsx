import { ReactNode, useEffect, useRef, useState } from "react"
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  CopyPlus,
  Ellipsis,
  Plus,
  Trash2,
  TriangleAlert,
} from "lucide-react"
import { translate } from "react-mini-i18n"
import { Button } from "@/ui/button"
import { cn } from "@/ui/cn"
import {
  edgeFrom,
  Graph,
  GraphNode,
  GraphProblems,
  outputsOf,
  WorkflowNodeStatus,
  WorkflowNodeType,
} from "@/views/workflow/workflowGraph"
import { moveStep } from "@/views/workflow/workflowEditing"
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
import {
  nodeTypeEntries,
  WorkflowMenu,
  WorkflowMenuState,
} from "@/views/workflow/WorkflowMenu"

export interface StepActions {
  /** Adds a step after an output, in the way of what it led to. */
  add: (type: WorkflowNodeType, source: string, output: string) => void
  duplicate: (id: string) => void
  move: (id: string, by: -1 | 1) => void
  remove: (id: string) => void
}

interface Props {
  graph: Graph
  ordered: GraphNode[]
  problems: GraphProblems
  statuses: Record<string, WorkflowNodeStatus>
  looks: Record<string, NodeLook>
  selected?: string
  onSelect: (id?: string) => void
  /** Without them, the steps are only read. */
  actions?: StepActions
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
  actions,
  fields,
}: Props) {
  const list = useRef<HTMLOListElement>(null)
  const [menu, setMenu] = useState<WorkflowMenuState>()

  // A step just added, or moved, may be out of sight.
  const place = ordered.findIndex((node) => node.id === selected)
  useEffect(() => {
    list.current?.children[place]?.scrollIntoView?.({ block: "nearest" })
  }, [place])

  const openActions = (anchor: Element, node: GraphNode, number: number) => {
    if (!actions) return
    setMenu({
      anchor,
      label: translate("Actions on step {{number}}", { number }),
      groups: [
        {
          entries: [
            {
              label: translate("Move up"),
              icon: ArrowUp,
              disabled: !moveStep(graph, node.id, -1),
              run: () => actions.move(node.id, -1),
            },
            {
              label: translate("Move down"),
              icon: ArrowDown,
              disabled: !moveStep(graph, node.id, 1),
              run: () => actions.move(node.id, 1),
            },
            {
              label: translate("Duplicate"),
              icon: CopyPlus,
              run: () => actions.duplicate(node.id),
            },
          ],
        },
        {
          entries: [
            {
              label: translate("Delete"),
              icon: Trash2,
              destructive: true,
              run: () => actions.remove(node.id),
            },
          ],
        },
      ],
    })
  }

  return (
    <>
      <ol ref={list} aria-label={translate("Steps")} className="flex flex-col gap-2">
        {ordered.map((node, index) => {
          const open = node.id === selected
          const status = statuses[node.id]
          const warnings = nodeProblems(node, problems)
          const number = index + 1

          return (
            <li
              key={node.id}
              data-step={node.id}
              className={cn(
                "rounded-xl bg-card text-card-foreground",
                NODE_BORDER,
                status && STATUS_BORDERS[status],
                open &&
                  "border-solid border-ring [&>:not([data-outputs])]:opacity-100"
              )}
            >
              <div className="flex items-start">
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => onSelect(open ? undefined : node.id)}
                  className="flex min-w-0 flex-1 items-start gap-3 rounded-xl p-3 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/30"
                >
                  <NodeBadge type={node.type} look={looks[node.id]} />
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="line-clamp-2 text-sm font-semibold break-words">
                      {nodeSummary(node)}
                    </span>
                    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      <span>
                        {number}. {NODE_TYPES[node.type].label()}
                      </span>
                      {status && <StatusLabel status={status} />}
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
                {actions && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="mt-1.5 mr-1.5"
                    aria-haspopup="menu"
                    aria-label={translate("Actions on step {{number}}", { number })}
                    onClick={(event) =>
                      openActions(event.currentTarget, node, number)
                    }
                  >
                    <Ellipsis />
                  </Button>
                )}
              </div>
              <div className="flex flex-wrap gap-x-1 gap-y-1 px-3 pb-2.5 pl-15 text-xs text-muted-foreground">
                {outputsOf(node).map((output) => {
                  const target = edgeFrom(graph, node.id, output)?.target
                  const name = outputLabel(node, output)
                  const text = `${name} → ${
                    ordered.findIndex((other) => other.id === target) + 1 || "—"
                  }`
                  if (!actions) {
                    return (
                      <span key={output} className="mr-2">
                        {text}
                      </span>
                    )
                  }

                  return (
                    <Button
                      key={output}
                      variant="outline"
                      size="sm"
                      aria-haspopup="menu"
                      aria-label={translate(
                        "Add a node after “{{output}}” of step {{number}}",
                        { output: name, number }
                      )}
                      className="max-w-full text-xs text-muted-foreground"
                      onClick={(event) =>
                        setMenu({
                          anchor: event.currentTarget,
                          label: translate("Add a node"),
                          groups: [
                            {
                              entries: nodeTypeEntries((type) =>
                                actions.add(type, node.id, output)
                              ),
                            },
                          ],
                        })
                      }
                    >
                      <span className="truncate">{text}</span>
                      <Plus />
                    </Button>
                  )
                })}
              </div>
              <NodeFooter look={looks[node.id]} className="border-t px-3 py-2" />
              {open && <div className="border-t p-3">{fields}</div>}
            </li>
          )
        })}
      </ol>
      <WorkflowMenu menu={menu} onClose={() => setMenu(undefined)} />
    </>
  )
}
