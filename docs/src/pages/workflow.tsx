import { ActionList } from "react-data-form"
import {
  createViewResource,
  ViewResourceContextProvider,
  workflowView,
  type WorkflowEdge,
  type WorkflowNode,
} from "react-resource-view"
import { Workflow } from "lucide-react"
import { CodeBlock, LiveExample, PageHeader, Section } from "../DocLayout"

interface Flow {
  "@id": string
  "@type": string
  id: string
  name: string
  nodes: WorkflowNode[]
  edges: WorkflowEdge[]
}

const FLOW: Flow = {
  "@id": "/api/flows/1",
  "@type": "Flow",
  id: "1",
  name: "Review a support answer",
  nodes: [
    {
      id: "draft",
      type: "prompt",
      title: "Draft an answer",
      text: "Write a reply to the customer's message.",
      status: "done",
    },
    {
      id: "check",
      type: "if",
      text: "Does it answer the question?",
      status: "running",
    },
    {
      id: "send",
      type: "prompt",
      title: "Polish",
      text: "Make it shorter and warmer.",
      status: "pending",
    },
    {
      id: "retry",
      type: "prompt",
      title: "Ask for details",
      text: "Write the question to ask back.",
      status: "pending",
    },
  ],
  edges: [
    { id: "1", source: "draft", target: "check", output: "next" },
    { id: "2", source: "check", target: "send", output: "yes" },
    { id: "3", source: "check", target: "retry", output: "no" },
  ],
}

const flow = workflowView<Flow>()

export const flowsResource = createViewResource<Flow>("demo_flows", {
  name: "Flows",
  storage: { type: "local", seed: [FLOW] },
  form: { inputs: { name: { label: "Name", required: true } } },
  views: {
    read: { components: { view: flow } },
    update: { components: { view: flow } },
  },
})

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

        <Section
          title="workflowView()"
          intro="A layout lays out a list; a workflow is a single record. So it is not a layout: it takes the place of that record's read, create or update view."
        >
          <CodeBlock>{declaration}</CodeBlock>
          <LiveExample label="workflowView(), in update">
            <ViewResourceContextProvider
              resource={flowsResource}
              resourceAction={ActionList.update}
              id="1"
              scope="docs"
            />
          </LiveExample>
          <p>
            Drag a node to move it, drag from one of its outputs to another node to
            link them — or click the output, then the node. With the keyboard, the
            arrows move the focused node and Delete removes it; every link is also a
            field of the node, in the side panel and in the list of steps, which is
            what a phone shows first.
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
            an execution stands. The view displays it and never changes it.
          </p>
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
