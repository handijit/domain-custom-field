import { DatabaseSync } from "node:sqlite";

import { DataError, SchemaTooNewError } from "@handijitcom/data";
import { migrateDataTables } from "@handijitcom/data/sqlite";
import { describe, expect, test } from "vitest";

import { CUSTOM_FIELD_LIMITS, CustomFieldError } from "../../lib/index";
import type {
  CustomFieldDefinition,
  CustomFieldId,
  CustomFieldInput,
} from "../../lib/index";
import {
  CUSTOM_FIELD_SCHEMA_SQL,
  CUSTOM_FIELD_SCHEMA_VERSION,
  CUSTOM_FIELD_TABLES,
  customFieldSchemaVersion,
  migrateCustomFieldSchema,
} from "../../lib/sqlite";
import { COLOURS, choice } from "../support/fields";
import { openStore } from "../support/db";

const ENTITY = "product.product";
const input = (
  patch: Partial<CustomFieldInput> & Pick<CustomFieldInput, "key">
): CustomFieldInput => ({
  entity: ENTITY,
  label: patch.key,
  type: "text",
  ...patch,
});
const refusal = (work: () => unknown): unknown => {
  try {
    work();
  } catch (error) {
    if (error instanceof CustomFieldError)
      return {
        code: error.code,
        reason: error.details.reason,
        problems: error.details.problems,
      };
    if (error instanceof DataError) return error.code;
    throw error;
  }
  throw new Error("not refused");
};

describe("schema", () => {
  test("one step, idempotent, versioned in customfield_schema, inside the host's transaction", () => {
    const db = new DatabaseSync(":memory:");
    migrateDataTables(db);
    expect(customFieldSchemaVersion(db)).toBe(0);
    expect(migrateCustomFieldSchema(db)).toEqual({ from: 0, to: 1 });
    expect(
      migrateCustomFieldSchema(db, { transaction: (work) => work() })
    ).toEqual({ from: 1, to: 1 });
    expect(customFieldSchemaVersion(db)).toBe(CUSTOM_FIELD_SCHEMA_VERSION);
    expect(CUSTOM_FIELD_SCHEMA_SQL).toContain(
      "CREATE TABLE customfield_definition"
    );
    expect(CUSTOM_FIELD_TABLES.definition.name).toBe("customfield_definition");
    expect(CUSTOM_FIELD_TABLES.schema.name).toBe("customfield_schema");
    db.prepare("UPDATE customfield_schema SET version = 9").run();
    expect(() => migrateCustomFieldSchema(db)).toThrow(SchemaTooNewError);
  });

  test("the CHECKs keep any other key form out, whoever writes the row", () => {
    const { db } = openStore();
    const insert = (key: unknown) =>
      db
        .prepare(
          "INSERT INTO customfield_definition (id, version, created_at, updated_at, entity, field_key, label, type) VALUES (?, 1, ?, ?, 'e.e', ?, 'L', 'text')"
        )
        .run(
          `0193a3c4-7e21-7a3b-9c4d-${String(Math.random()).slice(2, 14).padEnd(12, "0")}`,
          "2026-12-12T07:00:00.000Z",
          "2026-12-12T07:00:00.000Z",
          key as string
        );
    expect(() => insert("Renk")).toThrow(/CHECK/);
    expect(() => insert("re\0nk")).toThrow(/CHECK/);
    expect(() => insert(new Uint8Array([114]))).toThrow(/CHECK/);
    expect(() => insert("renk")).not.toThrow();
    expect(() => insert("renk")).toThrow(/UNIQUE/);
  });
});

describe("createCustomFieldStore", () => {
  test("create checks, writes through data's store and appends at the end", () => {
    const { store, db } = openStore();
    const first = store.create(
      input({ key: "Renk", type: "select", config: { choices: COLOURS } })
    );
    expect(first.reindex).toBe(true);
    expect(first.field).toMatchObject({
      key: "renk",
      position: 0,
      version: 1,
      archivedAt: null,
      source: "user",
    });
    expect(first.field.id).toMatch(/^[0-9a-f-]{36}$/);
    const second = store.create(input({ key: "en", type: "number" }));
    expect(second).toMatchObject({ reindex: false, field: { position: 1 } });
    expect(store.get(first.field.id)).toEqual(first.field);
    expect(
      store.get("0193a3c4-7e21-7a3b-9c4d-000000000000" as CustomFieldId)
    ).toBeNull();
    expect(
      db
        .prepare(
          "SELECT COUNT(*) AS n FROM data_journal WHERE table_name = 'customfield_definition'"
        )
        .get()
    ).toEqual({ n: 2 });
    expect(
      refusal(() => store.create(input({ key: "renk", label: "" })))
    ).toEqual({
      code: "INVALID",
      reason: "invalid",
      problems: [
        {
          code: "KEY_TAKEN",
          path: "key",
          message:
            "Bu alan kodu bu kayıt türünde zaten var. Başka bir kod yazın.",
        },
        { code: "LABEL_EMPTY", path: "label", message: "Alan adını yazın." },
      ],
    });
  });

  test("a damaged config reads as the type's defaults", () => {
    const { store, db } = openStore();
    const { field } = store.create(
      input({ key: "a", config: { maxLength: 9 } })
    );
    db.prepare("UPDATE customfield_definition SET config = ? WHERE id = ?").run(
      "{",
      field.id
    );
    expect(store.get(field.id)?.config.maxLength).toBe(500);
    db.prepare("UPDATE customfield_definition SET config = ? WHERE id = ?").run(
      "[1]",
      field.id
    );
    expect(store.get(field.id)?.config.maxLength).toBe(500);
    db.prepare("UPDATE customfield_definition SET config = ? WHERE id = ?").run(
      "null",
      field.id
    );
    expect(store.get(field.id)?.config.maxLength).toBe(500);
  });

  test("list: by scope, archived ones on request", () => {
    const { store } = openStore();
    store.create(input({ key: "a" }));
    store.create(input({ key: "b", scope: "kitap" }));
    const c = store.create(input({ key: "c", scope: "defter" })).field;
    store.archive(c.id, c.version);
    store.create(input({ key: "d", entity: "party.account" }));
    const keys = (query: Parameters<typeof store.list>[0]) =>
      store.list(query).map((field) => field.key);
    expect(keys({ entity: ENTITY })).toEqual(["a", "b"]);
    expect(keys({ entity: ENTITY, scope: "" })).toEqual(["a"]);
    expect(
      keys({ entity: ENTITY, scope: "defter", includeArchived: true })
    ).toEqual(["a", "c"]);
  });

  test("update changes what may change and tells when to reindex", () => {
    const { store } = openStore();
    const { field } = store.create(
      input({ key: "renk", type: "select", config: { choices: COLOURS } })
    );
    const renamed = store.update(field.id, field.version, {
      label: "Renk adı",
      hint: undefined,
    });
    expect(renamed).toMatchObject({
      reindex: false,
      field: { label: "Renk adı", version: 2 },
    });
    const more = store.update(field.id, 2, {
      config: { choices: [...COLOURS, choice("mor", "Mor")] },
    });
    expect(more.reindex).toBe(true);
    const off = store.update(field.id, 3, { searchable: false });
    expect(off.reindex).toBe(true);
    expect(
      store.update(field.id, 4, {
        config: { choices: [...COLOURS, choice("mor", "Morumsu")] },
      }).reindex
    ).toBe(false);
    expect(
      refusal(() => store.update(field.id, 5, { config: { choices: [] } }))
    ).toMatchObject({
      code: "INVALID",
      problems: [{ code: "CHOICE_REMOVED" }, { code: "CHOICES_EMPTY" }],
    });
    expect(refusal(() => store.update(field.id, 1, { label: "x" }))).toBe(
      "VERSION_CONFLICT"
    );
    expect(
      refusal(() =>
        store.update(
          "0193a3c4-7e21-7a3b-9c4d-000000000000" as CustomFieldId,
          1,
          {}
        )
      )
    ).toEqual({
      code: "NOT_FOUND",
      reason: "fieldNotFound",
      problems: [
        {
          code: "NOT_FOUND",
          path: "id",
          message: "Alan bulunamadı; başka bir pencerede silinmiş olabilir.",
        },
      ],
    });
  });

  test("reorder puts the listed fields first; each moved field is one write", () => {
    const { store } = openStore();
    const [a, b, c] = ["a", "b", "c"].map(
      (key) => store.create(input({ key })).field
    ) as [CustomFieldDefinition, CustomFieldDefinition, CustomFieldDefinition];
    const order = store.reorder(ENTITY, [
      c.id,
      c.id,
      "0193a3c4-7e21-7a3b-9c4d-000000000000" as CustomFieldId,
    ]);
    expect(
      order.map((field) => [field.key, field.position, field.version])
    ).toEqual([
      ["c", 0, 2],
      ["a", 1, 2],
      ["b", 2, 2],
    ]);
    expect(
      store.reorder(ENTITY, [c.id, a.id, b.id]).map((field) => field.version)
    ).toEqual([2, 2, 2]);
  });

  test("archive, restore and remove", () => {
    const { store } = openStore({
      texts: { definition: { NOT_FOUND: "Yok." } },
    });
    const { field } = store.create(input({ key: "a" }));
    expect(refusal(() => store.remove(field.id, field.version))).toMatchObject({
      code: "WRONG_STATUS",
      reason: "removeNotAllowed",
      problems: [{ code: "REMOVE_NOT_ALLOWED" }],
    });
    const archived = store.archive(field.id, field.version);
    expect(archived).toMatchObject({ reindex: true, field: { version: 2 } });
    expect(archived.field.archivedAt).toMatch(/^2026-12-12T07:00:00\.\d{3}Z$/);
    expect(store.archive(field.id, 2)).toEqual({
      field: archived.field,
      reindex: false,
    });
    const restored = store.restore(field.id, 2);
    expect(restored.field.archivedAt).toBeNull();
    store.archive(field.id, 3);
    store.remove(field.id, 4);
    expect(store.get(field.id)).toBeNull();
    expect(refusal(() => store.archive(field.id, 5))).toMatchObject({
      code: "NOT_FOUND",
      problems: [{ message: "Yok." }],
    });
    // The key is free again.
    expect(store.create(input({ key: "a" })).field.key).toBe("a");
    const packaged = store.installFields([input({ key: "p" })]).added[0]!;
    store.archive(packaged.id, packaged.version);
    expect(refusal(() => store.remove(packaged.id, 2))).toMatchObject({
      code: "WRONG_STATUS",
    });
  });

  test("a field comes back only under the entity's limit", () => {
    const { store } = openStore();
    const fields = Array.from(
      { length: CUSTOM_FIELD_LIMITS.fieldsPerEntity },
      (_, index) => store.create(input({ key: `a${String(index)}` })).field
    );
    const first = fields[0]!;
    store.archive(first.id, first.version);
    store.create(input({ key: "yeni" }));
    expect(refusal(() => store.restore(first.id, 2))).toMatchObject({
      code: "INVALID",
      problems: [{ code: "TOO_MANY_FIELDS", path: "entity" }],
    });
  });

  test("installFields adds a sector package's fields once and only adds choices later", () => {
    const { store } = openStore();
    store.create(input({ key: "kullanici" }));
    const colour = input({
      key: "renk",
      type: "select",
      config: { choices: COLOURS.slice(0, 1) },
    });
    const first = store.installFields([
      colour,
      input({ key: "kullanici" }),
      input({ key: "Bad Key" }),
    ]);
    expect(first.added.map((field) => [field.key, field.source])).toEqual([
      ["renk", "package"],
    ]);
    expect(
      first.refused.map((item) => [
        item.key,
        item.problems.map((problem) => problem.code),
      ])
    ).toEqual([
      ["kullanici", ["KEY_TAKEN"]],
      ["bad key", ["KEY_INVALID"]],
    ]);
    expect(store.installFields([colour])).toEqual({
      added: [],
      updated: [],
      refused: [],
    });
    const grown = store.installFields([
      { ...colour, config: { choices: COLOURS } },
    ]);
    expect(grown.updated[0]?.config.choices.map((item) => item.value)).toEqual([
      "kirmizi",
      "mavi",
      "eski",
    ]);
    expect(
      store.installFields([{ ...colour, type: "text" }]).refused[0]?.problems[0]
        ?.code
    ).toBe("KEY_TAKEN");
    // A choice whose label another holds cannot be added: refused, the rest goes on.
    const clash = store.installFields([
      {
        ...colour,
        config: { choices: [...COLOURS, choice("kizil", "KIRMIZI")] },
      },
      input({ key: "sonra" }),
    ]);
    expect(clash.refused).toEqual([
      {
        key: "renk",
        problems: [expect.objectContaining({ code: "CHOICE_DUPLICATE" })],
      },
    ]);
    expect(clash.added.map((field) => field.key)).toEqual(["sonra"]);
  });

  test("installFields lets an error that is not a refusal through", () => {
    const { store, db } = openStore();
    const colour = input({
      key: "renk",
      type: "select",
      config: { choices: COLOURS.slice(0, 1) },
    });
    store.installFields([colour]);
    db.exec(
      "CREATE TRIGGER block BEFORE UPDATE ON customfield_definition BEGIN SELECT RAISE(ABORT, 'blocked'); END"
    );
    expect(() =>
      store.installFields([{ ...colour, config: { choices: COLOURS } }])
    ).toThrow(/blocked/);
  });
});
