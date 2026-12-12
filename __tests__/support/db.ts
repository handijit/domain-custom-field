import { DatabaseSync } from "node:sqlite";

import { defineTable } from "@handijitcom/data";
import {
  COMMON_COLUMNS_SQL,
  createDataContext,
  createStore,
  migrateDataTables,
} from "@handijitcom/data/sqlite";

import { customValueColumns, customValueColumnsSql } from "../../lib/index";
import type { CustomFieldStoreOptions } from "../../lib/sqlite";
import {
  createCustomFieldStore,
  migrateCustomFieldSchema,
  registerCustomFieldFunctions,
} from "../../lib/sqlite";

/** Saturday 12 December 2026, 10:00 in Istanbul. */
const NOW = Date.parse("2026-12-12T07:00:00.000Z");

/** The host's table of the tests: a product-like record with the two value columns. */
const HOST_TABLE = defineTable({
  name: "host_item",
  prefix: "host_",
  class: "main",
  columns: { name: { type: "text" }, ...customValueColumns() },
  search: ["name", "custom_search"],
});

/**
 * A fresh in-memory file with data's tables, this module's and the host's table, the fold
 * function registered, the definition store and the host's record store over one context whose
 * clock moves 1 ms a read.
 */
const openStore = (options: CustomFieldStoreOptions = {}) => {
  const db = new DatabaseSync(":memory:");
  migrateDataTables(db);
  migrateCustomFieldSchema(db);
  registerCustomFieldFunctions(db);
  db.exec(
    `CREATE TABLE host_item (${COMMON_COLUMNS_SQL}, name TEXT NOT NULL, ${customValueColumnsSql()}, search TEXT NOT NULL DEFAULT '')`
  );
  let now = NOW;
  const data = createDataContext(db, { now: () => (now += 1) });
  return {
    db,
    data,
    store: createCustomFieldStore(data, options),
    host: createStore(data, HOST_TABLE),
  };
};

export { HOST_TABLE, NOW, openStore };
