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

function WorkflowDoc() {
  return (
    <DocArticle
      toc={[
        { id: "declaring", title: "Declaring it" },
        { id: "data", title: "The data" },
        { id: "reader", title: "What the reader can do" },
        { id: "execution", title: "Showing an execution" },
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
            description: "Extra classes for the graph's frame: its height, for one.",
          },
        ]}
      />
      <Callout>
        What a node or a link holds that the view does not know is kept as it was.
      </Callout>

      <H2 id="reader">What the reader can do</H2>
      <Ul>
        <Li>Add, move, link, edit and delete nodes; undo and redo.</Li>
        <Li>
          Zoom (buttons, pinch, Ctrl + wheel), pan and centre the graph.
        </Li>
        <Li>
          With the keyboard, move the focused node with the arrows and remove it
          with Delete; every link is also a field of the node.
        </Li>
        <Li>
          Read and edit the workflow as an ordered list of steps, shown first on a
          phone.
        </Li>
      </Ul>
      <P>
        Isolated nodes, branches of an if or a switch leading nowhere, loops and
        several starts are signalled, and never prevent saving.
      </P>

      <H2 id="execution">Showing an execution</H2>
      <P>
        Give a node a <C>status</C>: <C>pending</C>, <C>running</C>, <C>done</C>,{" "}
        <C>failed</C> or <C>skipped</C>. The view displays it and never changes
        it. With <C>realtime</C>, the record read again updates it.
      </P>
    </DocArticle>
  )
}
