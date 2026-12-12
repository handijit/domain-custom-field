import type { CellValue, ImportField, WriteColumn } from "@handijitcom/data";
import { searchText } from "@handijitcom/data";
import { fromNumber, toNumber } from "@handijitcom/decimal";

import type {
  CustomFieldDefinition,
  CustomFieldValues,
  ValueCheck,
} from "../../types/field";
import { CUSTOM_FIELD_PREFIX } from "../definition/field-rules";
import type { CustomFieldTexts } from "../texts/custom-field.texts";
import { CUSTOM_FIELD_TEXTS } from "../texts/custom-field.texts";
import { checkCustomValue } from "../values/check-value";
import type { FormatValueOptions } from "../values/format-value";
import { formatCustomValue } from "../values/format-value";
import { dayOfDate } from "../values/day";
import { minorDigitsOf } from "../values/money";

/**
 * The fields a record of `scope` sees, in their order: not archived, and either entity-wide or
 * of that scope. Without `scope` only the entity-wide fields; pass `"*"` for the fields of every
 * scope (a list over records of several types).
 */
const activeFields = (
  fields: readonly CustomFieldDefinition[],
  scope = ""
): CustomFieldDefinition[] =>
  fields
    .filter(
      (field) =>
        field.archivedAt === null &&
        (scope === "*" || field.scope === "" || field.scope === scope)
    )
    .sort(
      (a, b) =>
        a.position - b.position || Number(a.id > b.id) - Number(a.id < b.id)
    );

/**
 * The record's custom values as search text, for the record's search (data contract §8.1): the
 * host keeps it in a column of its table that is one of the table's `search` fields
 * (`customValuesPatch` writes it), or appends it to what it indexes. Every searchable field's value as the user
 * reads it, Turkish-folded the way @handijitcom/data folds a query, so typing "kirmizi" finds a
 * record whose colour is "Kırmızı". A barcode is also indexed as typed; a date both as
 * `31.12.2026` and `2026-12-31`.
 */
const customFieldSearchText = (
  fields: readonly CustomFieldDefinition[],
  values: CustomFieldValues,
  options: FormatValueOptions = {}
): string =>
  searchText(
    ...activeFields(fields, "*")
      .filter((field) => field.searchable && values[field.key] !== undefined)
      .flatMap((field) => {
        const shown = formatCustomValue(field, values[field.key], options);
        const raw = values[field.key];
        return field.type === "date" && typeof raw === "string"
          ? [shown, raw]
          : [shown];
      })
  );

/**
 * The name a custom field goes by among the host's own names: its import field key, its list
 * column key, its sort key and its print binding, `custom.<key>`.
 */
const customFieldRef = (key: string): string => `${CUSTOM_FIELD_PREFIX}${key}`;

/**
 * The import fields of the active fields, for the column-mapping helpers of @handijitcom/data: key
 * `custom.<key>`, the field's label (and its key) as header texts, `type` `custom:<type>`. Archived
 * fields are left out. Every field is optional here, even a required one, because an import may
 * update records that already hold the value; `readCustomImportRow` with `previous` enforces
 * the requirement.
 */
const customImportFields = (
  fields: readonly CustomFieldDefinition[],
  scope = "*"
): ImportField[] =>
  activeFields(fields, scope).map((field) => ({
    key: customFieldRef(field.key),
    label: field.label,
    type: `custom:${field.type}`,
    required: false,
    aliases: [field.key, field.key.replace(/_/g, " ")],
    ...(field.hint === "" ? {} : { hint: field.hint }),
  }));

/** The scale a number or money field stores its values at. */
const scaleOf = (field: CustomFieldDefinition): number =>
  field.type === "money" ? minorDigitsOf(field.config) : field.config.decimals;

/**
 * A spreadsheet's real number as a whole number at `scale` (`@handijitcom/decimal`'s `fromNumber`,
 * from its shortest decimal form, so 0,1 is one tenth); a number past the safe range is text the
 * value check refuses.
 */
const cellNumber = (cell: number, scale: number): number | string => {
  try {
    return fromNumber(cell, scale);
  } catch {
    return String(cell);
  }
};

/**
 * One spreadsheet cell as a value of `field`: a text, number, date or yes/no cell, read the way
 * a user writes it (`1.234,56 TL`, `31.12.2026`, a choice's label, `a; b`, `evet`). A number cell
 * of a number or money field is a real number (Excel's way: 12,5 cm, 1.234,56 TL) and becomes
 * the whole number at the field's scale; a date cell becomes its day. An empty cell is an empty
 * value.
 */
const readCustomCell = (
  field: CustomFieldDefinition,
  cell: CellValue,
  texts: CustomFieldTexts = CUSTOM_FIELD_TEXTS
): ValueCheck => {
  let raw: unknown = cell;
  if (cell instanceof Date) {
    raw = field.type === "date" ? (dayOfDate(cell) ?? "?") : String(cell);
  } else if (typeof cell === "number") {
    if (field.type === "money" || field.type === "number")
      raw = cellNumber(cell, scaleOf(field));
    else if (field.type === "boolean") raw = cell;
    else if (field.type === "barcode" && Number.isSafeInteger(cell)) raw = cell;
    else raw = String(cell);
  } else if (typeof cell === "boolean" && field.type !== "boolean") {
    raw = cell ? texts.yes : texts.no;
  }
  return checkCustomValue({ ...field, required: false }, raw, texts);
};

/** What `readCustomImportRow` read from a row. */
type ImportRowResult = {
  /** The row's values merged over `previous` (an emptied cell removes the value). */
  values: CustomFieldValues;
  /** field key → the message for the user, for every refused cell and missing required value. */
  errors: Record<string, string>;
};

/**
 * The custom values of one imported row. `row` maps import field keys (`custom.<key>`) to cells;
 * a field without a mapped column keeps its value from `previous` (the record being updated). A
 * required field must end up with a value, from the row or from `previous`.
 */
const readCustomImportRow = (
  fields: readonly CustomFieldDefinition[],
  row: Readonly<Record<string, CellValue>>,
  {
    previous = {},
    texts = CUSTOM_FIELD_TEXTS,
  }: { previous?: CustomFieldValues; texts?: CustomFieldTexts } = {}
): ImportRowResult => {
  const values: CustomFieldValues = { ...previous };
  const errors: Record<string, string> = {};
  for (const field of activeFields(fields, "*")) {
    const importKey = customFieldRef(field.key);
    if (Object.hasOwn(row, importKey)) {
      const check = readCustomCell(field, row[importKey] ?? null, texts);
      if (!check.ok) {
        errors[field.key] = check.message;
        continue;
      }
      if (check.value === undefined) delete values[field.key];
      else values[field.key] = check.value;
    }
    if (field.required && values[field.key] === undefined) {
      errors[field.key] = texts.value.REQUIRED({ label: field.label });
    }
  }
  return { values, errors };
};

/** The export column kind of a number or money field: by the places its values have. */
const numberKind = (places: number): WriteColumn["kind"] =>
  places === 0 ? "integer" : "number";

/**
 * The export columns of the fields marked for export, in their order, for @handijitcom/data's
 * `writeXlsx` and `writeCsv`: a money column of a two-place currency and a date column typed as
 * such, other numbers a number (an integer at 0 places), everything else text (a barcode keeps
 * its leading zeros).
 */
const customExportColumns = (
  fields: readonly CustomFieldDefinition[],
  scope = "*"
): WriteColumn[] =>
  activeFields(fields, scope)
    .filter((field) => field.showInExport)
    .map((field) => ({
      header: field.label,
      kind:
        field.type === "number"
          ? numberKind(field.config.decimals)
          : field.type === "money"
            ? minorDigitsOf(field.config) === 2
              ? "money"
              : numberKind(minorDigitsOf(field.config))
            : field.type === "date"
              ? "date"
              : "text",
    }));

/**
 * The cells of `customExportColumns`, in the same order, for one record: a number and money as
 * the real number they stand for (`@handijitcom/decimal`'s `toNumber`: 12,5; 1.234,56 in the
 * field's currency), a date as a UTC midnight `Date`, everything else as the user reads it. An
 * unset or unreadable value is an empty cell (a yes/no field's unset value is "Hayır").
 */
const customExportCells = (
  fields: readonly CustomFieldDefinition[],
  values: CustomFieldValues,
  { scope = "*", ...options }: FormatValueOptions & { scope?: string } = {}
): CellValue[] =>
  activeFields(fields, scope)
    .filter((field) => field.showInExport)
    .map((field) => {
      const check = checkCustomValue(
        { ...field, required: false },
        values[field.key],
        options.texts
      );
      if (!check.ok) return null;
      if (check.value === undefined)
        return field.type === "boolean"
          ? formatCustomValue(field, undefined, options)
          : null;
      switch (field.type) {
        case "number":
        case "money":
          return toNumber(check.value as number, scaleOf(field));
        case "date":
          return new Date(`${check.value as string}T00:00:00Z`);
        default:
          return formatCustomValue(field, check.value, options);
      }
    });

/** One line of a printout or a label. */
type PrintLine = { key: string; label: string; text: string };

/**
 * The lines a printout or a label shows for a record: the fields marked for print that hold a
 * value, in their order, each as the user reads it. A print template binds them by key
 * (`custom.<key>`) or lists them under the record's own lines.
 */
const customPrintLines = (
  fields: readonly CustomFieldDefinition[],
  values: CustomFieldValues,
  { scope = "*", ...options }: FormatValueOptions & { scope?: string } = {}
): PrintLine[] =>
  activeFields(fields, scope)
    .filter(
      (field) =>
        field.showInPrint &&
        values[field.key] !== undefined &&
        values[field.key] !== null
    )
    .map((field) => ({
      key: customFieldRef(field.key),
      label: field.label,
      text: formatCustomValue(field, values[field.key], options),
    }))
    .filter((line) => line.text !== "");

export type { ImportRowResult, PrintLine };
export {
  activeFields,
  customExportCells,
  customExportColumns,
  customFieldSearchText,
  customImportFields,
  customFieldRef,
  customPrintLines,
  readCustomCell,
  readCustomImportRow,
};
