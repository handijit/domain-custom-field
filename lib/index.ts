// The pure entry: the types, the Turkish texts, the rules of a field definition and of a value,
// formatting, search text, the host's value columns, import fields, export columns, print lines
// and filters. It imports neither `node:*`, `electron` nor React, so it loads in Electron's main
// process, the data process, a renderer and Node alike.
export { checkFieldDefinition } from "./shared/definition/check-definition";
export {
  BARCODE_KINDS,
  CUSTOM_FIELD_ENTITY_PATTERN,
  CUSTOM_FIELD_KEY_PATTERN,
  CUSTOM_FIELD_PREFIX,
  CUSTOM_FIELD_SCOPE_PATTERN,
  CUSTOM_FIELD_TYPES,
  customFieldScope,
  fieldKeyFromLabel,
  LIMITS as CUSTOM_FIELD_LIMITS,
  normalizeFieldInput,
} from "./shared/definition/field-rules";
export {
  CustomFieldError,
  customFieldProblemsOf,
  isCustomFieldError,
} from "./shared/errors/custom-field-error";
export {
  customFilterOperators,
  keyOfCustomFieldRef,
  readCustomFilter,
} from "./shared/filter/filter";
export {
  activeFields,
  customExportCells,
  customExportColumns,
  customFieldRef,
  customFieldSearchText,
  customImportFields,
  customPrintLines,
  readCustomCell,
  readCustomImportRow,
} from "./shared/io/field-io";
export {
  CUSTOM_SEARCH_COLUMN,
  CUSTOM_VALUES_COLUMN,
  customSearchColumnOf,
  customValueColumns,
  customValueColumnsSql,
  customValuesPatch,
} from "./shared/io/host-columns";
export { CUSTOM_FIELD_TEXTS } from "./shared/texts/custom-field.texts";
export { checkCustomValue } from "./shared/values/check-value";
export { formatCustomValue, inputTextOf } from "./shared/values/format-value";
export {
  parseCustomValues,
  serializeCustomValues,
} from "./shared/values/stored-values";
export { validateCustomValues } from "./shared/values/validate-values";

export type { CheckDefinitionOptions } from "./shared/definition/check-definition";
export type {
  CustomFieldErrorCode,
  CustomFieldRefusal,
} from "./shared/errors/custom-field-error";
export type { ImportRowResult, PrintLine } from "./shared/io/field-io";
export type { CustomValueColumns } from "./shared/io/host-columns";
export type {
  CustomFieldTextOverrides,
  CustomFieldTexts,
  ValueMessageContext,
} from "./shared/texts/custom-field.texts";
export type { ValueField } from "./shared/values/check-value";
export type {
  DisplayField,
  FormatValueOptions,
} from "./shared/values/format-value";
export type {
  ValidateValuesOptions,
  ValidateValuesResult,
} from "./shared/values/validate-values";
export type {
  BarcodeKind,
  CustomFieldChoice,
  CustomFieldConfig,
  CustomFieldDefinition,
  CustomFieldDraft,
  CustomFieldId,
  CustomFieldInput,
  CustomFieldPatch,
  CustomFieldSource,
  CustomFieldType,
  CustomFieldValue,
  CustomFieldValues,
  FieldProblem,
  FieldProblemCode,
  ValueCheck,
  ValueProblemCode,
} from "./types/field";
export type { CustomFieldFilter, CustomFilterOperator } from "./types/filter";
