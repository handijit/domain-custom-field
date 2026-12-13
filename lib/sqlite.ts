// The data-process entry: the definition table on node:sqlite (its migration and store), the SQL
// of a field's value, filter and sort in the host's JSON column, and the host-side rebuild and
// clearing of values through the host's own record store.
export { clearCustomValues, reindexCustomValues } from "./sqlite/host-values";
export {
  CUSTOM_FIELD_MODULE,
  CUSTOM_FIELD_SCHEMA_SQL,
  CUSTOM_FIELD_SCHEMA_VERSION,
  customFieldSchemaVersion,
  migrateCustomFieldSchema,
} from "./sqlite/schema";
export { createCustomFieldStore } from "./sqlite/store";
export { CUSTOM_FIELD_TABLES } from "./sqlite/tables";
export {
  customFilterSql,
  customSortSql,
  customValueSql,
  customValueTaken,
  registerCustomFieldFunctions,
} from "./sqlite/value-sql";

export type { HostValuesOptions } from "./sqlite/host-values";
export type { MigrateOptions } from "./sqlite/schema";
export type {
  CustomFieldStore,
  CustomFieldStoreOptions,
  InstallResult,
  ListQuery,
  SaveResult,
} from "./sqlite/store";
export type {
  SqlFragment,
  SqliteFunctionHost,
  ValueColumn,
  ValueTakenOptions,
} from "./sqlite/value-sql";
