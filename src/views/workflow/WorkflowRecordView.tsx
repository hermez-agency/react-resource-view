import { KeyboardEvent, useEffect, useRef, useState } from "react"
import { ActionList, FormElement, FormInterface } from "react-data-form"
import { translate, Trans } from "react-mini-i18n"
import { ListOrdered, Redo2, TriangleAlert, Undo2, Workflow } from "lucide-react"
import { Button } from "@/ui/button"
import { cn } from "@/ui/cn"
import { LoadError } from "@/components/LoadError"
import useFormByResource from "@/hook/useFormByResource"
import useCurrentViewResourceContext from "@/provider/useCurrentViewResourceContext"
import getFormByCurrentResourceContext from "@/views/update/getFormByCurrentResourceContext"
import { useIsMobile } from "@/internal/browser/useIsMobile"
import { useGraphHistory } from "@/views/workflow/useGraphHistory"
import {
  addNode,
  connect,
  diagnose,
  Graph,
  GraphProblems,
  orderNodes,
  readGraph,
  readStatuses,
  removeNode,
  updateNode,
  WorkflowNodeType,
  writeGraph,
} from "@/views/workflow/workflowGraph"
import { NODE_TYPES, nodeProblems, nodeSummary } from "@/views/workflow/nodeText"
import { WorkflowCanvas } from "@/views/workflow/WorkflowCanvas"
import { WorkflowSteps } from "@/views/workflow/WorkflowSteps"
import {
  WorkflowNodeActions,
  WorkflowNodeFields,
} from "@/views/workflow/WorkflowNodeFields"
import type { WorkflowViewOptions } from "@/views/workflow/workflowView"

const NO_PROBLEMS: GraphProblems = {
  isolated: [],
  unconnected: [],
  loop: [],
  starts: [],
}

/** The toolbar saves: the form draws no button of its own. */
const NoSubmit = () => null

export function WorkflowRecordView({ options }: { options: WorkflowViewOptions }) {
  const currentResource = useCurrentViewResourceContext()

  // As the edit view does: drawn once the record the provider loads is there.
  const waitsForRecord =
    (!!currentResource.id || !!currentResource.resource.singleton) &&
    !currentResource.defaultData &&
    !currentResource.data &&
    currentResource.isLoading
  if (waitsForRecord) return null

  return <WorkflowEditor options={options} />
}

function WorkflowEditor({ options }: { options: WorkflowViewOptions }) {
  const currentResource = useCurrentViewResourceContext()
  const readOnly = currentResource.resourceAction === ActionList.read
  const item = currentResource.defaultData ?? currentResource.data ?? undefined
  const history = useGraphHistory(() => readGraph(item, options))
  const { graph, change } = history
  // The statuses are the application's: read off the item, never edited.
  const statuses = readStatuses(item, options)

  const baseForm = getFormByCurrentResourceContext(currentResource) as FormInterface
  const { [options.nodesField ?? "nodes"]: _nodes, ...others } = (baseForm.inputs ??
    {}) as Record<string, any>
  const { [options.edgesField ?? "edges"]: _edges, ...inputs } = others
  const submitted = useRef<Graph>(graph)

  const formContext = useFormByResource({
    currentResource,
    data: item,
    form: {
      ...baseForm,
      inputs,
      components: { ...baseForm.components, formSubmitAction: NoSubmit },
    } as FormInterface,
    onSubmit: (data: object) => {
      submitted.current = graph

      return { ...data, ...writeGraph(graph, options, statuses) }
    },
    onUpdated: () => history.markSaved(submitted.current),
  })

  // The record read again — a realtime push, a reload — replaces the graph,
  // unless the reader has changes of their own in it.
  const readRef = useRef(item)
  const { reload } = history
  useEffect(() => {
    if (item === readRef.current) return
    readRef.current = item
    reload(readGraph(item, options))
  }, [item, options, reload])

  const [selectedId, setSelected] = useState<string>()
  const selected = graph.nodes.find((node) => node.id === selectedId)
  const isMobile = useIsMobile()
  const [chosenMode, setMode] = useState<"graph" | "steps">()
  const mode = chosenMode ?? (isMobile ? "steps" : "graph")
  const root = useRef<HTMLDivElement>(null)

  const ordered = orderNodes(graph)
  // Said to whoever is editing: a view that only shows has nothing to fix.
  const problems = readOnly ? NO_PROBLEMS : diagnose(graph)

  const add = (type: WorkflowNodeType, from?: string, output?: string) => {
    let id = ""
    const next = (current: Graph) => {
      if (output === undefined) {
        const added = addNode(current, type, { from })
        id = added.node.id

        return added.graph
      }
      // Linked to the output asked for, whether it led somewhere or not.
      const freed = connect(current, from!, output, undefined)
      const added = addNode(freed, type, { from })
      id = added.node.id

      return connect(added.graph, from!, output, id)
    }
    // Built here rather than in the state updater, to know which node to select.
    const result = next(graph)
    change(() => result)
    // Stays on the node whose output was filled.
    if (output === undefined) setSelected(id)
  }

  const actions: WorkflowNodeActions = {
    update: (id, patch, key) =>
      change((current) => updateNode(current, id, patch), key),
    connect: (source, output, target) =>
      change((current) => connect(current, source, output, target)),
    addAfter: (source, output, type) => add(type, source, output),
    remove: (id) => {
      change((current) => removeNode(current, id))
      setSelected(undefined)
      // The node that had the focus is gone: Ctrl+Z must still reach the view.
      root.current?.focus()
    },
  }

  const handleKeyDown = (event: KeyboardEvent) => {
    if (readOnly || !(event.ctrlKey || event.metaKey)) return
    // A field being typed in keeps its own shortcuts.
    if ((event.target as HTMLElement).closest("input, textarea")) return
    const key = event.key.toLowerCase()
    if (key === "z" && !event.shiftKey) {
      event.preventDefault()
      history.undo()
    } else if (key === "y" || (key === "z" && event.shiftKey)) {
      event.preventDefault()
      history.redo()
    }
  }

  // A record that could not be loaded is not drawn as an empty workflow, which
  // could be saved over it.
  if (currentResource.error && !currentResource.data) return <LoadError />

  const fields = selected && (
    <WorkflowNodeFields
      key={selected.id}
      node={selected}
      ordered={ordered}
      graph={graph}
      readOnly={readOnly}
      actions={actions}
    />
  )

  return (
    <div
      ref={root}
      tabIndex={-1}
      role="group"
      aria-label={translate("Workflow")}
      onKeyDown={handleKeyDown}
      className={cn(
        "flex flex-col gap-3 pb-5 outline-none",
        currentResource.view?.className
      )}
    >
      <FormElement {...formContext} key={formContext.form?.id ?? "form-element"} />

      <div className="flex flex-wrap items-center gap-2">
        {!readOnly && (
          <>
            {(Object.keys(NODE_TYPES) as WorkflowNodeType[]).map((type) => {
              const { icon: Icon, label } = NODE_TYPES[type]

              return (
                <Button
                  key={type}
                  variant="outline"
                  aria-label={translate("Add a node: {{type}}", { type: label() })}
                  onClick={() => add(type, selected?.id)}
                >
                  <Icon />
                  {label()}
                </Button>
              )
            })}
            <Button
              variant="ghost"
              size="icon"
              aria-label={translate("Undo")}
              disabled={!history.canUndo}
              onClick={history.undo}
            >
              <Undo2 />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label={translate("Redo")}
              disabled={!history.canRedo}
              onClick={history.redo}
            >
              <Redo2 />
            </Button>
          </>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <div role="group" aria-label={translate("Display")} className="flex gap-1">
            <Button
              variant={mode === "graph" ? "secondary" : "ghost"}
              aria-pressed={mode === "graph"}
              onClick={() => setMode("graph")}
            >
              <Workflow />
              <Trans>Graph</Trans>
            </Button>
            <Button
              variant={mode === "steps" ? "secondary" : "ghost"}
              aria-pressed={mode === "steps"}
              onClick={() => setMode("steps")}
            >
              <ListOrdered />
              <Trans>Steps</Trans>
            </Button>
          </div>
          {!readOnly && (
            <Button
              disabled={formContext.form.loading || !formContext.ready}
              onClick={() => formContext.onSubmit()}
            >
              {translate(formContext.form.label?.submit ?? "Save")}
            </Button>
          )}
        </div>
      </div>

      <Problems graph={graph} problems={problems} onSelect={setSelected} />

      {graph.nodes.length === 0 && (
        <p className="text-sm text-muted-foreground">
          {readOnly
            ? translate("This workflow has no node.")
            : translate("Add a first node to start the workflow.")}
        </p>
      )}

      {mode === "steps" ? (
        <WorkflowSteps
          graph={graph}
          ordered={ordered}
          problems={problems}
          statuses={statuses}
          selected={selected?.id}
          readOnly={readOnly}
          onSelect={setSelected}
          actions={actions}
        />
      ) : (
        <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <WorkflowCanvas
            graph={graph}
            ordered={ordered}
            problems={problems}
            statuses={statuses}
            selected={selected?.id}
            readOnly={readOnly}
            className={options.canvasClassName}
            onSelect={setSelected}
            onMove={(id, position, key) =>
              change((current) => updateNode(current, id, { position }), key)
            }
            onConnect={actions.connect}
            onRemove={actions.remove}
          />
          <aside
            aria-label={translate("Node")}
            className="rounded-lg border bg-card p-4 text-card-foreground"
          >
            {fields || (
              <p className="text-sm text-muted-foreground">
                <Trans>Select a node to see it.</Trans>
              </p>
            )}
          </aside>
        </div>
      )}
    </div>
  )
}

/** What is worth fixing, without ever standing in the way of saving. */
function Problems({
  graph,
  problems,
  onSelect,
}: {
  graph: Graph
  problems: GraphProblems
  onSelect: (id: string) => void
}) {
  const ordered = orderNodes(graph)
  const entries = ordered.flatMap((node, index) =>
    nodeProblems(node, problems).map((problem) => ({
      node,
      problem,
      name: `${index + 1}. ${nodeSummary(node)}`,
    }))
  )
  if (entries.length === 0) return null

  return (
    <details className="rounded-lg border border-warning/50 bg-warning/10 px-3 py-2 text-sm">
      <summary className="flex cursor-pointer items-center gap-2">
        <TriangleAlert className="size-4 text-warning" />
        {translate("Points to check: {{count}}", { count: entries.length })}
      </summary>
      <ul className="mt-2 flex flex-col items-start gap-1">
        {entries.map(({ node, problem, name }) => (
          <li key={node.id + problem}>
            <button
              type="button"
              className="text-left underline-offset-4 hover:underline"
              onClick={() => onSelect(node.id)}
            >
              {name} — {problem}
            </button>
          </li>
        ))}
      </ul>
    </details>
  )
}
