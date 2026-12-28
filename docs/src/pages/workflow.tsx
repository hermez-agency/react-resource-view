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
            Isolated nodes, branches of an if or a switch leading nowhere, loops and
            several starts are signalled, and never prevent saving.
          </p>
        </Section>

        <Section
          title="Editing the graph"
          intro="A “+” on every free output and in the middle of every link adds a node there, already linked. Every action is undone and redone in one step."
        >
          <ul>
            <li>
              <strong>Add.</strong> The “+” offers a prompt, an if or a switch; on a
              link, the node goes in between. A link let go in the empty creates the
              node there. An empty workflow asks for its first step.
            </li>
            <li>
              <strong>Arrange.</strong> “Tidy up” lays the graph out from top to
              bottom, its branches side by side; it is also how nodes received
              without a position are placed. A node moves along the grid, which its
              button turns off.
            </li>
            <li>
              <strong>Several nodes.</strong> Shift with a click, or a rectangle
              drawn with Shift, selects them; they are then moved, duplicated, copied
              and deleted together.
            </li>
            <li>
              <strong>Copy.</strong> Copied nodes keep the links between them and the
              fields the view does not know, and are pasted in the same workflow, in
              another one or in another tab. A copy has its own identifiers, and no{" "}
              <code>status</code>.
            </li>
            <li>
              <strong>Links.</strong> Click a link to select it, then delete it or
              drag its end to another node. Nodes and links have a menu on a right
              click.
            </li>
            <li>
              <strong>Find your way.</strong> A search goes to a node by its text;
              from {MAP_FROM} nodes on, a mini-map shows the whole graph.
            </li>
          </ul>
          <p>
            The keys below work while the graph has the focus, and never while a text
            is typed. In <code>read</code>, only those that move the view and the
            search are left. A phone shows the workflow as a list of steps first,
            where a step can also be added, duplicated and moved.
          </p>
          <div className="not-prose my-4 overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-sm">
              <tbody>
                {KEYS.map(([keys, does]) => (
                  <tr key={keys} className="border-b border-border last:border-b-0">
                    <th
                      scope="row"
                      className="px-4 py-2 text-left font-medium whitespace-nowrap"
                    >
                      {keys}
                    </th>
                    <td className="px-4 py-2 text-muted-foreground">{does}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            Changes not saved yet are said next to “Save”. Following a link of the
            page, going back, closing the dialog the workflow is in or the tab asks
            first.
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

/** The size from which a graph has a mini-map. */
const MAP_FROM = 12

const KEYS = [
  ["A", "Add a node after the focused one; on a “+”, there"],
  ["Enter, Shift + Enter", "Open the node, or add it to the selection"],
  ["Arrows", "Move the focused node or the selection; else, the view"],
  ["Ctrl + A", "Select every node"],
  ["Ctrl + D", "Duplicate"],
  ["Ctrl + C, X, V", "Copy, cut and paste"],
  ["Delete", "Delete the nodes, or the link whose “+” is focused"],
  ["R", "Lead that link to another node"],
  ["Ctrl + Z, Ctrl + Shift + Z", "Undo, redo"],
  ["T, G", "Tidy up; align on the grid or not"],
  ["/, M", "Search a node; show or hide the mini-map"],
  ["+, −, 0", "Zoom in, zoom out, centre the graph"],
  ["Shift + F10", "The menu of the node or of the link"],
  ["?", "The list of these keys"],
]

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
