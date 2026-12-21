import ListPagination from "@/views/list/component/ListPagination"
import { ListComponentPropsInterface } from "@/ViewResource"
import useCurrentViewResourceContext from "@/provider/useCurrentViewResourceContext"
import { rowKey } from "@/views/list/component/rowKey"
import { Trans } from "react-mini-i18n"
import ListResourceViewButton from "@/action/ListResourceViewButton"
import { DefaultRowComponent } from "@/views/list/component/DefaultRowComponent"
import { ScrollArea } from "@/ui/scroll-area"
import { InlineChildView } from "@/components/ChildViewResourceDialog"
import { SelectRowCheckbox } from "@/views/list/selection/SelectRowCheckbox"

export function ListItem({ rows = [] }: ListComponentPropsInterface) {
  const currentResource = useCurrentViewResourceContext()

  if (!rows.length) {
    return (
      <p className="rounded-2xl border border-border px-4 py-10 text-center text-sm text-muted-foreground">
        <Trans>No data yet</Trans>
      </p>
    )
  }

  return (
    <div className="w-full">
      {/* A maximum height rather than a fixed one: a handful of records stays
          compact — the pager below it never falls off a small screen — and a
          long page scrolls inside its own frame. */}
      <ScrollArea
        className="rounded-2xl border border-border"
        viewportClassName="max-h-[26rem]"
      >
        <ul className="divide-y divide-border">
          {rows.map((row, index) => (
            <li key={rowKey(row, index, currentResource?.resource)}>
              {/* Side by side as long as the record keeps `basis-48` beside its
                  actions; on a line of their own under it otherwise — the
                  buttons used to be drawn over the title on a phone. */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 transition-colors hover:bg-muted/40">
                <div className="flex min-w-0 flex-1 basis-48 items-center gap-4">
                  <SelectRowCheckbox row={row} />
                  <div className="min-w-0 flex-1">
                    <DefaultRowComponent row={row} />
                  </div>
                </div>
                <div className="max-w-full min-w-0">
                  {row.pending !== "create" && (
                    <ListResourceViewButton data={row.data} wrap />
                  )}
                </div>
              </div>
              <InlineChildView row={row} />
            </li>
          ))}
        </ul>
      </ScrollArea>
      <div className="mt-3">
        <ListPagination />
      </div>
    </div>
  )
}
