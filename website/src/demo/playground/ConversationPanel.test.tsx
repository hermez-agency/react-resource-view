import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { ConversationChat } from "@/demo/playground/ConversationPanel"
import { resetChatSessions, WORD_INTERVAL } from "@/demo/playground/chatSessions"
import {
  CONVERSATIONS,
  pickReply,
  REPLY_BANK,
  type Conversation,
} from "@/demo/playground/conversations"

/**
 * The chats of the "AI chats" screen, two panels side by side: each answers
 * in its own panel, word by word, from its own topic — and the same thing on
 * every run, since nothing is random but a seeded generator.
 */

const [react, , , , sql] = CONVERSATIONS

function panel(conversation: Conversation) {
  return document.querySelector<HTMLElement>(`[data-conversation="${conversation.id}"]`)!
}

const typing = (conversation: Conversation) =>
  panel(conversation).querySelector('[data-slot="typing"]')

function send(conversation: Conversation, text: string) {
  const scope = within(panel(conversation))
  fireEvent.change(scope.getByRole("textbox"), { target: { value: text } })
  fireEvent.submit(scope.getByRole("textbox").closest("form")!)
}

/** The text a reply of `rank` would show once written. */
const plain = (markdown: string) => markdown.replace(/```\w*|[*`>#]/g, "").split(/\s+/)

beforeEach(() => {
  vi.useFakeTimers()
  resetChatSessions()
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe("the AI chats", () => {
  it("draws each conversation's history", () => {
    render(<ConversationChat conversation={react} />)
    expect(screen.getAllByRole("article")).toHaveLength(react.messages.length)
  })

  it("answers in the panel it was asked in, after a pause, word by word", async () => {
    render(
      <div>
        <ConversationChat conversation={react} />
        <ConversationChat conversation={sql} />
      </div>
    )
    send(react, "Show me the cleanup")
    send(sql, "And for the speed?")

    const reactReply = pickReply(react.id, react.topic, 0)
    const sqlReply = pickReply(sql.id, sql.topic, 0)

    // Both think first.
    expect(typing(react)).toHaveTextContent("Assistant is typing…")
    expect(typing(sql)).toBeInTheDocument()

    // A few words in: both replies are being written at once, each in its panel.
    await act(async () => {
      vi.advanceTimersByTime(Math.max(reactReply.delay, sqlReply.delay) + WORD_INTERVAL)
    })
    const reactLast = () => within(panel(react)).getAllByRole("article").at(-1)!
    const sqlLast = () => within(panel(sql)).getAllByRole("article").at(-1)!
    expect(reactLast()).toHaveAttribute("data-role", "assistant")
    expect(sqlLast()).toHaveAttribute("data-role", "assistant")
    expect(reactLast().textContent!.length).toBeLessThan(reactReply.text.length)
    expect(within(panel(react)).getByRole("button", { name: /Arrêter/ })).toBeVisible()

    await act(async () => {
      vi.advanceTimersByTime(10_000)
    })
    for (const word of plain(reactReply.text).filter((w) => /^[A-Za-z]{6,}$/.test(w))) {
      expect(reactLast().textContent).toContain(word)
    }
    for (const word of plain(sqlReply.text).filter((w) => /^[A-Za-z]{6,}$/.test(w))) {
      expect(sqlLast().textContent).toContain(word)
    }
    // Each from its own topic.
    expect(REPLY_BANK.react).toContain(reactReply.text)
    expect(REPLY_BANK.sql).toContain(sqlReply.text)
    expect(typing(react)).toBeNull()
  })

  it("never answers twice in a row with the same reply", () => {
    const first = pickReply(react.id, react.topic, 0).text
    const second = pickReply(react.id, react.topic, 1).text
    expect(second).not.toBe(first)
  })

  it("is the same on every load: the replies depend on nothing but the conversation", () => {
    expect(pickReply("1", "react", 0)).toEqual(pickReply("1", "react", 0))
    expect(CONVERSATIONS.map((conversation) => conversation.title)).toEqual([
      "Refactoring a React hook",
      "Writing a follow-up email",
      "Explaining API Platform",
      "Planning a blog post",
      "Debugging a SQL query",
      "Naming a winter blend",
    ])
  })
})
