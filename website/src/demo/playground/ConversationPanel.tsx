import { Bot, Code2, Coffee, Database, Mail, PenLine, Workflow } from "lucide-react"
import type { RowComponentPropsInterface } from "react-resource-view"
import { ChatComposer } from "@/ui/chat-composer"
import { ChatConversation } from "@/ui/chat-conversation"
import { ChatMessage } from "@/ui/chat-message"
import {
  CONVERSATIONS,
  type Conversation,
  type ConversationTopic,
} from "@/demo/playground/conversations"
import { sendMessage, stopReply, useChatSession } from "@/demo/playground/chatSessions"
import type { TileComponentProps } from "@/demo/tilesLayout"

const TOPIC_ICONS: Record<ConversationTopic, typeof Bot> = {
  react: Code2,
  email: Mail,
  "api-platform": Workflow,
  blog: PenLine,
  sql: Database,
  coffee: Coffee,
}

/** The conversation a panel was given: its row, or the fixture of that id. */
function conversationOf(id: string, row?: { data: Conversation }): Conversation | undefined {
  if (row?.data?.messages) return row.data
  const bare = id.split("/").pop()
  return CONVERSATIONS.find((conversation) => conversation.id === bare)
}

/**
 * A conversation in a panel of the workspace: its history, the field to write
 * in, and the assistant's answer arriving word by word. Each panel has its own
 * conversation — write in two at once, and both answers come in side by side.
 *
 * The chat itself is Brand Assets' kit (`@hermez/chat-*`), installed in
 * `src/ui/`: this file only feeds it.
 */
export function ConversationPanel({ id, row }: TileComponentProps<Conversation>) {
  const conversation = conversationOf(id, row)
  if (!conversation) return null
  return <ConversationChat conversation={conversation} />
}

export function ConversationChat({ conversation }: { conversation: Conversation }) {
  const session = useChatSession(conversation)

  return (
    <div data-conversation={conversation.id} className="flex h-full min-h-0 flex-col">
      <ChatConversation className="min-h-0">
        {session.messages.map((message) => (
          <ChatMessage
            key={message.id}
            message={message}
            streaming={session.streamingId === message.id}
          />
        ))}
        {session.phase === "typing" && <TypingIndicator />}
      </ChatConversation>
      <div className="shrink-0 border-t border-border p-3">
        <ChatComposer
          placeholder="Ask anything…"
          generating={session.phase !== "idle"}
          onSend={(text) => sendMessage(conversation, text)}
          onStop={() => stopReply(conversation.id)}
        />
        <p className="mt-1.5 px-2 text-[11px] text-muted-foreground">
          Replies are simulated in the page: no network, no AI.
        </p>
      </div>
    </div>
  )
}

function TypingIndicator() {
  return (
    <div
      role="status"
      className="flex items-center gap-2 text-sm text-muted-foreground"
      data-slot="typing"
    >
      <span className="flex gap-1" aria-hidden>
        {[0, 150, 300].map((delay) => (
          <span
            key={delay}
            className="size-1.5 rounded-full bg-muted-foreground/70 motion-safe:animate-bounce"
            style={{ animationDelay: `${delay}ms` }}
          />
        ))}
      </span>
      Assistant is typing…
    </div>
  )
}

/** A conversation in the list: its topic, its title and how it ends so far. */
export function ConversationRow({ row }: RowComponentPropsInterface) {
  const conversation = row?.data as Conversation | undefined
  if (!conversation) return null
  const Icon = TOPIC_ICONS[conversation.topic] ?? Bot

  return (
    <div className="flex items-start gap-3 py-3 pl-3 pr-10">
      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
        <Icon className="size-4" aria-hidden />
      </span>
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{conversation.title}</p>
        <p className="line-clamp-2 text-xs text-muted-foreground">
          {conversation.preview}
        </p>
      </div>
    </div>
  )
}
