import type { ColumnSpec } from "@handijitcom/data";

import type {
  CustomFieldDefinition,
  CustomFieldValues,
} from "../../types/field";
import { serializeCustomValues } from "../values/stored-values";
import type { FormatValueOptions } from "../values/format-value";
import { customFieldSearchText } from "./field-io";

/** Where a host table keeps its records' custom values. */
type CustomValueColumns = {
  /** The JSON column of the values. Default `custom_json` (`CUSTOM_VALUES_COLUMN`). */
  column?: string;
  /**
   * The text column of their search text, one of the table's `search` fields, so the record's
   * `search` holds the searchable values (ORTAK §6). Default `custom_search`
   * (`CUSTOM_SEARCH_COLUMN`); for another `column`, its name without `_json` and with `_search`.
   */
  searchColumn?: string;
};

/** The default JSON column of a host table's custom values (ORTAK §2: `<name>_json`). */
const CUSTOM_VALUES_COLUMN = "custom_json";

/** The default text column of their search text. */
const CUSTOM_SEARCH_COLUMN = "custom_search";

/** The search column that goes with `column`: `custom_json` → `custom_search`, `extra` → `extra_search`. */
const customSearchColumnOf = (column: string): string =>
  `${column.replace(/_json$/, "")}_search`;

const COLUMN_NAME = /^[a-z][a-z0-9_]{0,62}$/;

const namesOf = (
  caller: string,
  {
    column = CUSTOM_VALUES_COLUMN,
    searchColumn = customSearchColumnOf(column),
  }: CustomValueColumns
): { column: string; searchColumn: string } => {
  for (const name of [column, searchColumn]) {
    if (!COLUMN_NAME.test(name))
      throw new TypeError(
        `${caller}: a column name is lower-case snake_case, received ${JSON.stringify(name)}`
      );
  }
  return { column, searchColumn };
};

/**
 * The two columns a host table adds to its `@handijitcom/data` declaration (`defineTable`) for its
 * records' custom values: the JSON column and its search text. Add the search column to the
 * table's `search` fields:
 *
 * `columns: { …, ...customValueColumns() }, search: ["name", "custom_search"]`.
 *
 * The values are part of the record (data contract, OA6): a change is a write of the record,
 * moves its `version` and travels with it; they are never synced on their own.
 */
const customValueColumns = (
  names: CustomValueColumns = {}
): Record<string, ColumnSpec> => {
  const { column, searchColumn } = namesOf("customValueColumns", names);
  return {
    [column]: { type: "json", specName: "ozel_alanlar" },
    [searchColumn]: { type: "text" },
  };
};

/**
 * The DDL of the same two columns, for the host's `CREATE TABLE`:
 * `custom_json TEXT NOT NULL DEFAULT '{}', custom_search TEXT NOT NULL DEFAULT ''`.
 */
const customValueColumnsSql = (names: CustomValueColumns = {}): string => {
  const { column, searchColumn } = namesOf("customValueColumnsSql", names);
  return `${column} TEXT NOT NULL DEFAULT '{}', ${searchColumn} TEXT NOT NULL DEFAULT ''`;
};

/**
 * What the host writes to its record for these values, through its own record store
 * (`store.insert` or `store.update(id, version, patch)` of `@handijitcom/data`): the JSON column
 * (`serializeCustomValues`) and the search text (`customFieldSearchText`). The store moves the
 * record's `version`, rebuilds its `search` and journals the change.
 */
const customValuesPatch = (
  fields: readonly CustomFieldDefinition[],
  values: CustomFieldValues,
  {
    column,
    searchColumn,
    ...options
  }: CustomValueColumns & FormatValueOptions = {}
): Record<string, string> => {
  const names = namesOf("customValuesPatch", {
    ...(column === undefined ? {} : { column }),
    ...(searchColumn === undefined ? {} : { searchColumn }),
  });
  return {
    [names.column]: serializeCustomValues(values),
    [names.searchColumn]: customFieldSearchText(fields, values, options),
  };
};

export type { CustomValueColumns };
export {
  CUSTOM_SEARCH_COLUMN,
  CUSTOM_VALUES_COLUMN,
  customSearchColumnOf,
  customValueColumns,
  customValueColumnsSql,
  customValuesPatch,
};
