import { useSyncExternalStore } from "react"
import type { ChatMessageData } from "@/ui/chat-types"
import {
  pickReply,
  type Conversation,
  type ConversationMessage,
} from "@/demo/playground/conversations"

/**
 * The live side of the "AI chats" screen: one session per conversation, held
 * here rather than in a panel. A panel moved, split or closed is a component
 * unmounted — the reply it was streaming goes on, and the panel that shows the
 * conversation next picks it up where it is.
 *
 * Nothing leaves the page: a reply is read from the bank of its conversation's
 * topic (`pickReply`), after a pause, then written a word at a time.
 */

export type ChatPhase = "idle" | "typing" | "streaming"

export interface ChatSession {
  messages: ChatMessageData[]
  phase: ChatPhase
  /** The message being written, while `phase` is `"streaming"`. */
  streamingId?: string
}

/** Between two words of a reply, in milliseconds. */
export const WORD_INTERVAL = 45

const sessions = new Map<string, ChatSession>()
const replies = new Map<string, number>()
const timers = new Map<string, ReturnType<typeof setTimeout>>()
const listeners = new Map<string, Set<() => void>>()

const toChat = (message: ConversationMessage): ChatMessageData => ({
  id: message.id,
  role: message.role,
  parts: [{ type: "text", content: message.content }],
})

function sessionOf(conversation: Conversation): ChatSession {
  let session = sessions.get(conversation.id)
  if (!session) {
    session = { messages: conversation.messages.map(toChat), phase: "idle" }
    sessions.set(conversation.id, session)
  }
  return session
}

function update(id: string, change: (session: ChatSession) => ChatSession) {
  const current = sessions.get(id)
  if (!current) return
  sessions.set(id, change(current))
  listeners.get(id)?.forEach((listener) => listener())
}

function schedule(id: string, delay: number, run: () => void) {
  timers.set(id, setTimeout(run, delay))
}

/** Sends `text` in `conversation`; the assistant answers after a pause, word by word. */
export function sendMessage(conversation: Conversation, text: string): void {
  const { id, topic } = conversation
  const session = sessionOf(conversation)
  if (session.phase !== "idle") return

  const rank = replies.get(id) ?? 0
  replies.set(id, rank + 1)
  const reply = pickReply(id, topic, rank)
  const replyId = `${id}-reply-${rank}`

  update(id, (current) => ({
    ...current,
    phase: "typing",
    messages: [
      ...current.messages,
      { id: `${id}-sent-${rank}`, role: "user", parts: [{ type: "text", content: text }] },
    ],
  }))

  // Words with the spaces after them, so the text grows as it will end.
  const words = reply.text.match(/\S+\s*/g) ?? [reply.text]
  const write = (count: number) => {
    update(id, (current) => {
      const content = words.slice(0, count).join("")
      const message: ChatMessageData = {
        id: replyId,
        role: "assistant",
        parts: [{ type: "text", content }],
      }
      const done = count >= words.length
      const others = current.messages.filter((candidate) => candidate.id !== replyId)
      return {
        messages: [...others, message],
        phase: done ? "idle" : "streaming",
        streamingId: done ? undefined : replyId,
      }
    })
    if (count < words.length) schedule(id, WORD_INTERVAL, () => write(count + 1))
    else timers.delete(id)
  }

  schedule(id, reply.delay, () => write(1))
}

/** Stops the reply under way; what is written stays. */
export function stopReply(id: string): void {
  clearTimeout(timers.get(id))
  timers.delete(id)
  update(id, (current) => ({ ...current, phase: "idle", streamingId: undefined }))
}

/** The session of `conversation`, re-rendered on each word. */
export function useChatSession(conversation: Conversation): ChatSession {
  return useSyncExternalStore(
    (listener) => {
      const set = listeners.get(conversation.id) ?? new Set()
      set.add(listener)
      listeners.set(conversation.id, set)
      return () => set.delete(listener)
    },
    () => sessionOf(conversation),
    () => sessionOf(conversation)
  )
}

/** Forgets every session and stops every reply — for the tests. */
export function resetChatSessions(): void {
  timers.forEach((timer) => clearTimeout(timer))
  timers.clear()
  sessions.clear()
  replies.clear()
}
