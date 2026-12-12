import type {
  CustomFieldDraft,
  CustomFieldType,
  CustomFieldValue,
} from "../../types/field";
import type {
  CustomFieldFilter,
  CustomFilterOperator,
} from "../../types/filter";
import {
  CUSTOM_FIELD_KEY_PATTERN,
  CUSTOM_FIELD_PREFIX,
} from "../definition/field-rules";
import { checkCustomValue } from "../values/check-value";

const OPERATORS: Record<CustomFieldType, readonly CustomFilterOperator[]> = {
  text: ["contains", "equals", "empty", "notEmpty"],
  barcode: ["contains", "equals", "empty", "notEmpty"],
  number: ["equals", "atLeast", "atMost", "between", "empty", "notEmpty"],
  money: ["equals", "atLeast", "atMost", "between", "empty", "notEmpty"],
  date: ["equals", "atLeast", "atMost", "between", "empty", "notEmpty"],
  select: ["anyOf", "empty", "notEmpty"],
  multiSelect: ["anyOf", "allOf", "empty", "notEmpty"],
  boolean: ["isTrue", "isFalse"],
};

/** The operators a field of `type` offers, the first being the one a new filter row starts with. */
const customFilterOperators = (
  type: CustomFieldType
): readonly CustomFilterOperator[] => OPERATORS[type] ?? [];

/** Operators that need no value. */
const VALUELESS = new Set<CustomFilterOperator>([
  "empty",
  "notEmpty",
  "isTrue",
  "isFalse",
]);

/**
 * `filter` with its values read for `field` (`"1.250"` → 1250, a label → its choice value), or
 * null when it cannot apply: an operator the type does not offer, or a missing or unreadable
 * value. A list skips a null filter rather than showing nothing; the filter row shows it as
 * incomplete.
 */
const readCustomFilter = (
  field: Pick<CustomFieldDraft, "key" | "label" | "type" | "config">,
  filter: CustomFieldFilter
): CustomFieldFilter | null => {
  if (filter.key !== field.key) return null;
  if (!customFilterOperators(field.type).includes(filter.operator)) return null;
  if (VALUELESS.has(filter.operator))
    return { key: field.key, operator: filter.operator };
  // A filter value is read like a stored value, without the field's range or length limits:
  // "at least 0" must work on a field whose values start at 1.
  const loose = {
    label: field.label,
    type: field.type,
    required: true,
    config: {
      ...field.config,
      min: null,
      max: null,
      minDate: null,
      maxDate: null,
      maxLength: Number.MAX_SAFE_INTEGER,
      // `contains` takes any part of a barcode.
      barcode: "any" as const,
    },
  };
  const read = (raw: unknown): CustomFieldFilter["value"] => {
    const check = checkCustomValue(
      field.type === "select" && filter.operator === "anyOf"
        ? { ...loose, type: "multiSelect" }
        : loose,
      raw
    );
    // `required` above: an empty value is refused, so a read value is never undefined.
    return check.ok ? (check.value as CustomFieldValue) : null;
  };
  const value = read(filter.value);
  if (value === null) return null;
  if (filter.operator !== "between")
    return { key: field.key, operator: filter.operator, value };
  const to = read(filter.to);
  return to === null
    ? null
    : { key: field.key, operator: "between", value, to };
};

/** The field key of a custom field's ref (`custom.renk` → `renk`), or null for any other name. */
const keyOfCustomFieldRef = (ref: string): string | null => {
  if (!ref.startsWith(CUSTOM_FIELD_PREFIX)) return null;
  const key = ref.slice(CUSTOM_FIELD_PREFIX.length);
  return CUSTOM_FIELD_KEY_PATTERN.test(key) ? key : null;
};

export { customFilterOperators, keyOfCustomFieldRef, readCustomFilter };
