import { createTextsContext } from "@handijitcom/app-kit/react";
import type { TextsProviderProps } from "@handijitcom/app-kit/react";
import { CUSTOM_FIELD_TEXTS } from "@handijitcom/domain-custom-field";
import type { CustomFieldTexts } from "@handijitcom/domain-custom-field";

// The one text pattern of every package (app-kit's `createTextsContext`): a provider lays a
// program's words over the provider above it, and the screens read them with
// `useCustomFieldTexts`.
const { TextsProvider, useTexts } = createTextsContext(CUSTOM_FIELD_TEXTS, {
  name: "CustomFieldTexts",
});

/** Props of `CustomFieldTextsProvider`: the words to replace (`texts`) and the screens below it. */
type CustomFieldTextsProviderProps = TextsProviderProps<CustomFieldTexts>;

/** Gives every custom field screen below it the program's texts, over those of a provider above. */
const CustomFieldTextsProvider = TextsProvider;

/** The texts of the nearest `CustomFieldTextsProvider`, or the defaults. */
const useCustomFieldTexts = (): CustomFieldTexts => useTexts();

export type { CustomFieldTextsProviderProps };
export { CustomFieldTextsProvider, useCustomFieldTexts };
