import type { Format } from "@handijitcom/app-kit";
import type { Column } from "@handijitcom/app-kit/react";
import type {
  CustomFieldDefinition,
  CustomFieldTexts,
  CustomFieldValues,
} from "@handijitcom/domain-custom-field";
import {
  activeFields,
  CUSTOM_FIELD_TEXTS,
  customFieldRef,
  formatCustomValue,
} from "@handijitcom/domain-custom-field";
import type { ReactElement } from "react";

/** Options of `customFieldColumns`. */
type CustomFieldColumnsOptions<Row> = {
  /** A row's custom values (its JSON column, parsed once per row by the host). */
  valuesOf: (row: Row) => CustomFieldValues;
  /** `"*"` (default) for a list of every subtype; a scope for a list of one. */
  scope?: string;
  /** Sortable columns (`sortKey` `custom.<key>`, for `customSortSql`). Default true. */
  isSortable?: boolean;
  /**
   * The rank the custom columns give way at when the table is narrow (app-kit's `drop`);
   * default 1, before the host's own columns.
   */
  drop?: number;
  format?: Format;
  /** The words of a yes/no or an unknown choice: `useCustomFieldTexts()` in the host's screen. */
  texts?: CustomFieldTexts;
};

const WIDTH: Record<string, string> = {
  number: "minmax(96px, 120px)",
  money: "minmax(110px, 140px)",
  date: "110px",
  boolean: "88px",
  barcode: "minmax(130px, 160px)",
};

/**
 * The columns of @handijitcom/app-kit's `VirtualTable` for the fields marked "show in list", in
 * their order: key `custom.<key>`, the field's label, numbers and money aligned to the end, each
 * cell as the user reads it.
 */
const customFieldColumns = <Row,>(
  fields: readonly CustomFieldDefinition[],
  {
    valuesOf,
    scope = "*",
    isSortable = true,
    drop = 1,
    format,
    texts = CUSTOM_FIELD_TEXTS,
  }: CustomFieldColumnsOptions<Row>
): Column<Row>[] =>
  activeFields(fields, scope)
    .filter((field) => field.showInList)
    .map((field) => {
      const ref = customFieldRef(field.key);
      const isNumeric = field.type === "number" || field.type === "money";
      return {
        key: ref,
        label: field.label,
        width: WIDTH[field.type] ?? "minmax(120px, 1fr)",
        ...(isNumeric ? { align: "end" as const } : {}),
        ...(isSortable ? { sortKey: ref } : {}),
        ...(field.hint === "" ? {} : { hint: field.hint }),
        drop,
        render: (row: Row): ReactElement => (
          <span
            className={
              isNumeric
                ? "hd-custom-field-cell hd-custom-field-cell--number"
                : "hd-custom-field-cell"
            }
          >
            {formatCustomValue(field, valuesOf(row)[field.key], {
              texts,
              ...(format === undefined ? {} : { format }),
            })}
          </span>
        ),
      };
    });

export type { CustomFieldColumnsOptions };
export { customFieldColumns };
