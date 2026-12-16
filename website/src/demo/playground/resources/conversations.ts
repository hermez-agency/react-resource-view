import { MessagesSquare } from "lucide-react"
import { createViewResource, layout } from "react-resource-view"
import { CONVERSATIONS_ID } from "@/demo/playground/adminData"
import type { Conversation } from "@/demo/playground/conversations"
import { ConversationPanel, ConversationRow } from "@/demo/playground/ConversationPanel"
import { tilesLayout } from "@/demo/tilesLayout"

/**
 * Chats with an assistant, side by side: `layout.tiles()` with a panel that
 * draws its record as a conversation rather than as a form. Drag a
 * conversation onto a panel to open it, onto a panel's edge to split it; write
 * in two panels at once and both replies stream in. They are simulated — a bank
 * of answers per topic, no network, no model.
 */
export const conversationsResource = createViewResource<Conversation>(
  CONVERSATIONS_ID,
  {
    name: "AI chats",
    icon: MessagesSquare,
    storage: "local",
    titleField: "title",
    permissions: { create: false, update: false, delete: false },
    description:
      "Drag a conversation onto a panel to open it, onto a panel's edge to split it. Write in two panels at once: each assistant answers on its own, word by word. The replies are simulated in the page — no network, no AI.",
    form: {
      inputs: {
        title: { label: "Conversation" },
        preview: { label: "Last message" },
      },
    },
    views: {
      list: {
        layouts: [
          ...tilesLayout<Conversation>({
            label: "Chats",
            grid: "1x2",
            maxTiles: 4,
            // Down to the bottom of the window, wherever the list starts.
            height: "fill",
            action: ConversationPanel,
            components: { row: ConversationRow },
          }),
          layout.table(),
        ],
      },
    },
  }
)
