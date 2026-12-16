import { ActionList } from "react-data-form"
import {
  createViewResource,
  layout,
  ViewResourceContextProvider,
} from "react-resource-view"
import { Columns3, LifeBuoy, MessageSquare, Rocket } from "lucide-react"
import { CodeBlock, LiveExample, PageHeader, Section } from "../DocLayout"

interface FeedEvent {
  "@id": string
  "@type": string
  id: string
  summary: string
  detail?: string
  actor: string
  kind: "deploy" | "comment"
  createdAt: string
}

/** Events counted back from today, so the feed always opens on "Today". */
const feedEvent = (
  id: number,
  daysAgo: number,
  hour: number,
  kind: FeedEvent["kind"],
  summary: string,
  actor: string,
  detail?: string
): FeedEvent => {
  const date = new Date()
  date.setDate(date.getDate() - daysAgo)
  date.setHours(hour, 0, 0, 0)
  return {
    "@id": `/api/feed_events/${id}`,
    "@type": "FeedEvent",
    id: String(id),
    summary,
    detail,
    actor,
    kind,
    createdAt: date.toISOString(),
  }
}

const FEED_EVENTS: FeedEvent[] = [
  feedEvent(1, 0, 10, "deploy", "Released 2.3.0", "Ada", "Adds the feed layout"),
  feedEvent(2, 0, 9, "comment", "Commented on « Group by day »", "Grace"),
  feedEvent(3, 1, 16, "deploy", "Released 2.2.1", "Ada"),
  feedEvent(
    4,
    3,
    11,
    "comment",
    "Commented on « Relative time »",
    "Alan",
    "Looks right"
  ),
]

export const feedResource = createViewResource<FeedEvent>("demo_feed_events", {
  name: "Activity",
  storage: { type: "local", seed: FEED_EVENTS },
  titleField: "summary",
  form: {
    inputs: {
      summary: { label: "Event" },
      detail: { label: "Detail" },
      actor: { label: "By" },
    },
  },
  views: {
    list: {
      layouts: [
        layout.feed({
          descriptionField: "detail",
          actorField: "actor",
          typeField: "kind",
          types: {
            deploy: { icon: Rocket, color: "#2563eb" },
            comment: { icon: MessageSquare },
          },
        }),
        layout.table(),
      ],
      rowActions: ["read"],
    },
  },
})

interface Ticket {
  "@id": string
  "@type": string
  id: string
  title: string
  customer: string
  status: "open" | "waiting" | "solved"
  body: string
}

const ticket = (
  id: number,
  title: string,
  customer: string,
  status: Ticket["status"],
  body: string
): Ticket => ({
  "@id": `/api/tickets/${id}`,
  "@type": "Ticket",
  id: String(id),
  title,
  customer,
  status,
  body,
})

const TICKETS: Ticket[] = [
  ticket(
    1,
    "Invoice sent twice",
    "Café des Arceaux",
    "open",
    "The March invoice reached us twice, with two numbers."
  ),
  ticket(
    2,
    "Export misses the VAT column",
    "Rivoli Books",
    "waiting",
    "The CSV export has every column but the VAT."
  ),
  ticket(
    3,
    "Password reset never arrives",
    "Atelier Nord",
    "open",
    "Three attempts, nothing in the inbox nor in the spam."
  ),
  ticket(
    4,
    "Add a second admin",
    "Café des Arceaux",
    "solved",
    "Done: Jules is an admin too."
  ),
  ticket(
    5,
    "Dark mode on the receipts",
    "Studio Lune",
    "waiting",
    "Receipts print white text on a white page."
  ),
]

/** A ticket in the list beside the panels: its subject, who wrote, where it stands. */
function TicketRow({ row }: { row?: { data: Ticket } }) {
  const ticket = row?.data
  if (!ticket) return null
  return (
    <div className="not-prose flex flex-col gap-0.5 py-3 pl-3 pr-10">
      <p className="truncate text-sm font-medium">{ticket.title}</p>
      <p className="truncate text-xs text-muted-foreground">
        {ticket.customer} · {ticket.status}
      </p>
    </div>
  )
}

export const ticketsResource = createViewResource<Ticket>("demo_tile_tickets", {
  name: "Tickets",
  icon: LifeBuoy,
  storage: { type: "local", seed: TICKETS },
  titleField: "title",
  form: {
    inputs: {
      title: { label: "Subject" },
      customer: { label: "Customer" },
      status: { label: "Status" },
      body: { label: "Message" },
    },
  },
  views: {
    list: {
      layouts: [layout.tiles<Ticket>({ components: { row: TicketRow } })],
    },
  },
})

const layouts: [string, string][] = [
  ["layout.table()", "Data table, editable in place"],
  ["layout.cards({ columns })", "Card grid"],
  ["layout.gallery({ imageField })", "Cards with a cover picture"],
  ["layout.board({ groupBy })", "Kanban board, one column per value"],
  ["layout.split()", "List on the left, details on the right"],
  ["layout.tiles({ grid })", "A workspace of panels, records dragged into them"],
  ["layout.calendar({ dateField })", "Calendar, by day, week or month"],
  ["layout.timeline({ startField, endField })", "Timeline, grouped by row"],
  ["layout.items()", "Plain item list"],
  [
    "layout.tree({ parentField })",
    "Records under their parent, folded and unfolded",
  ],
  ["layout.map({ latitudeField, longitudeField })", "A marker per record on a map"],
  ["layout.chart({ groupBy | dateField })", "Figures and a chart over the records"],
  ["layout.feed({ dateField })", "A journal: dated events by day, newest first"],
  ["layout.custom({ type, components })", "A layout of your own"],
]

const layoutsResource = createViewResource("layouts", {
  name: "Layouts",
  icon: Columns3,
  components: {
    view: () => (
      <>
        <PageHeader
          title="Layouts"
          intro="A list renders through one of several layouts. Declare more than one and the reader picks — their choice is kept in the URL, under the layout's type."
        />

        <Section title="Available layouts">
          <div className="not-prose overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-border text-left text-muted-foreground">
                <tr>
                  <th className="py-2 pr-4 font-medium">Declaration</th>
                  <th className="py-2 font-medium">Layout</th>
                </tr>
              </thead>
              <tbody>
                {layouts.map(([name, description]) => (
                  <tr key={name} className="border-b border-border/60">
                    <td className="py-2 pr-4 font-mono text-xs">{name}</td>
                    <td className="py-2 text-muted-foreground">{description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <CodeBlock>{variants}</CodeBlock>
          <p>
            A table, cards, items, a tree and a board can have their records
            selected; <code>layout.split()</code>, <code>layout.tiles()</code>,{" "}
            <code>layout.calendar()</code>, <code>layout.timeline()</code>,{" "}
            <code>layout.map()</code>, <code>layout.chart()</code> and{" "}
            <code>layout.feed()</code> cannot. What a selection is then for —{" "}
            <code>bulkActions</code> — is on the <em>Actions</em> page.
          </p>
        </Section>

        <Section
          title="layout.feed()"
          intro="A journal: the records as dated events, gathered by day under Today, Yesterday and the date, along a vertical thread."
        >
          <CodeBlock>{feed}</CodeBlock>
          <LiveExample label="layout.feed(), on an activity log">
            <ViewResourceContextProvider
              resource={feedResource}
              resourceAction={ActionList.list}
              scope="docs"
            />
          </LiveExample>
          <p>
            Each event shows its time relative to now, with the full date as its
            tooltip and for a screen reader. The title is the link opening the
            record, so Tab reaches every event. <code>order: &quot;asc&quot;</code>{" "}
            reads the oldest first; a record without a date closes the feed. It is
            not <code>layout.timeline()</code>, which draws bars over periods.
          </p>
        </Section>

        <Section
          title="layout.tiles()"
          intro="A workspace of panels beside the list: drag a record onto a panel to open it there, onto the edge of a panel to split it in two."
        >
          <CodeBlock>{tiles}</CodeBlock>
          <LiveExample label="layout.tiles(), on a support inbox">
            <ViewResourceContextProvider
              resource={ticketsResource}
              resourceAction={ActionList.list}
              scope="docs"
            />
          </LiveExample>
          <p>
            Drop a ticket in the middle of a panel and it replaces what the panel
            showed; near one of its edges — the zone it would take lights up — and
            the panel splits, left, right, above or below. The handles between panels
            resize them, the × closes one, and a panel dragged by its header swaps
            with the panel it lands on, or takes the edge it is dropped on. The
            toolbar switches to another grid, keeping the records open, or adds a
            panel. A click on a row opens it in the first empty panel.
          </p>
          <div className="not-prose overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-border text-left text-muted-foreground">
                <tr>
                  <th className="py-2 pr-4 font-medium">Option</th>
                  <th className="py-2 font-medium">What it does</th>
                </tr>
              </thead>
              <tbody>
                {tilesOptions.map(([name, description]) => (
                  <tr key={name} className="border-b border-border/60">
                    <td className="py-2 pr-4 font-mono text-xs">{name}</td>
                    <td className="py-2 text-muted-foreground">{description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            Without a mouse, each row has a menu, <em>Open in a panel…</em>, listing
            the panels by number and a new one; what a drag starts and ends is
            announced to a screen reader. On a phone the workspace shows one panel at
            a time, with a tab per panel and one for the list. A drag carries its
            record under a type of its own resource, so a workspace refuses the rows
            of another list; a sidebar of your own can feed it with{" "}
            <code>tilesDragType</code>:
          </p>
          <CodeBlock>{tilesSidebar}</CodeBlock>
          <p>
            <strong>
              <code>split</code> or <code>tiles</code>?
            </strong>{" "}
            <code>layout.split()</code> is a fixed master-detail: the list, and the
            one record selected, written into the URL as{" "}
            <code>list/&#123;id&#125;</code>. <code>layout.tiles()</code> shows as
            many records as the reader arranges, side by side, in a workspace they
            lay out themselves — to compare two records, or to keep several open
            while working.
          </p>
        </Section>

        <Section
          title="The table needs a form"
          intro="It derives its columns from the form's inputs."
        >
          <p>
            A resource declaring no <code>form</code> renders a notice instead of
            rows. The form is what tells the table which fields exist, what to label
            them, and how to edit a cell in place; <code>fields</code> picks the
            columns of one layout without writing a second form.
          </p>
        </Section>

        <Section
          title="A wide table"
          intro="The row actions stay pinned to the right edge, whatever the table's width."
        >
          <p>
            The actions column and its header are sticky, opaque and shadowed while
            columns scroll beneath them; a fade on the edges tells that columns are
            hidden. <code>stickyActions: false</code> turns it off,
            <code>stickyFirstColumn: true</code> pins the first column too.
          </p>
          <CodeBlock>{wideTable}</CodeBlock>
        </Section>

        <Section
          title="Columns chosen by the reader"
          intro="A Properties menu above the table shows, hides and reorders its columns, as in Notion."
        >
          <p>
            Each column has a box to show or hide it and a handle to drag it
            elsewhere — Alt + ↑ / ↓ from the keyboard. The choice is kept in the
            browser's <code>localStorage</code>, per resource and per layout; the
            declaration stays the default, and <em>Reset to default</em> brings it
            back. A field added to the form later shows up where it is declared.
          </p>
        </Section>

        <Section
          title="Grouping"
          intro="layout.table({ groupBy }) and layout.cards({ groupBy }) section the rows by a field, as Notion's Group by."
        >
          <CodeBlock>{grouped}</CodeBlock>
          <p>
            One foldable section per value, headed by its label and a count; each
            header is a button with <code>aria-expanded</code>. The labels and the
            order are those of the <code>options</code> of the form's input of that
            name, and the records with no value come last under <em>No value</em>.
            The Properties menu of a table offers <em>Group by</em> among its select
            fields, kept like the columns. Only the page on screen is grouped, and a
            note says so when the API holds more.
          </p>
        </Section>

        <Section
          title="Thousands of rows"
          intro="Past 200 rows, the table draws only those on screen, so a long page opens and scrolls as fast as a short one."
        >
          <CodeBlock>{virtualized}</CodeBlock>
          <p>
            The table stays a <code>&lt;table&gt;</code>: the rows off screen are two
            spacer rows of their measured height, the header and the pinned cells are
            untouched, and the columns keep the widest width they have had while
            scrolling. Groups, folded or not, and the views opened inline under a row
            scroll as one list. <em>Select all</em> and the bulk actions take every
            record of the page, drawn or not; ↑ / ↓ move from row to row and
            Ctrl+Home / Ctrl+End to the first or last one, scrolling to it. The table
            carries <code>aria-rowcount</code> and each row its{" "}
            <code>aria-rowindex</code>. <code>virtualize: true</code> always draws
            only the rows on screen, <code>virtualize: false</code> never.
          </p>
        </Section>

        <Section
          title="Cards that draw their own card"
          intro="frame: false draws components.row on its own, without the border, the padding or the actions of the grid."
        >
          <CodeBlock>{ownCards}</CodeBlock>
          <p>
            Without a frame, the row's actions are left out too: a row drawing its
            own card has its own buttons. <code>actions</code> says otherwise, in a
            frame or out of one. Selecting the records still works — the checkbox
            sits on the row's corner.
          </p>
        </Section>

        <Section
          title="Filters"
          intro="filters.inputs declares the filter form; filters.initial the filters applied as long as the URL carries none of its own."
        >
          <CodeBlock>{filters}</CodeBlock>
          <p>
            The distinction matters. A <code>defaultValue</code> on a filter input
            would not do the same job: the first request goes out before the form
            exists, so the list would show something other than what the filters
            display.
          </p>
        </Section>
      </>
    ),
  },
})

const variants = `import { layout } from "react-resource-view"

views: {
  list: {
    layouts: [
      layout.table({ fields: ["title", "author", "published"] }),
      layout.cards({ columns: 3 }),
    ],
  },
}`

const feed = `layout.feed<Event>({
  dateField: "createdAt",      // the default
  titleField: "summary",
  descriptionField: "detail",  // the line under the title
  actorField: "actor",         // a name, or an object holding one
  avatarField: "avatar",       // initials without one
  typeField: "kind",
  types: { deploy: { icon: Rocket, color: "#2563eb" } },
  order: "desc",               // the most recent first
})`

const tiles = `layout.tiles<Ticket>({
  grid: "1x2",          // rows × columns: two panels side by side, the default
  maxTiles: 6,          // the default; from 1 to 9
  action: "read",       // or "update", or a component: ({ id, row, close }) => …
  emptyState: DropHere, // drawn in an empty panel
  persist: "storage",   // the default; "url" to share it by link, false to forget it
  height: "fill",       // down to the bottom of the window; or "70vh", "44rem", "auto"
})`

const tilesOptions: [string, string][] = [
  [
    "grid",
    'The panels the workspace starts with, rows × columns: "1x2" (the default), "2x1", "2x2", "1x3"…',
  ],
  [
    "maxTiles",
    "How many panels the reader may open, from 1 to 9; 6 by default. Past it, a drop on an edge replaces the panel's record.",
  ],
  [
    "action",
    '"read" (the default) or "update": the record\'s view in the panel. A component instead draws the record itself, given its id, its row and close().',
  ],
  [
    "emptyState",
    "What an empty panel shows. Defaults to a « Drop an item here » zone.",
  ],
  [
    "persist",
    '"storage" (the default) keeps the workspace in localStorage, per resource and layout; "url" in the tiles query parameter; false nowhere.',
  ],
  [
    "height",
    '"fill" (the default) goes down to the bottom of the window, wherever the workspace starts; a CSS length ("44rem", "70vh") fixes it; "auto" lets the panels decide. Never under 420px; each panel scrolls inside itself.',
  ],
]

const tilesSidebar = `import { tilesDragType } from "react-resource-view"

<li
  draggable
  onDragStart={(event) =>
    event.dataTransfer.setData(tilesDragType(tickets["@id"]), ticket["@id"])
  }
>
  {ticket.title}
</li>`

const ownCards = `layout.cards({
  frame: false, // no border, no padding, no actions
  actions: true, // the actions after all, under the row
  components: { row: TaskCard },
})`

const wideTable = `views: {
  list: {
    layouts: [
      layout.table({ stickyFirstColumn: true }), // stickyActions: true by default
    ],
    rowActions: ["read", "update", "delete"],
  },
}`

const virtualized = `layout.table() // past 200 rows, only those on screen are drawn
layout.table({ virtualize: false }) // every row, always
layout.table({ virtualize: { threshold: 500, overscan: 4 } })`

const grouped = `form: { inputs: { status: { type: "select", options: STATUSES } } },
views: {
  list: {
    layouts: [
      layout.table({ groupBy: "status" }),
      layout.cards({ groupBy: "status" }),
    ],
  },
}`

const filters = `views: {
  list: {
    filters: {
      inputs: { published: { label: "Published" } },
      initial: { published: true },
    },
  },
}`

export default layoutsResource
