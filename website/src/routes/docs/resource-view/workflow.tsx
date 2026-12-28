import { createFileRoute } from "@tanstack/react-router"
import { Callout } from "@/components/Callout"
import { CodeBlock } from "@/components/CodeBlock"
import { DocArticle } from "@/components/DocArticle"
import { PropsTable } from "@/components/PropsTable"
import { A, C, H2, Li, P, Ul } from "@/components/prose"

export const Route = createFileRoute("/docs/resource-view/workflow")({
  head: () => ({
    meta: [
      { title: "Workflow view — react-resource-view" },
      {
        name: "description",
        content:
          "Show and edit one record as a graph of prompt, if and switch nodes, saved through the resource's repository.",
      },
    ],
  }),
  component: WorkflowDoc,
})

const DECLARATION = `import { createViewResource, workflowView } from "react-resource-view"

const flow = workflowView<Flow>()

export const flows = createViewResource<Flow>("flows", {
  path: "/api/flows",
  form: { inputs: { name: { label: "Name" } } },
  views: {
    read: { fullWidth: true, components: { view: flow } },
    create: { fullWidth: true, components: { view: flow } },
    update: { fullWidth: true, components: { view: flow } },
  },
})`

const MAPPING = `workflowView<Flow>({
  nodesField: "steps",                          // defaults to "nodes"
  edgesField: "links",                          // defaults to "edges"
  nodeFields: { type: "kind", text: "body" },
  edgeFields: { source: "from", target: "to" },
  canvasClassName: "h-[80vh]",
})`

const DATA = `{
  "nodes": [
    { "id": "a", "type": "prompt", "title": "Draft", "text": "…", "position": { "x": 0, "y": 0 } },
    { "id": "b", "type": "if", "text": "Is it good enough?", "status": "running" },
    { "id": "c", "type": "switch", "text": "Which language?", "outputs": [{ "id": "fr", "label": "French" }] }
  ],
  "edges": [
    { "id": "1", "source": "a", "target": "b", "output": "next" },
    { "id": "2", "source": "b", "target": "c", "output": "yes" }
  ]
}`

const LOOK = `workflowView<Flow>({
  nodeIcon: (node) => (node.tool ? <ToolIcon name={String(node.tool)} /> : null),
  nodeAccent: (node) => (node.tool ? "var(--chart-3)" : undefined),
  nodeFooter: (node) => (node.took ? <span>{String(node.took)}</span> : null),
  extraNodeFields: ({ node, readOnly, onChange }) => (
    <ToolSelect
      value={node.tool}
      disabled={readOnly}
      onChange={(tool) => onChange({ tool })}
    />
  ),
})`

const FRAME = `import type { WorkflowNodeFrameProps } from "react-resource-view"

function NodeDrawer({
  title, description, icon, children, close, previous, next, frameRef,
}: WorkflowNodeFrameProps) {
  return (
    <aside ref={frameRef} aria-label={title} className="fixed inset-y-0 right-0 w-96">
      <header>{icon} {title} <button onClick={close}>Close</button></header>
      {children}
      <button disabled={!previous} onClick={previous?.open}>Previous</button>
      <button disabled={!next} onClick={next?.open}>Next</button>
    </aside>
  )
}

workflowView<Flow>({ nodeFrame: NodeDrawer })`

function WorkflowDoc() {
  return (
    <DocArticle
      toc={[
        { id: "declaring", title: "Declaring it" },
        { id: "data", title: "The data" },
        { id: "reader", title: "What the reader can do" },
        { id: "execution", title: "Showing an execution" },
        { id: "look", title: "Icons, footers and fields of your own" },
        { id: "frame", title: "A frame of your own for the detail" },
      ]}
    >
      <P>
        <C>workflowView()</C> shows one record as a graph of nodes, and edits it.
        There are three kinds of nodes: a <C>prompt</C> (a title and a text), an{" "}
        <C>if</C> (a condition written as text, with a yes and a no output) and a{" "}
        <C>switch</C> (a question, named outputs and a default one). It runs
        nothing and knows no AI model. Available from version 2.8.0.
      </P>
      <P>
        Try it in{" "}
        <A href="/playground?view=admin/admin_workflows/list">the playground</A>.
      </P>

      <H2 id="declaring">Declaring it</H2>
      <P>
        A layout lays out a list; a workflow is a single record. So it is not a{" "}
        <C>layout.*</C>: it takes the place of the record's views, through{" "}
        <C>components.view</C>. In <C>read</C> it only shows; in <C>create</C> and{" "}
        <C>update</C> it edits, and saves the graph with the other fields of the
        form, through the resource's repository.
      </P>
      <CodeBlock>{DECLARATION}</CodeBlock>

      <H2 id="data">The data</H2>
      <CodeBlock lang="json">{DATA}</CodeBlock>
      <P>Every name can be the one your API already uses:</P>
      <CodeBlock>{MAPPING}</CodeBlock>
      <PropsTable
        rows={[
          {
            name: "nodesField, edgesField",
            type: "string",
            default: '"nodes", "edges"',
            description: "The fields of the record holding the graph.",
          },
          {
            name: "nodeFields, edgeFields",
            type: "object",
            description: "The names of each node's and link's properties.",
          },
          {
            name: "canvasClassName",
            type: "string",
            description:
              "Extra classes for the graph's frame: its height, for one. By default the graph fills what is left of the screen.",
          },
          {
            name: "nodeIcon, nodeAccent",
            type: "(node) => ReactNode, (node) => string",
            description:
              "The icon of a node and its colour, from its fields. Those of its type where they return nothing.",
          },
          {
            name: "nodeFooter",
            type: "(node) => ReactNode",
            description: "Drawn at the bottom of a node: badges, a time taken, a link.",
          },
          {
            name: "extraNodeFields",
            type: "FC<WorkflowExtraNodeFieldsProps>",
            description: "Fields of your own, under the text of the selected node.",
          },
          {
            name: "nodeFrame",
            type: "FC<WorkflowNodeFrameProps>",
            description:
              "The frame the detail of a node opens in, instead of the panel at the right of the graph.",
          },
        ]}
      />
      <Callout>
        What a node or a link holds that the view does not know is kept as it was.
      </Callout>

      <H2 id="reader">What the reader can do</H2>
      <Ul>
        <Li>
          Add a node with the “+” of a free output or of a link, or by letting a
          link go in the empty: it is already linked.
        </Li>
        <Li>
          Tidy the graph up in one go, from top to bottom, its branches side by
          side; align nodes on the grid while moving them, or not.
        </Li>
        <Li>
          Select several nodes (Shift + click, or a rectangle drawn with Shift) to
          move, duplicate, copy or delete them together, and paste them in another
          workflow, with the links between them and the fields of your own.
        </Li>
        <Li>
          Select a link to delete it or lead it elsewhere; right-click a node or a
          link for its menu. Every action is undone and redone in one step.
        </Li>
        <Li>
          Click a node to open its detail over the right of the graph, which moves to
          keep the node visible; go to the one before or after; close with Escape.
        </Li>
        <Li>
          Zoom (buttons, pinch, Ctrl + wheel), pan and centre the graph; search a
          node by its text; see a graph of 12 nodes or more whole in a mini-map.
        </Li>
        <Li>
          Do all of it from the keyboard: <C>?</C> lists the keys, which work while
          the graph has the focus and never while a text is typed.
        </Li>
        <Li>
          Read and edit the workflow as an ordered list of steps, shown first on a
          phone, where a step can be added, duplicated and moved.
        </Li>
      </Ul>
      <P>
        Isolated nodes, branches of an if or a switch leading nowhere, loops and
        several starts are signalled, and never prevent saving. Changes not saved
        yet are said, and leaving the page or closing its dialog asks first.
      </P>
      <P>
        In <C>read</C>, only moving the view, the zoom, the mini-map and the search
        are left. The “+”, tidying up, selecting several nodes, copying, the search
        and the mini-map are available from version 2.9.0.
      </P>

      <H2 id="execution">Showing an execution</H2>
      <P>
        Give a node a <C>status</C>: <C>pending</C>, <C>running</C>, <C>done</C>,{" "}
        <C>failed</C> or <C>skipped</C>. The view displays it and never changes
        it. With <C>realtime</C>, the record read again updates it.
      </P>
      <P>
        The statuses also tell the path followed: its links stand out, and the
        branches left aside fade.
      </P>

      <H2 id="look">Icons, footers and fields of your own</H2>
      <P>
        A node keeps every field the view does not know. Four options, from version
        2.9.0, draw them: each receives the node with all its fields, the changes
        not saved yet included.
      </P>
      <CodeBlock>{LOOK}</CodeBlock>
      <P>
        The shape of the badge always tells a prompt, an if and a switch apart. A
        link or a button of the footer keeps its own click; the rest of the card
        opens the node.
      </P>

      <H2 id="frame">A frame of your own for the detail</H2>
      <P>
        <C>nodeFrame</C> replaces the panel with a drawer or a column of your
        application. The view keeps the selection, Escape and the focus. Set{" "}
        <C>frameRef</C> on the element that covers the graph: the node is then kept
        visible beside it. The list of steps keeps opening a node in place.
      </P>
      <CodeBlock>{FRAME}</CodeBlock>
    </DocArticle>
  )
}
