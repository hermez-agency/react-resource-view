import ResourceViewButton, { ResourceButtonProps } from "@/action/ResourceViewButton"
import { cn } from "@/ui/cn"
import { ButtonGroup } from "@/ui/button-group"
import { ActionList } from "react-data-form"
import useCurrentViewResourceContext from "@/provider/useCurrentViewResourceContext"

/**
 * What a row offers unless the view says otherwise.
 *
 * Read is not in it. A row is already the record — the table edits it in place,
 * and the other layouts draw it in full — so a button whose only job is to show
 * the same fields again earns none of the width it takes. `read` is one entry
 * away for a resource whose detail view carries more than the list does.
 */
export const DEFAULT_ROW_ACTIONS: ActionList[] = [
  ActionList.update,
  ActionList.delete,
]

/**
 * The actions a row offers, in the order they are drawn.
 *
 * Read on its own by whoever needs to know whether there is anything to draw
 * at all — a layout putting the buttons behind a separator has to leave both
 * out when the resource permits none of them.
 */
export function useRowActions(
  resource?: ResourceButtonProps["resource"]
): ActionList[] {
  const currentResourceContext = useCurrentViewResourceContext()
  const declared =
    resource?.views?.list?.rowActions ??
    currentResourceContext?.resource?.views?.list?.rowActions

  return (declared as ActionList[] | undefined) ?? DEFAULT_ROW_ACTIONS
}

export interface ListResourceViewButtonProps extends Omit<
  ResourceButtonProps,
  "action"
> {
  /**
   * Lets the buttons go to the next line when they are wider than what holds
   * them — a card, a phone. Off by default: in a table, the column takes the
   * width of the buttons instead.
   */
  wrap?: boolean
}

/**
 * The buttons at the end of a row.
 *
 * Which ones are drawn is the list's decision — `views.list.rowActions` — because
 * it depends on what the row already does. A table whose cells are editable in
 * place needs no read button, and three buttons are three buttons' worth of
 * width taken from the columns. Permissions are applied by each button, so an
 * action listed here that the resource forbids simply renders nothing.
 */
export default function ListResourceViewButton({
  wrap = false,
  ...props
}: ListResourceViewButtonProps) {
  const actions = useRowActions(props.resource)

  return (
    <ButtonGroup
      className={cn(
        wrap && "max-w-full flex-wrap gap-1",
        // A name longer than the whole line is written on two, in a button that
        // grows with it, rather than cut at the edge.
        wrap &&
          "*:h-auto *:min-h-10 *:max-w-full *:shrink *:py-2 *:whitespace-normal *:[overflow-wrap:anywhere]"
      )}
    >
      {actions.map((action) => (
        <ResourceViewButton key={action} action={action} {...props} />
      ))}
    </ButtonGroup>
  )
}
