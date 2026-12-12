import { describe, expect, test } from "vitest";

import { customValuesPatch, validateCustomValues } from "../../lib/index";
import type {
  CustomFieldDefinition,
  CustomFieldFilter,
  CustomFieldValues,
} from "../../lib/index";
import {
  clearCustomValues,
  customFilterSql,
  customSortSql,
  customValueSql,
  customValueTaken,
  reindexCustomValues,
} from "../../lib/sqlite";
import { openStore } from "../support/db";
import { COLOURS, field } from "../support/fields";

const author = field({ key: "yazar", type: "text", config: { unique: true } });
const pages = field({ key: "sayfa", type: "number" });
const price = field({ key: "fiyat", type: "money" });
const printed = field({ key: "basim", type: "date" });
const colour = field({
  key: "renk",
  type: "select",
  config: { choices: COLOURS },
});
const tags = field({
  key: "etiket",
  type: "multiSelect",
  config: { choices: COLOURS },
});
const signed = field({ key: "imzali", type: "boolean" });
const code = field({
  key: "kod",
  type: "barcode",
  config: { barcode: "any", unique: true },
});
const FIELDS = [author, pages, price, printed, colour, tags, signed, code];

const ROWS: Record<string, CustomFieldValues> = {
  A: {
    yazar: "Çiçek Öztürk",
    sayfa: 120,
    fiyat: 5000,
    basim: "2026-01-01",
    renk: "kirmizi",
    etiket: ["kirmizi", "mavi"],
    imzali: true,
    kod: "AB-12",
  },
  B: {
    yazar: "Sait Faik",
    sayfa: 80,
    fiyat: 1250,
    basim: "2025-06-15",
    renk: "mavi",
    etiket: ["mavi"],
    kod: "X9",
  },
  C: { yazar: "", sayfa: 300 },
  D: {},
};

const seeded = () => {
  const opened = openStore();
  for (const [name, values] of Object.entries(ROWS)) {
    const read = validateCustomValues(FIELDS, values);
    opened.host.insert({ name, ...customValuesPatch(FIELDS, read.values) });
  }
  const names = (sql: string, params: unknown[] = []) =>
    (
      opened.db.prepare(sql).all(...(params as never[])) as { name: string }[]
    ).map((row) => row.name);
  const where = (
    target: CustomFieldDefinition,
    filter: Omit<CustomFieldFilter, "key">
  ) => {
    const fragment = customFilterSql(
      target,
      { key: target.key, ...filter },
      { column: "h.custom_json" }
    );
    return fragment === null
      ? null
      : names(
          `SELECT name FROM host_item h WHERE ${fragment.sql} ORDER BY name`,
          fragment.params
        );
  };
  return { ...opened, names, where };
};

describe("customValueSql", () => {
  test("a checked expression of the value", () => {
    expect(customValueSql("renk", { column: "custom_json" })).toBe(
      "json_extract((CASE WHEN json_valid(custom_json) THEN custom_json END), '$.renk')"
    );
    expect(() => customValueSql("renk')--", { column: "custom_json" })).toThrow(
      TypeError
    );
    expect(() =>
      customValueSql("renk", { column: "custom_json; DROP" })
    ).toThrow(/SQL identifier/);
  });
});

describe("customFilterSql", () => {
  test("every operator of every type", () => {
    const { where } = seeded();
    expect(where(author, { operator: "contains", value: "cicek" })).toEqual([
      "A",
    ]);
    expect(where(author, { operator: "equals", value: "SAİT FAİK" })).toEqual([
      "B",
    ]);
    expect(where(author, { operator: "empty" })).toEqual(["C", "D"]);
    expect(where(author, { operator: "notEmpty" })).toEqual(["A", "B"]);
    expect(where(code, { operator: "equals", value: "X9" })).toEqual(["B"]);
    expect(where(code, { operator: "contains", value: "ab" })).toEqual(["A"]);
    expect(where(pages, { operator: "atLeast", value: "100" })).toEqual([
      "A",
      "C",
    ]);
    expect(where(pages, { operator: "atMost", value: 100 })).toEqual(["B"]);
    expect(
      where(pages, { operator: "between", value: "301", to: "100" })
    ).toEqual(["A", "C"]);
    expect(where(price, { operator: "equals", value: "12,50" })).toEqual(["B"]);
    expect(
      where(printed, { operator: "atLeast", value: "01.01.2026" })
    ).toEqual(["A"]);
    expect(where(colour, { operator: "anyOf", value: ["mavi"] })).toEqual([
      "B",
    ]);
    expect(where(tags, { operator: "anyOf", value: ["kirmizi"] })).toEqual([
      "A",
    ]);
    expect(
      where(tags, { operator: "allOf", value: ["kirmizi", "mavi"] })
    ).toEqual(["A"]);
    expect(where(tags, { operator: "empty" })).toEqual(["C", "D"]);
    expect(where(tags, { operator: "notEmpty" })).toEqual(["A", "B"]);
    expect(where(signed, { operator: "isTrue" })).toEqual(["A"]);
    expect(where(signed, { operator: "isFalse" })).toEqual(["B", "C", "D"]);
    expect(where(pages, { operator: "contains", value: "1" })).toBeNull();
    expect(
      where(pages, { operator: "between", value: "120", to: "120" })
    ).toEqual(["A"]);
    expect(
      where(pages, { operator: "between", value: "100", to: "301" })
    ).toEqual(["A", "C"]);
    const { db } = seeded();
    expect(
      db
        .prepare(
          "SELECT customfield_fold(12.5) AS a, customfield_fold(NULL) AS b, customfield_fold('İĞNE Ağacı') AS c"
        )
        .get()
    ).toEqual({
      a: "12 5",
      b: null,
      c: "igne agaci",
    });
  });
});

describe("customSortSql", () => {
  test("empty values last both ways, text folded, unset yes/no as no", () => {
    const { names } = seeded();
    const order = (target: CustomFieldDefinition, direction?: "asc" | "desc") =>
      names(
        `SELECT name FROM host_item ORDER BY ${customSortSql(target, { column: "custom_json", ...(direction === undefined ? {} : { direction }) })}, name`
      );
    expect(order(pages)).toEqual(["B", "A", "C", "D"]);
    expect(order(pages, "desc")).toEqual(["C", "A", "B", "D"]);
    expect(order(author)).toEqual(["A", "B", "C", "D"]);
    expect(order(signed, "desc")).toEqual(["A", "B", "C", "D"]);
  });
});

describe("customValueTaken", () => {
  test("one query among live records, text folded, the record itself left out", () => {
    const { db, host } = seeded();
    const [a] = host.list({ where: "name = 'A'" });
    const taken = (
      value: string,
      extra: Partial<Parameters<typeof customValueTaken>[1]> = {}
    ) =>
      customValueTaken(db, {
        table: "host_item",
        column: "custom_json",
        field: author,
        value,
        ...extra,
      });
    expect(taken("cicek ozturk")).toBe(true);
    expect(taken("cicek ozturk", { exceptId: a!.id as string })).toBe(false);
    expect(
      taken("cicek ozturk", { where: { sql: "name <> ?", params: ["A"] } })
    ).toBe(false);
    expect(
      customValueTaken(db, {
        table: "host_item",
        column: "custom_json",
        field: code,
        value: "x9",
      })
    ).toBe(false);
    expect(
      customValueTaken(db, {
        table: "host_item",
        column: "custom_json",
        field: code,
        value: "X9",
        idColumn: "id",
      })
    ).toBe(true);
    expect(
      customValueTaken(db, {
        table: "host_item",
        column: "custom_json",
        field: author,
        value: 5,
      })
    ).toBe(false);
    host.remove(a!.id as string, a!.version as number);
    expect(taken("cicek ozturk")).toBe(false);
    expect(() => taken("x", { table: "host item" })).toThrow(TypeError);
    expect(() => taken("x", { idColumn: "id;" })).toThrow(TypeError);
  });
});

describe("reindexCustomValues and clearCustomValues", () => {
  test("rebuild the search text through the host's store, a page at a time", () => {
    const { host } = seeded();
    const quiet = { ...author, searchable: false };
    expect(reindexCustomValues(host, [quiet, colour], { pageSize: 1 })).toBe(2);
    expect(
      host
        .list({ orderBy: "name" })
        .map((row) => [row.name, row.custom_search, row.version])
    ).toEqual([
      ["A", "kirmizi", 2],
      ["B", "mavi", 2],
      ["C", "", 1],
      ["D", "", 1],
    ]);
    expect(reindexCustomValues(host, [quiet, colour])).toBe(0);
    expect(() => reindexCustomValues(host, [], { pageSize: 0 })).toThrow(
      /pageSize/
    );
    expect(() => reindexCustomValues(host, [], { column: "a b" })).toThrow(
      TypeError
    );
  });

  test("clear a removed field's values from the records that hold one", () => {
    const { host } = seeded();
    expect(
      clearCustomValues(
        host,
        "renk",
        FIELDS.filter((item) => item !== colour),
        { pageSize: 1 }
      )
    ).toBe(2);
    const rows = host.list({ orderBy: "name" });
    expect(
      rows.map((row) => JSON.parse(row.custom_json as string).renk)
    ).toEqual([undefined, undefined, undefined, undefined]);
    expect(rows[0]?.custom_search).toBe("cicek ozturk kirmizi mavi ab 12");
    expect(clearCustomValues(host, "renk", FIELDS)).toBe(0);
    expect(() => clearCustomValues(host, "Renk", FIELDS)).toThrow(/field key/);
  });
});
