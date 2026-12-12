import type { CustomFieldValue } from "./field";

/**
 * How a list is narrowed by a custom field. Which operators a type offers is
 * `customFilterOperators(type)`:
 *
 * - text and barcode: `contains` (Turkish-folded), `equals`, `empty`, `notEmpty`
 * - number, money and date: `equals`, `atLeast`, `atMost`, `between`, `empty`, `notEmpty`
 * - select: `anyOf`, `empty`, `notEmpty`
 * - multiSelect: `anyOf`, `allOf`, `empty`, `notEmpty`
 * - boolean: `isTrue`, `isFalse` (an unset value counts as no)
 */
type CustomFilterOperator =
  | "contains"
  | "equals"
  | "atLeast"
  | "atMost"
  | "between"
  | "anyOf"
  | "allOf"
  | "isTrue"
  | "isFalse"
  | "empty"
  | "notEmpty";
/**
 * One condition on one field. `value` is in the stored form (a number, kuruş, an ISO day, a
 * choice value, a list of choice values); `between` also takes `to`.
 */
type CustomFieldFilter = {
  key: string;
  operator: CustomFilterOperator;
  value?: CustomFieldValue | null;
  to?: CustomFieldValue | null;
};

export type { CustomFieldFilter, CustomFilterOperator };
