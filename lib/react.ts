// The renderer entry: the field editor, the record form's inputs, the detail pane, the list's
// columns and the filter rows, on @handijitcom/ui and app-kit's react entry. Import
// `@handijitcom/domain-custom-field/styles.css` after ui's and app-kit's stylesheets.
export { CustomFieldEditor } from "./react/editor/custom-field-editor";
export { customFieldColumns } from "./react/fields/custom-field-columns";
export { CustomFieldDetails } from "./react/fields/custom-field-details";
export { CustomFieldInputs } from "./react/fields/custom-field-inputs";
export { CustomFieldFilters } from "./react/filters/custom-field-filters";
export {
  CustomFieldTextsProvider,
  useCustomFieldTexts,
} from "./react/texts-context";

export type { CustomFieldEditorProps } from "./react/editor/custom-field-editor";
export type {
  FieldOutput,
  SaveAnswer,
  ScopeOption,
} from "./react/editor/field-dialog";
export type { CustomFieldColumnsOptions } from "./react/fields/custom-field-columns";
export type { CustomFieldDetailsProps } from "./react/fields/custom-field-details";
export type { CustomFieldInputsProps } from "./react/fields/custom-field-inputs";
export type { CustomFieldFiltersProps } from "./react/filters/custom-field-filters";
export type { CustomFieldTextsProviderProps } from "./react/texts-context";
