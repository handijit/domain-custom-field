import type {
  CustomFieldDefinition,
  CustomFieldValue,
  CustomFieldValues,
} from "../../types/field";
import type { CustomFieldTexts } from "../texts/custom-field.texts";
import { CUSTOM_FIELD_TEXTS } from "../texts/custom-field.texts";
import { checkCustomValue } from "./check-value";

/** Options of `validateCustomValues`. */
type ValidateValuesOptions = {
  /**
   * The record's values before this change (its JSON column as saved). Keys no active field of
   * the record's scope covers (archived fields, other scopes, keys of a newer program) are
   * carried over unchanged, so no value is ever lost by saving through a form that does not
   * show it.
   */
  previous?: CustomFieldValues;
  /**
   * Whether another record already holds `value` for the unique field `field` (the host asks
   * its table; `customValueTaken` of the sqlite entry does it in one query). Called only for
   * non-empty values of fields with `config.unique`.
   */
  isTaken?: (field: CustomFieldDefinition, value: CustomFieldValue) => boolean;
  texts?: CustomFieldTexts;
};

/** What `validateCustomValues` found. */
type ValidateValuesResult =
  | { ok: true; values: CustomFieldValues }
  | {
      ok: false;
      /** field key → the message for the user, for every refused value. */
      errors: Record<string, string>;
      /** The values that could be read, merged as on success (for a form to keep). */
      values: CustomFieldValues;
    };

/**
 * Checks the values a form or an import gives for the active fields among `fields` (the fields
 * a record of this scope sees; archived ones are skipped) and merges them over `previous`:
 * each read value replaces the old one, an emptied value removes its key, every other key of
 * `previous` stays. On success `values` is what to write to the record's JSON column
 * (`serializeCustomValues`).
 */
const validateCustomValues = (
  fields: readonly CustomFieldDefinition[],
  input: CustomFieldValues,
  {
    previous = {},
    isTaken,
    texts = CUSTOM_FIELD_TEXTS,
  }: ValidateValuesOptions = {}
): ValidateValuesResult => {
  const values: CustomFieldValues = { ...previous };
  const errors: Record<string, string> = {};
  for (const field of fields) {
    if (field.archivedAt !== null) continue;
    const check = checkCustomValue(field, input[field.key], texts);
    if (!check.ok) {
      errors[field.key] = check.message;
      continue;
    }
    if (check.value === undefined) {
      delete values[field.key];
      continue;
    }
    if (field.config.unique && isTaken?.(field, check.value) === true) {
      errors[field.key] = texts.value.TAKEN({ label: field.label });
      continue;
    }
    values[field.key] = check.value;
  }
  return Object.keys(errors).length === 0
    ? { ok: true, values }
    : { ok: false, errors, values };
};

export type { ValidateValuesOptions, ValidateValuesResult };
export { validateCustomValues };
