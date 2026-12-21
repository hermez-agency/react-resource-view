import { translate, useTranslationContext } from "react-mini-i18n"
import { derivedTitle } from "@/definition/validateDefinition"

/**
 * A view's title in the language of the dictionary.
 *
 * A title the application wrote is a key of its own, and so is a derived one
 * the dictionary holds in full ("Create — Tasks"). Any other derived title is
 * put together again in that language: the sentence, then the resource's name.
 */
export function translateViewTitle(
  title: string,
  action: string,
  resourceName: string
): string {
  const translated = translate(title)
  if (translated !== title || title !== derivedTitle(action, resourceName)) {
    return translated
  }

  const name = translate(resourceName)
  switch (action) {
    case "create":
      return translate("Create — {{name}}", { name })
    case "update":
      return translate("Edit — {{name}}", { name })
    case "delete":
      return translate("Delete — {{name}}", { name })
    default:
      return translated
  }
}

/** {@link translateViewTitle}, drawn again once the dictionary has loaded. */
export function useViewTitle(
  title: string | undefined,
  action: string,
  resourceName: string | undefined
): string | undefined {
  useTranslationContext()

  return title && translateViewTitle(title, action, resourceName ?? "")
}
