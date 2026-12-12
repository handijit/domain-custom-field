import { createFormat } from "@handijitcom/app-kit";
import type { Format } from "@handijitcom/app-kit";
import type { Kurus } from "@handijitcom/decimal";

import type { CustomFieldDraft } from "../../types/field";
import type { CustomFieldTexts } from "../texts/custom-field.texts";
import { CUSTOM_FIELD_TEXTS } from "../texts/custom-field.texts";
import { checkCustomValue } from "./check-value";
import { currencyOf } from "./money";

/** The parts of a field a value is shown with. */
type DisplayField = Pick<CustomFieldDraft, "label" | "type" | "config">;

/** Options of `formatCustomValue`. */
type FormatValueOptions = {
  /** The program's formatters (`createFormat` of @handijitcom/app-kit); default Turkish. */
  format?: Format;
  texts?: CustomFieldTexts;
};

const DEFAULT_FORMAT = createFormat();

/**
 * A stored value as the user reads it in a list, a detail pane, a printout or an export's text
 * column: `12,5 cm`, `1.234,56 TL`, `50,00 USD`, `31.12.2026`, a choice's label, `Kırmızı, Mavi`, `Evet` or
 * `Hayır`. An empty value is `""` (a yes/no field's is `Hayır`). A value that does not fit its
 * field (a damaged file, a changed field) is shown as it is rather than hidden or thrown on; a
 * choice the field no longer has keeps its stored value, marked.
 */
const formatCustomValue = (
  field: DisplayField,
  value: unknown,
  {
    format = DEFAULT_FORMAT,
    texts = CUSTOM_FIELD_TEXTS,
  }: FormatValueOptions = {}
): string => {
  const check = checkCustomValue({ ...field, required: false }, value, texts);
  if (!check.ok) {
    if (field.type === "select" && typeof value === "string")
      return texts.unknownChoice(value);
    if (field.type === "multiSelect" && Array.isArray(value)) {
      return value
        .map((item) => {
          const choice = field.config.choices.find((c) => c.value === item);
          return choice === undefined
            ? texts.unknownChoice(String(item))
            : choice.label;
        })
        .join(texts.listSeparator);
    }
    return typeof value === "object" ? JSON.stringify(value) : String(value);
  }
  const stored = check.value;
  if (stored === undefined) return field.type === "boolean" ? texts.no : "";
  switch (field.type) {
    case "number": {
      const text = format.formatScaled(stored as number, field.config.decimals);
      return field.config.unit === "" ? text : `${text} ${field.config.unit}`;
    }
    case "money":
      return format.formatMoney(stored as Kurus, currencyOf(field.config));
    case "date":
      return format.formatDay(stored as string);
    case "select":
    case "multiSelect": {
      const picked = Array.isArray(stored) ? stored : [stored as string];
      return picked
        .map(
          (item) =>
            (
              field.config.choices.find((choice) => choice.value === item) as {
                label: string;
              }
            ).label
        )
        .join(texts.listSeparator);
    }
    case "boolean":
      return texts.yes;
    default:
      return stored as string;
  }
};

/**
 * The text an input starts from for a stored value: a number and money as a Turkish user types
 * them (`1.250,5`, `1.234,56`, at the field's scale; the readers take exactly that back), a day as `YYYY-MM-DD` (the
 * date input's own format), text as it is. A string in a number, money or date field is taken
 * as text being typed and returned as it is, so a form can hold what the user typed until it
 * reads.
 */
const inputTextOf = (field: DisplayField, value: unknown): string => {
  if (value === undefined || value === null) return "";
  if (typeof value === "string") return value;
  if (field.type === "number" && Number.isSafeInteger(value))
    return DEFAULT_FORMAT.formatScaled(value as number, field.config.decimals);
  if (field.type === "money" && Number.isSafeInteger(value))
    return DEFAULT_FORMAT.formatKurus(value as Kurus, currencyOf(field.config));
  return String(value);
};

export type { DisplayField, FormatValueOptions };
export { formatCustomValue, inputTextOf };
