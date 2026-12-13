import {
  COMMON_COLUMNS_SQL,
  migrateModule,
  moduleSchemaVersion,
} from "@handijitcom/data/sqlite";
import type { SqlConnection, Transaction } from "@handijitcom/data/sqlite";

import { CUSTOM_FIELD_TABLES } from "./tables";

/**
 * Version 1 of the module's tables (data contract 1.1; declared in `CUSTOM_FIELD_TABLES`).
 * `customfield_definition` is a main table: a UUIDv7 `id`, `version`, ISO 8601 `created_at` and
 * `updated_at`, and `deleted_at` for a soft delete. `archived_at` is the business state that
 * hides a field and keeps the values records hold; a removed field is soft-deleted. `field_key`
 * is its own folded key column (data contract §8.4, C0 OA3): a key is folded to lower-case ASCII
 * before it is saved, so the folded form and the key are one text, and a CHECK keeps any other
 * form (`Renk`, `renk kodu`) out of the file, whoever writes the row. SQLite's `length()` and
 * `GLOB` stop at an embedded NUL and a BLOB is never equal to a TEXT, so the CHECK also wants a
 * TEXT with no NUL in it (`instr`, which reads the whole text in every file encoding: UTF-8,
 * UTF-16le and UTF-16be): `re\0NK` or the bytes of `renk` cannot sit beside `renk` either.
 * The live unique index holds a key once per entity and scope, case-insensitively, whoever
 * writes the row. Two rules span scopes and only the store keeps them (`checkFieldDefinition`):
 * an entity-wide key is taken in every scope of its entity, and one key keeps one type in all
 * of them. A row that bypasses the store (a sync's apply, a hand edit) can break them; the
 * entity-wide field and the scoped one then both read and write `custom.<key>` of a record of
 * that scope.
 * `config` is the type's settings as JSON. Values never live here but in a JSON column of the
 * host's own table (`product_product.custom_json`), so a record and its values are written, synced, backed
 * up and restored together. Step 1 of the module (1.0.0); every later change is a new step (ORTAK §8).
 */
const CUSTOM_FIELD_SCHEMA_SQL = `
CREATE TABLE customfield_definition (
  ${COMMON_COLUMNS_SQL},
  entity TEXT NOT NULL,
  scope TEXT NOT NULL DEFAULT '',
  field_key TEXT NOT NULL CHECK (
    typeof(field_key) = 'text'
    AND instr(field_key, char(0)) = 0
    AND length(field_key) BETWEEN 1 AND 40
    AND field_key GLOB '[a-z]*'
    AND field_key NOT GLOB '*[^a-z0-9_]*'
  ),
  label TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN (
    'text', 'number', 'money', 'date', 'select', 'multiSelect', 'boolean', 'barcode'
  )),
  hint TEXT NOT NULL DEFAULT '',
  required INTEGER NOT NULL DEFAULT 0 CHECK (required IN (0, 1)),
  show_in_list INTEGER NOT NULL DEFAULT 1 CHECK (show_in_list IN (0, 1)),
  show_in_print INTEGER NOT NULL DEFAULT 0 CHECK (show_in_print IN (0, 1)),
  show_in_export INTEGER NOT NULL DEFAULT 1 CHECK (show_in_export IN (0, 1)),
  searchable INTEGER NOT NULL DEFAULT 0 CHECK (searchable IN (0, 1)),
  config TEXT NOT NULL DEFAULT '{}',
  source TEXT NOT NULL DEFAULT 'user' CHECK (source IN ('user', 'package')),
  position INTEGER NOT NULL DEFAULT 0,
  archived_at TEXT
);
CREATE UNIQUE INDEX customfield_definition_key_idx ON customfield_definition (entity, scope, field_key)
  WHERE deleted_at IS NULL;
CREATE INDEX customfield_definition_entity_idx ON customfield_definition (entity, position)
  WHERE deleted_at IS NULL;
`;

/** The steps, in order: step `n` takes the tables from version `n - 1` to `n`. */
const STEPS: readonly string[] = [CUSTOM_FIELD_SCHEMA_SQL];

/** The version this package's store expects. */
const CUSTOM_FIELD_SCHEMA_VERSION = STEPS.length;

/** Options of `migrateCustomFieldSchema`. */
type MigrateOptions = {
  /** The host's transaction helper; default savepoints, which nest in the host's transaction. */
  transaction?: Transaction;
};

/**
 * Brings the module's tables to `CUSTOM_FIELD_SCHEMA_VERSION` with `@handijitcom/data`'s module
 * migration (`migrateModule`, version in `customfield_schema`), inside one transaction. Idempotent.
 * Call it from a step of the host's migration chain after `migrateDataTables` (the store writes
 * data's journal), never on its own at start-up: the host decides when its file changes. A
 * database newer than this package throws data's `SchemaTooNewError` instead of being changed.
 */
const migrateCustomFieldSchema = (
  db: SqlConnection,
  { transaction }: MigrateOptions = {}
): { from: number; to: number } =>
  migrateModule(db, {
    name: "customfield",
    steps: STEPS,
    ...(transaction === undefined ? {} : { transaction }),
  });

/** The version of the module's tables in `db` (0: none). Reads only. */
const customFieldSchemaVersion = (db: SqlConnection): number =>
  moduleSchemaVersion(db, "customfield");

/**
 * The module as an engine's migration chain takes it (`@handijitcom/engine-kit`'s
 * `defineEngineModule`, ORTAK §8): every engine declares it from here, so its name, layer, tables
 * and steps never drift between engines. It references no other module's tables (`after` is
 * empty).
 */
const CUSTOM_FIELD_MODULE = Object.freeze({
  name: "customfield",
  layer: "domain",
  tables: Object.freeze(Object.values(CUSTOM_FIELD_TABLES)),
  steps: STEPS,
  after: Object.freeze([]),
} as const);

export type { MigrateOptions };
export {
  CUSTOM_FIELD_MODULE,
  CUSTOM_FIELD_SCHEMA_SQL,
  CUSTOM_FIELD_SCHEMA_VERSION,
  customFieldSchemaVersion,
  migrateCustomFieldSchema,
};
