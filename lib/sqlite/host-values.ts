import type { Row } from "@handijitcom/data";
import type { Store } from "@handijitcom/data/sqlite";
import type {
  CustomFieldDefinition,
  CustomValueColumns,
  FormatValueOptions,
} from "@handijitcom/domain-custom-field";
import {
  CUSTOM_FIELD_KEY_PATTERN,
  CUSTOM_VALUES_COLUMN,
  customSearchColumnOf,
  customValuesPatch,
  parseCustomValues,
} from "@handijitcom/domain-custom-field";

import { assertIdentifier, jsonOf } from "./value-sql";

/** Options of `reindexCustomValues` and `clearCustomValues`. */
type HostValuesOptions = CustomValueColumns &
  FormatValueOptions & {
    /** Records read per page. Default 500. */
    pageSize?: number;
  };

/**
 * Every live record of the host's table, a page at a time in id order (each page read after the
 * previous one was written), so a large table never sits in memory at once.
 */
const eachRecord = (
  store: Store,
  pageSize: number,
  where: string,
  visit: (row: Row) => void
): void => {
  let after = "";
  for (;;) {
    const page = store.list({
      where: `id > ?${where === "" ? "" : ` AND ${where}`}`,
      params: [after],
      orderBy: "id",
      limit: pageSize,
    });
    for (const row of page) visit(row);
    if (page.length < pageSize) return;
    after = (page[page.length - 1] as Row).id as string;
  }
};

const namesOf = (
  caller: string,
  {
    column = CUSTOM_VALUES_COLUMN,
    searchColumn = customSearchColumnOf(column),
  }: CustomValueColumns
): { column: string; searchColumn: string } => {
  assertIdentifier(caller, "column", column);
  assertIdentifier(caller, "searchColumn", searchColumn);
  return { column, searchColumn };
};

const pageSizeOf = (caller: string, pageSize = 500): number => {
  if (!Number.isSafeInteger(pageSize) || pageSize < 1)
    throw new TypeError(
      `${caller}: pageSize must be a whole number from 1, received ${String(pageSize)}`
    );
  return pageSize;
};

/**
 * Rebuilds the custom values' search text of every live record of the host's table, through the
 * host's own record store (`createStore` of `@handijitcom/data`): a record whose text changed is
 * one write (its `version` grows, its `search` is rebuilt, the change is journaled). Run it when
 * a store write answers `reindex: true`; every node computes the same text from the synced
 * definitions, so the sync's merge sees the same value on both sides. Returns how many records
 * changed.
 */
const reindexCustomValues = (
  store: Store,
  fields: readonly CustomFieldDefinition[],
  options: HostValuesOptions = {}
): number => {
  const { column, searchColumn } = namesOf("reindexCustomValues", options);
  const pageSize = pageSizeOf("reindexCustomValues", options.pageSize);
  let changed = 0;
  eachRecord(store, pageSize, "", (row) => {
    const patch = customValuesPatch(
      fields,
      parseCustomValues(row[column] as string | null),
      { ...options, column, searchColumn }
    );
    if (patch[searchColumn] === row[searchColumn]) return;
    store.update(row.id as string, row.version as number, {
      [searchColumn]: patch[searchColumn],
    });
    changed += 1;
  });
  return changed;
};

/**
 * Clears a removed field's values (`key`) from every live record of the host's table that holds
 * one, through the host's own record store: each such record is one write of its value column
 * and search text (`version` grows, journaled, synced with the record; data contract §3.2, a
 * package never writes another's table with SQL). `fields` are the entity's remaining fields,
 * for the search text. Returns how many records changed.
 */
const clearCustomValues = (
  store: Store,
  key: string,
  fields: readonly CustomFieldDefinition[],
  options: HostValuesOptions = {}
): number => {
  const { column, searchColumn } = namesOf("clearCustomValues", options);
  const pageSize = pageSizeOf("clearCustomValues", options.pageSize);
  if (!CUSTOM_FIELD_KEY_PATTERN.test(key))
    throw new TypeError(
      `clearCustomValues: a field key must match ${String(CUSTOM_FIELD_KEY_PATTERN)}, received ${JSON.stringify(key)}`
    );
  let changed = 0;
  eachRecord(
    store,
    pageSize,
    `json_type(${jsonOf(column)}, '$.${key}') IS NOT NULL`,
    (row) => {
      const values = parseCustomValues(row[column] as string | null);
      delete values[key];
      store.update(
        row.id as string,
        row.version as number,
        customValuesPatch(fields, values, { ...options, column, searchColumn })
      );
      changed += 1;
    }
  );
  return changed;
};

export type { HostValuesOptions };
export { clearCustomValues, reindexCustomValues };
