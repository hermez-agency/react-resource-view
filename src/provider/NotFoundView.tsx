import { FC, Fragment, ReactNode, useEffect, useMemo } from "react"
import MetaResourceComponent from "@/components/MetaResource"
import {
  CurrentResourceContext,
  CurrentViewResourceContext,
} from "@/provider/ViewResourceContextProvider"
import { useNotFoundFallback } from "@/provider/useNotFoundFallback"
import type { ViewResourceContextParams } from "@/ViewResourceContext"

export interface NotFoundViewProps {
  params: ViewResourceContextParams
  /** What was asked and what exists: written to the console. */
  message: string
  decoratorComponent?: FC<{ children: ReactNode }>
}

/**
 * The page of an address that names no view, inside the layout: the menu stays,
 * and leads back to the views that exist.
 */
export function NotFoundView({
  params,
  message,
  decoratorComponent,
}: NotFoundViewProps) {
  const Decorator = decoratorComponent ?? Fragment
  const fallback = useNotFoundFallback()
  const { resourceId, resourceAction, scope } = params

  useEffect(() => console.error(message), [message])

  // The layout reads the view on screen. There is none, and no resource either:
  // a context without one, rather than no context, is what it can read.
  const context = useMemo(() => {
    const view = { resourceId, resourceAction, scope }

    return {
      ...view,
      viewResource: view,
      isLoading: false,
      error: false,
      selected: [],
      isSelected: () => false,
      setSelected: () => {},
      setFilter: () => {},
      setViewResource: () => {},
      fetchData: () => {},
    } as unknown as CurrentViewResourceContext
  }, [resourceId, resourceAction, scope])

  return (
    <CurrentResourceContext value={context}>
      <MetaResourceComponent />
      <Decorator>{fallback}</Decorator>
    </CurrentResourceContext>
  )
}
