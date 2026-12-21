import { resourceRegistered } from "resource-registry"
import { findResource } from "@/utils/findResource"
import type { ViewResource } from "@/ViewResource"
import type { ViewResourceContextParams } from "@/ViewResourceContext"

/**
 * Whether a resource has a view for `action`. Its own keys only: an action read
 * off a URL may be the name of a method every object has.
 */
export function hasView(
  resource: ViewResource | undefined,
  action: string | undefined
): boolean {
  return !!action && Object.hasOwn(resource?.views ?? {}, action)
}

/** What was asked and what exists, for whoever wrote the link. */
export function describeMissingView(
  { resourceId, resourceAction }: ViewResourceContextParams,
  resource: ViewResource | undefined
): string {
  if (!resource) {
    const registered = Object.keys(resourceRegistered).join(", ")
    return `Resource "${resourceId}" is not registered. Registered: ${registered || "none"}`
  }

  const available = Object.keys(resource.views ?? {}).join(", ")
  return `Resource "${resourceId ?? resource.id}" has no "${resourceAction}" view. Available: ${available || "none"}`
}

/** Why nothing can be drawn for these params, or `undefined` when a view can. */
export function findMissingView(
  params: ViewResourceContextParams
): string | undefined {
  const resource = findResource(params)

  return hasView(resource, params.resourceAction)
    ? undefined
    : describeMissingView(params, resource)
}
