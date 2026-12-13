import { describe, expect, test } from "vitest";

import * as pure from "../lib/index";
import * as react from "../lib/react";
import * as sqlite from "../lib/sqlite";

// The public surface of every entry, name for name (NPM_PACKAGE.md section 12): a name missing
// or added here is a breaking change or a new feature, never an accident.

const PURE_EXPORTS = [
  "BARCODE_KINDS",
  "CUSTOM_FIELD_ENTITY_PATTERN",
  "CUSTOM_FIELD_KEY_PATTERN",
  "CUSTOM_FIELD_LIMITS",
  "CUSTOM_FIELD_PREFIX",
  "CUSTOM_FIELD_SCOPE_PATTERN",
  "CUSTOM_FIELD_TEXTS",
  "CUSTOM_FIELD_TYPES",
  "CUSTOM_SEARCH_COLUMN",
  "CUSTOM_VALUES_COLUMN",
  "CustomFieldError",
  "activeFields",
  "checkCustomValue",
  "checkFieldDefinition",
  "customExportCells",
  "customExportColumns",
  "customFieldProblemsOf",
  "customFieldRef",
  "customFieldScope",
  "customFieldSearchText",
  "customFilterOperators",
  "customImportFields",
  "customPrintLines",
  "customSearchColumnOf",
  "customValueColumns",
  "customValueColumnsSql",
  "customValuesPatch",
  "fieldKeyFromLabel",
  "formatCustomValue",
  "inputTextOf",
  "isCustomFieldError",
  "keyOfCustomFieldRef",
  "normalizeFieldInput",
  "parseCustomValues",
  "readCustomCell",
  "readCustomFilter",
  "readCustomImportRow",
  "serializeCustomValues",
  "validateCustomValues",
];

const SQLITE_EXPORTS = [
  "CUSTOM_FIELD_MODULE",
  "CUSTOM_FIELD_SCHEMA_SQL",
  "CUSTOM_FIELD_SCHEMA_VERSION",
  "CUSTOM_FIELD_TABLES",
  "clearCustomValues",
  "createCustomFieldStore",
  "customFieldSchemaVersion",
  "customFilterSql",
  "customSortSql",
  "customValueSql",
  "customValueTaken",
  "migrateCustomFieldSchema",
  "registerCustomFieldFunctions",
  "reindexCustomValues",
];

const REACT_EXPORTS = [
  "CustomFieldDetails",
  "CustomFieldEditor",
  "CustomFieldFilters",
  "CustomFieldInputs",
  "CustomFieldTextsProvider",
  "customFieldColumns",
  "useCustomFieldTexts",
];

describe("entries", () => {
  test("each entry exports exactly its names", () => {
    expect(Object.keys(pure).sort()).toEqual([...PURE_EXPORTS].sort());
    expect(Object.keys(sqlite).sort()).toEqual([...SQLITE_EXPORTS].sort());
    expect(Object.keys(react).sort()).toEqual([...REACT_EXPORTS].sort());
  });

  test("the English names of 1.0", () => {
    expect(pure.CUSTOM_FIELD_PREFIX).toBe("custom.");
    expect(pure.CUSTOM_VALUES_COLUMN).toBe("custom_json");
    expect(sqlite.CUSTOM_FIELD_SCHEMA_VERSION).toBe(1);
    expect(sqlite.CUSTOM_FIELD_TABLES.definition.prefix).toBe("customfield_");
  });
});
