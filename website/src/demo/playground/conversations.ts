/**
 * The conversations of the "AI chats" screen: six exchanges with an assistant
 * that does not exist. Nothing here calls a network or a model — a reply is
 * drawn from a bank written for the conversation's topic, with a random number
 * generator seeded by the conversation and the reply's rank, so the playground
 * says the same thing on every load, in every browser, and in the tests.
 */

export type ConversationTopic = "react" | "email" | "api-platform" | "blog" | "sql" | "coffee"

export interface ConversationMessage {
  id: string
  role: "user" | "assistant"
  /** Markdown, as the chat kit renders it. */
  content: string
}

export interface Conversation {
  id: string
  title: string
  topic: ConversationTopic
  /** The line under the title in the list: how the conversation ends so far. */
  preview: string
  updatedAt: string
  messages: ConversationMessage[]
}

const user = (id: string, content: string): ConversationMessage => ({
  id,
  role: "user",
  content,
})
const assistant = (id: string, content: string): ConversationMessage => ({
  id,
  role: "assistant",
  content,
})

const RAW: Array<Omit<Conversation, "preview">> = [
  {
    id: "1",
    title: "Refactoring a React hook",
    topic: "react",
    updatedAt: "2026-12-14T16:20:00.000Z",
    messages: [
      user(
        "1-1",
        "My `useOrders` hook fetches in a `useEffect` and keeps `loading`, `error` and `data` in three states. It re-renders a lot. How would you tidy it?"
      ),
      assistant(
        "1-2",
        "Three states that always change together are one state. Start by merging them:\n\n```ts\ntype State =\n  | { status: \"loading\" }\n  | { status: \"error\"; error: Error }\n  | { status: \"done\"; orders: Order[] }\n```\n\nA single `setState` per transition means one render per transition, and the impossible combinations — loading *and* an error — can no longer be written."
      ),
      user("1-3", "And the effect itself? It sometimes sets state after unmount."),
    ],
  },
  {
    id: "2",
    title: "Writing a follow-up email",
    topic: "email",
    updatedAt: "2026-12-14T11:05:00.000Z",
    messages: [
      user(
        "2-1",
        "I sent a quote to a café two weeks ago and heard nothing. Can you help me write a follow-up that isn't pushy?"
      ),
      assistant(
        "2-2",
        "Sure. A good follow-up is short, gives them something new, and makes answering easy. Something like:\n\n> **Subject:** Your coffee quote — one detail I forgot\n>\n> Hello Marie, a quick note on the quote I sent on the 2nd: the price holds until the end of the month, and the first delivery can be a half order so you can taste before committing. Shall I keep a slot for January?"
      ),
      user("2-3", "Nice. Can you make it a bit warmer?"),
    ],
  },
  {
    id: "3",
    title: "Explaining API Platform",
    topic: "api-platform",
    updatedAt: "2026-12-13T09:40:00.000Z",
    messages: [
      user("3-1", "In two sentences: what is API Platform?"),
      assistant(
        "3-2",
        "A PHP framework built on Symfony that turns your entities into a REST and GraphQL API from a few attributes. It speaks JSON-LD and Hydra out of the box, so a client can discover the resources, their fields and their pagination on its own."
      ),
      user("3-3", "What does Hydra give me on the front-end side?"),
    ],
  },
  {
    id: "4",
    title: "Planning a blog post",
    topic: "blog",
    updatedAt: "2026-12-12T18:15:00.000Z",
    messages: [
      user(
        "4-1",
        "I want to write about how we roast in small batches. Who is the reader and what's the outline?"
      ),
      assistant(
        "4-2",
        "Write for the customer who already likes your coffee and wonders why it tastes different. An outline:\n\n1. **The batch** — 12 kg, and why not more\n2. **The curve** — what happens minute by minute\n3. **The rest** — why we wait two days before shipping\n4. **What you taste** — tying each step to the cup"
      ),
    ],
  },
  {
    id: "5",
    title: "Debugging a SQL query",
    topic: "sql",
    updatedAt: "2026-12-12T08:30:00.000Z",
    messages: [
      user(
        "5-1",
        "This query counts orders per customer but customers with no order disappear:\n\n```sql\nSELECT c.name, COUNT(o.id)\nFROM customers c\nJOIN orders o ON o.customer_id = c.id\nGROUP BY c.name;\n```"
      ),
      assistant(
        "5-2",
        "An inner `JOIN` keeps only the customers that match an order. Use a `LEFT JOIN`, and count a column of `orders` so the customers without one count 0:\n\n```sql\nSELECT c.name, COUNT(o.id) AS orders\nFROM customers c\nLEFT JOIN orders o ON o.customer_id = c.id\nGROUP BY c.id, c.name;\n```"
      ),
      user("5-3", "Thanks! Now it's slow on 2 million orders."),
    ],
  },
  {
    id: "6",
    title: "Naming a winter blend",
    topic: "coffee",
    updatedAt: "2026-12-11T15:00:00.000Z",
    messages: [
      user(
        "6-1",
        "We're launching a winter blend: Brazilian base, a bit of Ethiopian, notes of chocolate and orange peel. Name ideas?"
      ),
    ],
  },
]

const excerpt = (text: string) => {
  const flat = text
    .replace(/```[\s\S]*?```/g, "…")
    .replace(/[>*`#]/g, "")
    .replace(/\s+/g, " ")
    .trim()
  return flat.length > 80 ? `${flat.slice(0, 79)}…` : flat
}

/** The conversations, as the playground seeds them. */
export const CONVERSATIONS: Conversation[] = RAW.map((conversation) => ({
  ...conversation,
  preview: excerpt(conversation.messages.at(-1)?.content ?? ""),
}))

/** What the assistant may answer, per topic: replies to whatever is asked. */
export const REPLY_BANK: Record<ConversationTopic, string[]> = {
  react: [
    "Give the effect a flag it can check before setting state, and flip it in the cleanup:\n\n```ts\nuseEffect(() => {\n  let live = true\n  fetchOrders().then((orders) => {\n    if (live) setState({ status: \"done\", orders })\n  })\n  return () => {\n    live = false\n  }\n}, [])\n```\n\nBetter still, pass an `AbortController` signal to `fetch`: the request itself stops.",
    "If several components read the same orders, the hook is a cache in disguise. A query library — TanStack Query, SWR — gives you deduplication, retries and refetch on focus for the price of one line.",
    "Keep the hook's return value stable: memoise the callbacks it hands out with `useCallback`, or the components below re-render each time the parent does.",
    "Write the test first: render a component using the hook, resolve the fetch, assert on the text. Then refactor freely — the test tells you when behaviour changed.",
  ],
  email: [
    "Here's a warmer version:\n\n> Hello Marie, I hope December is treating the café well! I was thinking of you while roasting this week's Ethiopian — it would sit beautifully on your counter. The quote still holds until the 31st, and we can start with a half order so your team can taste first. Would a short call on Thursday suit you?",
    "Two lines are enough when they already know you. The longer the follow-up, the more it reads like pressure.",
    "Close with a question that has an easy answer — a day, a yes or no — rather than “let me know”, which asks them to do the work.",
    "If there's still no answer after a second note, a last one saying you'll close the file often gets a reply: people answer to keep a door open.",
  ],
  "api-platform": [
    "Hydra describes the API in the API: each collection says its total, its pages (`hydra:view`) and how to search it. A client like React Resource View reads that, so pagination and filters need no code of their own.",
    "Every resource carries an `@id` — an IRI — instead of a bare number. Relations are links you can follow, and the client never has to build a URL by hand.",
    "The `/docs.jsonld` entry point lists every resource with its properties and their types: enough to generate forms and tables from the server's own description.",
    "With Mercure enabled, API Platform publishes each change to a hub, and a list can refresh itself the moment a record changes elsewhere.",
  ],
  blog: [
    "Open on a sensory hook rather than on the process: the smell of the roaster at 9 minutes. Then the outline earns its technical parts.",
    "Add one photo per section — the drum, the curve on the screen, the bags resting. Readers skim pictures first and read the captions.",
    "End with something to do: a brewing tip, or an invitation to taste the same coffee at two and ten days old and notice the difference.",
    "Keep it under 1,200 words. If the curve section grows, it's a second post.",
  ],
  sql: [
    "Look at the plan first: `EXPLAIN ANALYZE` will tell you whether it scans `orders` sequentially. Most likely it needs an index on the join column:\n\n```sql\nCREATE INDEX orders_customer_id_idx ON orders (customer_id);\n```",
    "Grouping by `c.id` rather than the name lets the database use the primary key and avoids merging two customers who share a name.",
    "If the counts are read far more often than orders are written, keep them in a column updated by a trigger, or in a materialised view refreshed every few minutes.",
    "Check the statistics are fresh — `ANALYZE orders;` — after a large import, the planner may still think the table is small.",
  ],
  coffee: [
    "A few ideas:\n\n- **Ember & Peel** — the warmth and the orange\n- **Long Night** — for the darkest weeks\n- **Midwinter Cocoa**\n- **Hearthside**\n\nI'd lean towards *Ember & Peel*: it says the taste without a tasting note.",
    "Names with a place work well for blends people come back to: the street of the shop, a hill near the farm, the town's winter market.",
    "Test the shortlist out loud at the counter: the right name is the one customers can order without hesitating.",
    "Check the name is free as a trademark in your class before printing bags — a quick search on the national register is enough to start.",
  ],
}

/** A small, fast generator of numbers in [0, 1) from a seed: mulberry32. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** A string as a number, for a seed. */
function hash(text: string): number {
  let value = 2166136261
  for (let index = 0; index < text.length; index++) {
    value ^= text.charCodeAt(index)
    value = Math.imul(value, 16777619)
  }
  return value >>> 0
}

/**
 * The assistant's `rank`-th reply in a conversation, and how long it "thinks"
 * before writing it: always the same for the same conversation and rank.
 */
export function pickReply(
  conversationId: string,
  topic: ConversationTopic,
  rank: number
): { text: string; delay: number } {
  const bank = REPLY_BANK[topic]
  // Each conversation goes through its bank from a point of its own, one reply
  // after the other, so two messages in a row never get the same answer.
  const offset = Math.floor(seededRandom(hash(conversationId))() * bank.length)
  const random = seededRandom(hash(`${conversationId}:${rank}`))
  return {
    text: bank[(offset + rank) % bank.length],
    delay: 500 + Math.floor(random() * 700),
  }
}
