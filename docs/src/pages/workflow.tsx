import { ActionList } from "react-data-form"
import { createViewResource, ViewResourceContextProvider } from "react-resource-view"
import { Workflow } from "lucide-react"
import { CodeBlock, LiveExample, PageHeader, Section } from "../DocLayout"
import { flowsResource } from "./workflowDemo"
import { workflowFrench } from "./workflowFrench"

export { flowsResource }

const workflowResource = createViewResource("workflow", {
  name: "Workflow",
  icon: Workflow,
  components: {
    view: () => (
      <>
        <PageHeader
          title="Workflow"
          intro="One record shown as a graph of prompt, if and switch nodes. The view edits and shows the graph; it runs nothing and knows no AI model."
        />

        <LiveExample label="workflowView(), in read: an execution under way">
          <ViewResourceContextProvider
            resource={flowsResource}
            resourceAction={ActionList.read}
            id="1"
            scope="docs"
          />
        </LiveExample>

        <Section
          title="workflowView()"
          intro="A layout lays out a list; a workflow is a single record. So it is not a layout: it takes the place of that record's read, create or update view."
        >
          <CodeBlock>{declaration}</CodeBlock>
          <p>
            A click on a node opens its detail over the right of the graph, and the
            graph moves so that the node stays visible beside it. The panel goes to
            the node before and after; Escape closes it and gives the focus back to
            the node.
          </p>
          <p>
            Drag a node to move it, drag from one of its outputs to another node to
            link them — or click the output, then the node. With the keyboard, the
            arrows move the focused node, Enter opens it and Delete removes it; every
            link is also a field of the node, in its detail and in the list of steps,
            which is what a phone shows first.
          </p>
          <p>
            Isolated nodes, branches of an if or a switch leading nowhere, loops and
            several starts are signalled, and never prevent saving.
          </p>
        </Section>

        <Section
          title="The data"
          intro="Two fields of the record: the nodes and the links. The other fields of the form are drawn above the graph and saved with it."
        >
          <CodeBlock>{data}</CodeBlock>
          <p>
            Give a node a <code>status</code> —{" "}
            <code>pending | running | done | failed | skipped</code> — to show where
            an execution stands. The view displays it and never changes it. From the
            statuses it also tells the path followed: its links stand out, the
            branches left aside fade.
          </p>
        </Section>

        <Section
          title="What your application adds to a node"
          intro="A node keeps every field the view does not know. Four options draw them."
        >
          <CodeBlock>{look}</CodeBlock>
          <p>
            Each option receives the node with all its fields, the changes not saved
            yet included. Where <code>nodeIcon</code> and <code>nodeAccent</code>{" "}
            return nothing, the icon and the colour of the type stay; the shape of
            the badge always tells a prompt, an if and a switch apart. A link or a
            button of the footer keeps its own click; the rest of the card opens the
            node.
          </p>
        </Section>

        <Section
          title="A frame of your own for the detail"
          intro="nodeFrame replaces the panel: a drawer of the application, a column of its layout. It receives what to draw in it, and the view keeps the selection, Escape and the focus."
        >
          <CodeBlock>{frame}</CodeBlock>
          <p>
            Set <code>frameRef</code> on the element that covers the graph: it is
            what the view looks at to keep the node visible beside it. The example
            below opens a node in a drawer of this page, with a field of this page.
          </p>
        </Section>

        <LiveExample label="workflowView({ nodeFrame, extraNodeFields }), in update">
          <ViewResourceContextProvider
            resource={flowsResource}
            resourceAction={ActionList.update}
            id="2"
            scope="docs"
          />
        </LiveExample>

        <Section
          title="In French"
          intro="The package ships no translation. These are the words of this view, to merge into your dictionary."
        >
          <CodeBlock>{french}</CodeBlock>
        </Section>
      </>
    ),
  },
})

const declaration = `import { createViewResource, workflowView } from "react-resource-view"

const flow = workflowView<Flow>({
  nodesField: "steps",       // defaults to "nodes"
  edgesField: "links",       // defaults to "edges"
  nodeFields: { text: "body", type: "kind" },
  edgeFields: { source: "from", target: "to" },
})

export const flows = createViewResource<Flow>("flows", {
  path: "/api/flows",
  form: { inputs: { name: { label: "Name" } } },
  views: {
    read: { fullWidth: true, components: { view: flow } },
    update: { fullWidth: true, components: { view: flow } },
  },
})`

const look = `workflowView<Flow>({
  nodeIcon: (node) => (node.tool ? <ToolIcon name={String(node.tool)} /> : null),
  nodeAccent: (node) => (node.tool ? "var(--chart-3)" : undefined),
  nodeFooter: (node) => (node.took ? <span>{String(node.took)}</span> : null),
  extraNodeFields: ({ node, readOnly, onChange }) => (
    <ToolSelect
      value={node.tool}
      disabled={readOnly}
      onChange={(tool) => onChange({ tool })} // undone, redone and saved with the node
    />
  ),
})`

const frame = `import type { WorkflowNodeFrameProps } from "react-resource-view"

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

const french = `const workflowFrench = ${JSON.stringify(workflowFrench, null, 2)}`

const data = `{
  "nodes": [
    { "id": "a", "type": "prompt", "title": "Draft", "text": "…", "position": { "x": 0, "y": 0 } },
    { "id": "b", "type": "if", "text": "Is it good enough?" },
    { "id": "c", "type": "switch", "text": "Which language?", "outputs": [{ "id": "fr", "label": "French" }] }
  ],
  "edges": [
    { "id": "1", "source": "a", "target": "b", "output": "next" },
    { "id": "2", "source": "b", "target": "c", "output": "yes" }
  ]
}`

export default workflowResource
