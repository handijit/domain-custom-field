import { searchText } from "@handijitcom/data";
import type {
  CustomFieldDefinition,
  CustomFieldFilter,
} from "@handijitcom/domain-custom-field";
import {
  CUSTOM_FIELD_KEY_PATTERN,
  readCustomFilter,
} from "@handijitcom/domain-custom-field";

import type { SqlConnection, SqlValue } from "@handijitcom/data/sqlite";

/** A piece of SQL and the values its `?` placeholders bind, in order. */
type SqlFragment = { sql: string; params: SqlValue[] };

/** A connection that can take a JavaScript function (node:sqlite's `DatabaseSync.function`). */
type SqliteFunctionHost = {
  function(
    name: string,
    options: { deterministic?: boolean; varargs?: boolean },
    fn: (...args: SqlValue[]) => SqlValue
  ): void;
};

/** The JSON column of the host's table that holds the values (`custom_json`, or `p.custom_json` with an alias). */
type ValueColumn = { column: string };

/** The SQL function `registerCustomFieldFunctions` adds: Turkish-folded text. */
const FOLD_FUNCTION = "customfield_fold";

const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)?$/;

const assertIdentifier = (
  caller: string,
  what: string,
  value: string
): void => {
  if (!IDENTIFIER.test(value)) {
    throw new TypeError(
      `${caller}: ${what} must be an SQL identifier (letters, digits and _, optionally table.column), received ${JSON.stringify(value)}`
    );
  }
};

const assertKey = (caller: string, key: string): void => {
  if (!CUSTOM_FIELD_KEY_PATTERN.test(key)) {
    throw new TypeError(
      `${caller}: a field key must match ${String(CUSTOM_FIELD_KEY_PATTERN)}, received ${JSON.stringify(key)}`
    );
  }
};

const path = (key: string): string => `'$.${key}'`;

/**
 * The host's JSON column as SQLite's JSON functions read it: the column, or null when its text is
 * not JSON. SQLite raises "malformed JSON" on a damaged value (a hand edit, a bad sync) and
 * would fail the whole list query for one record; a damaged record reads as one without values,
 * as `parseCustomValues` reads it.
 */
const jsonOf = (column: string): string =>
  `(CASE WHEN json_valid(${column}) THEN ${column} END)`;

/**
 * The SQL expression of a field's value in the host's JSON column:
 * `json_extract((CASE WHEN json_valid(custom_json) THEN custom_json END), '$.renk')`, null for a
 * record whose column is not JSON. Both names are checked (a key is a plain identifier by
 * construction), so the expression is safe to put in a query as it is.
 */
const customValueSql = (key: string, { column }: ValueColumn): string => {
  assertIdentifier("customValueSql", "column", column);
  assertKey("customValueSql", key);
  return `json_extract(${jsonOf(column)}, ${path(key)})`;
};

const placeholders = (count: number): string =>
  Array.from({ length: count }, () => "?").join(", ");

/**
 * The SQL condition of one filter, for the `WHERE` of the host's list query, or null when the
 * filter cannot apply (`readCustomFilter`): the list then ignores it. `contains` and a text
 * field's `equals` compare Turkish-folded text and need `registerCustomFieldFunctions` on the
 * connection; every other operator is plain SQLite JSON.
 */
const customFilterSql = (
  field: CustomFieldDefinition,
  filter: CustomFieldFilter,
  { column }: ValueColumn
): SqlFragment | null => {
  const read = readCustomFilter(field, filter);
  if (read === null) return null;
  const expr = customValueSql(field.key, { column });
  const value = read.value as SqlValue | string[] | boolean;
  switch (read.operator) {
    case "contains":
      return {
        sql: `instr(${FOLD_FUNCTION}(${expr}), ?) > 0`,
        params: [searchText(value as string)],
      };
    case "equals":
      return field.type === "text"
        ? {
            sql: `${FOLD_FUNCTION}(${expr}) = ?`,
            params: [searchText(value as string)],
          }
        : { sql: `${expr} = ?`, params: [value as SqlValue] };
    case "atLeast":
      return { sql: `${expr} >= ?`, params: [value as SqlValue] };
    case "atMost":
      return { sql: `${expr} <= ?`, params: [value as SqlValue] };
    case "between": {
      const ends = [value, read.to] as (number | string)[];
      ends.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
      return { sql: `${expr} BETWEEN ? AND ?`, params: ends };
    }
    case "anyOf": {
      const picked = value as string[];
      return field.type === "select"
        ? { sql: `${expr} IN (${placeholders(picked.length)})`, params: picked }
        : {
            sql: `EXISTS (SELECT 1 FROM json_each(${jsonOf(column)}, ${path(field.key)}) WHERE value IN (${placeholders(picked.length)}))`,
            params: picked,
          };
    }
    case "allOf": {
      const picked = value as string[];
      return {
        sql: `(SELECT COUNT(DISTINCT value) FROM json_each(${jsonOf(column)}, ${path(field.key)}) WHERE value IN (${placeholders(picked.length)})) = ?`,
        params: [...picked, picked.length],
      };
    }
    case "isTrue":
      return { sql: `${expr} = 1`, params: [] };
    case "isFalse":
      return { sql: `COALESCE(${expr}, 0) = 0`, params: [] };
    case "empty":
      return { sql: emptySql(field, column, expr), params: [] };
    default:
      return { sql: `NOT ${emptySql(field, column, expr)}`, params: [] };
  }
};

const emptySql = (
  field: CustomFieldDefinition,
  column: string,
  expr: string
): string =>
  field.type === "multiSelect"
    ? `(COALESCE(json_array_length(${jsonOf(column)}, ${path(field.key)}), 0) = 0)`
    : `(${expr} IS NULL OR ${expr} = '')`;

/**
 * The `ORDER BY` term of a field, for a list sorted by a custom column: empty values last in
 * both directions, text Turkish-folded (needs `registerCustomFieldFunctions`), a yes/no field
 * with unset as no.
 */
const customSortSql = (
  field: CustomFieldDefinition,
  { column, direction = "asc" }: ValueColumn & { direction?: "asc" | "desc" }
): string => {
  const expr = customValueSql(field.key, { column });
  const order = direction === "desc" ? "DESC" : "ASC";
  if (field.type === "boolean") return `COALESCE(${expr}, 0) ${order}`;
  const key =
    field.type === "text" || field.type === "select"
      ? `${FOLD_FUNCTION}(${expr})`
      : expr;
  return `${expr} IS NULL, ${key} ${order}`;
};

/**
 * Adds `customfield_fold(text)` to a connection: text folded as @handijitcom/data folds search text
 * (Turkish letters to ASCII, lower case, punctuation as spaces), null for null. Call it once
 * per connection, before a query uses `contains`, a text `equals`, a text sort or a text
 * field's `customValueTaken`.
 */
const registerCustomFieldFunctions = (db: SqliteFunctionHost): void => {
  db.function(FOLD_FUNCTION, { deterministic: true }, (value) =>
    value === null
      ? null
      : searchText(typeof value === "string" ? value : String(value))
  );
};

/** Options of `customValueTaken`. */
type ValueTakenOptions = ValueColumn & {
  /** The host's table. */
  table: string;
  /** The unique field (a text or barcode field with `config.unique`). */
  field: Pick<CustomFieldDefinition, "key" | "type">;
  value: SqlValue;
  /** The table's key column. Default `id`. */
  idColumn?: string;
  /** The record being saved, which may hold the value itself. */
  exceptId?: string | null;
  /** A further condition of the host's own, with its values. */
  where?: SqlFragment;
};

/**
 * Whether another record of the host's table already holds `value` for the unique `field`: the
 * `isTaken` of `validateCustomValues`, in one query. A text field compares Turkish-folded text
 * (`Çiçek` and `cicek` are the same value, as the list's `equals` filter reads them; needs
 * `registerCustomFieldFunctions`), a barcode the exact code. Only live records count, always: a
 * unique value is unique among live records (data contract §9.1), so the host's table has the
 * contract's `deleted_at` column.
 */
const customValueTaken = (
  db: SqlConnection,
  {
    table,
    column,
    field,
    value,
    idColumn = "id",
    exceptId = null,
    where,
  }: ValueTakenOptions
): boolean => {
  assertIdentifier("customValueTaken", "table", table);
  assertIdentifier("customValueTaken", "idColumn", idColumn);
  const expr = customValueSql(field.key, { column });
  const isText = field.type === "text";
  const conditions = [
    isText ? `${FOLD_FUNCTION}(${expr}) = ?` : `${expr} = ?`,
    `${idColumn} IS NOT ?`,
    "deleted_at IS NULL",
    ...(where === undefined ? [] : [`(${where.sql})`]),
  ];
  return (
    db
      .prepare(
        `SELECT 1 AS found FROM ${table} WHERE ${conditions.join(" AND ")} LIMIT 1`
      )
      .get(
        isText && typeof value === "string" ? searchText(value) : value,
        exceptId,
        ...(where?.params ?? [])
      ) !== undefined
  );
};

export type { SqlFragment, SqliteFunctionHost, ValueColumn, ValueTakenOptions };
export {
  assertIdentifier,
  customFilterSql,
  customSortSql,
  customValueSql,
  customValueTaken,
  jsonOf,
  registerCustomFieldFunctions,
};
