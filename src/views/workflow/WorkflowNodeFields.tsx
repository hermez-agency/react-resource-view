import { FC, useId } from "react"
import { CopyPlus, Plus, Trash2, X } from "lucide-react"
import { translate, Trans } from "react-mini-i18n"
import { Button } from "@/ui/button"
import { Input } from "@/ui/input"
import { Label } from "@/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/select"
import { Textarea } from "@/ui/textarea"
import createUniqId from "@/internal/id/createUniqId"
import {
  edgeFrom,
  Graph,
  GraphNode,
  outputsOf,
  WorkflowNodeData,
  WorkflowNodeType,
} from "@/views/workflow/workflowGraph"
import { NODE_TYPES, nodeSummary, outputLabel } from "@/views/workflow/nodeText"
import type { WorkflowExtraNodeFieldsProps } from "@/views/workflow/workflowView"

const NONE = "none"
const NEW = "new:"

export interface WorkflowNodeActions {
  update: (id: string, patch: Partial<GraphNode>, key?: string) => void
  connect: (source: string, output: string, target?: string) => void
  /** A new node, linked to that output. */
  addAfter: (source: string, output: string, type: WorkflowNodeType) => void
  duplicate: (id: string) => void
  remove: (id: string) => void
}

interface Props {
  node: GraphNode
  /** The nodes in the order of the steps: what numbers them. */
  ordered: GraphNode[]
  graph: Graph
  readOnly: boolean
  actions: WorkflowNodeActions
  /** The application's fields, and the node it reads them from. */
  extraFields?: FC<WorkflowExtraNodeFieldsProps>
  data: WorkflowNodeData
}

/** The fields of one node — in its detail, and under its step in the list. */
export function WorkflowNodeFields({
  node,
  ordered,
  graph,
  readOnly,
  actions,
  extraFields: ExtraFields,
  data,
}: Props) {
  const id = useId()
  const textLabel =
    node.type === "prompt"
      ? translate("Text")
      : node.type === "if"
        ? translate("Condition")
        : translate("Question")
  const outputs = node.outputs ?? []

  const stepName = (target: GraphNode) =>
    `${ordered.indexOf(target) + 1}. ${nodeSummary(target)}`
  const choices = [
    { value: NONE, label: translate("Nothing") },
    ...ordered
      .filter((other) => other.id !== node.id)
      .map((other) => ({ value: other.id, label: stepName(other) })),
    ...(Object.keys(NODE_TYPES) as WorkflowNodeType[]).map((type) => ({
      value: NEW + type,
      label: translate("New node: {{type}}", { type: NODE_TYPES[type].label() }),
    })),
  ]

  return (
    <div className="flex flex-col gap-4">
      {node.type === "prompt" && (
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${id}-title`}>
            <Trans>Title</Trans>
          </Label>
          <Input
            id={`${id}-title`}
            value={node.title ?? ""}
            readOnly={readOnly}
            onChange={(event) =>
              actions.update(
                node.id,
                { title: event.target.value },
                `title:${node.id}`
              )
            }
          />
        </div>
      )}
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-text`}>{textLabel}</Label>
        <Textarea
          id={`${id}-text`}
          value={node.text}
          readOnly={readOnly}
          onChange={(event) =>
            actions.update(node.id, { text: event.target.value }, `text:${node.id}`)
          }
        />
      </div>

      {ExtraFields && (
        <ExtraFields
          node={data}
          readOnly={readOnly}
          onChange={(patch) =>
            actions.update(node.id, { raw: { ...node.raw, ...patch } })
          }
        />
      )}

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-sm font-medium">
          <Trans>Outputs</Trans>
        </legend>
        {outputsOf(node).map((output) => {
          const named =
            node.type === "switch" && outputs.find((entry) => entry.id === output)
          const name = outputLabel(node, output)
          const target = edgeFrom(graph, node.id, output)?.target
          const targetNode = ordered.find((other) => other.id === target)

          return (
            <div key={output} className="flex flex-col gap-1.5">
              {named && !readOnly ? (
                <div className="flex items-center gap-1">
                  <Input
                    aria-label={translate("Name of output {{number}}", {
                      number: outputs.indexOf(named) + 1,
                    })}
                    placeholder={name}
                    value={named.label}
                    onChange={(event) =>
                      actions.update(
                        node.id,
                        {
                          outputs: outputs.map((entry) =>
                            entry === named
                              ? { ...entry, label: event.target.value }
                              : entry
                          ),
                        },
                        `output:${node.id}:${output}`
                      )
                    }
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={translate("Remove output “{{output}}”", {
                      output: name,
                    })}
                    onClick={() =>
                      actions.update(node.id, {
                        outputs: outputs.filter((entry) => entry !== named),
                      })
                    }
                  >
                    <X />
                  </Button>
                </div>
              ) : (
                <span className="text-sm text-muted-foreground">{name}</span>
              )}
              {readOnly ? (
                <span className="text-sm">
                  → {targetNode ? stepName(targetNode) : translate("Nothing")}
                </span>
              ) : (
                <Select
                  items={choices}
                  value={target ?? NONE}
                  onValueChange={(value: string | null) => {
                    if (!value) return
                    if (value.startsWith(NEW)) {
                      actions.addAfter(
                        node.id,
                        output,
                        value.slice(NEW.length) as WorkflowNodeType
                      )
                    } else {
                      actions.connect(
                        node.id,
                        output,
                        value === NONE ? undefined : value
                      )
                    }
                  }}
                >
                  <SelectTrigger
                    className="w-full"
                    aria-label={translate("Where “{{output}}” leads", {
                      output: name,
                    })}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent alignItemWithTrigger={false}>
                    {choices.map((choice) => (
                      <SelectItem key={choice.value} value={choice.value}>
                        {choice.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
          )
        })}
        {node.type === "switch" && !readOnly && (
          <Button
            variant="outline"
            size="sm"
            className="self-start"
            onClick={() =>
              actions.update(node.id, {
                outputs: [...outputs, { id: createUniqId(), label: "" }],
              })
            }
          >
            <Plus />
            <Trans>Add an output</Trans>
          </Button>
        )}
      </fieldset>

      {!readOnly && (
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => actions.duplicate(node.id)}
          >
            <CopyPlus />
            <Trans>Duplicate</Trans>
          </Button>
          <Button
            variant="destructive"
            size="sm"
            onClick={() => actions.remove(node.id)}
          >
            <Trash2 />
            <Trans>Delete the node</Trans>
          </Button>
        </div>
      )}
    </div>
  )
}
