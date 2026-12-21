import { ReactNode } from "react"
import { Trans } from "react-mini-i18n"
import { useScopeContext } from "@/scope/Scope"
import { useResourceViewConfiguration } from "@/provider/ResourceViewConfigurationContext"

export function PageNotFound() {
  return (
    <div role="alert" className="flex flex-col items-center gap-2 p-10 text-center">
      <p className="text-lg font-medium text-foreground">
        <Trans>Page not found</Trans>
      </p>
      <p className="text-sm text-muted-foreground">
        <Trans>This address does not match any page.</Trans>
      </p>
    </div>
  )
}

/**
 * What is drawn when the address names no view: the scope's
 * `notFoundFallback`, then the configuration's, then "Page not found".
 */
export function useNotFoundFallback(): ReactNode {
  const scope = useScopeContext()?.scope
  const configuration = useResourceViewConfiguration()

  return (
    scope?.notFoundFallback ?? configuration?.notFoundFallback ?? <PageNotFound />
  )
}
