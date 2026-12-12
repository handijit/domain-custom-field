import type { CustomFieldValues } from "../../types/field";

/**
 * A record's JSON column as an object. Empty, malformed or non-object text (a hand-edited or
 * damaged file) reads as no values instead of throwing: a list must still open.
 */
const parseCustomValues = (
  json: string | null | undefined
): CustomFieldValues => {
  if (json === null || json === undefined || json === "") return {};
  try {
    const parsed: unknown = JSON.parse(json);
    return typeof parsed === "object" &&
      parsed !== null &&
      !Array.isArray(parsed)
      ? (parsed as CustomFieldValues)
      : {};
  } catch {
    return {};
  }
};

/**
 * Values as the record's JSON column keeps them: keys sorted, so the same values always make the
 * same text (a change log or a sync compares texts), and `undefined` dropped.
 */
const serializeCustomValues = (values: CustomFieldValues): string => {
  const sorted: CustomFieldValues = {};
  for (const key of Object.keys(values).sort()) {
    if (values[key] !== undefined) sorted[key] = values[key];
  }
  return JSON.stringify(sorted);
};

export { parseCustomValues, serializeCustomValues };
