import { DatabaseSync } from "node:sqlite";

import {
  migrateDataTables,
  migrateModule,
  moduleSchemaVersion,
} from "@handijitcom/data/sqlite";
import { describe, expect, test } from "vitest";

import {
  CUSTOM_FIELD_MODULE,
  CUSTOM_FIELD_SCHEMA_VERSION,
  CUSTOM_FIELD_TABLES,
} from "../../lib/sqlite";

describe("CUSTOM_FIELD_MODULE", () => {
  test("should declare the module an engine's migration chain takes, frozen", () => {
    expect(CUSTOM_FIELD_MODULE.name).toBe("customfield");
    expect(CUSTOM_FIELD_MODULE.layer).toBe("domain");
    expect(CUSTOM_FIELD_MODULE.after).toEqual([]);
    expect(CUSTOM_FIELD_MODULE.tables).toEqual(
      Object.values(CUSTOM_FIELD_TABLES)
    );
    expect(CUSTOM_FIELD_MODULE.steps).toHaveLength(CUSTOM_FIELD_SCHEMA_VERSION);
    expect(
      CUSTOM_FIELD_MODULE.tables.every(
        (table) => table.prefix === "customfield_"
      )
    ).toBe(true);
    for (const part of [
      CUSTOM_FIELD_MODULE,
      CUSTOM_FIELD_MODULE.tables,
      CUSTOM_FIELD_MODULE.after,
    ])
      expect(Object.isFrozen(part)).toBe(true);
  });

  test("should bring a new file to the package's version with its steps", () => {
    const db = new DatabaseSync(":memory:");
    migrateDataTables(db);
    expect(
      migrateModule(db, {
        name: CUSTOM_FIELD_MODULE.name,
        steps: CUSTOM_FIELD_MODULE.steps,
      })
    ).toEqual({ from: 0, to: CUSTOM_FIELD_SCHEMA_VERSION });
    expect(moduleSchemaVersion(db, "customfield")).toBe(
      CUSTOM_FIELD_SCHEMA_VERSION
    );
    db.close();
  });
});
