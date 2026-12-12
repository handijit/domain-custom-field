import { suggestMapping } from "@handijitcom/data";
import { describe, expect, test } from "vitest";

import {
  activeFields,
  CUSTOM_FIELD_TEXTS,
  CUSTOM_SEARCH_COLUMN,
  CUSTOM_VALUES_COLUMN,
  customExportCells,
  customExportColumns,
  customFieldRef,
  customFieldSearchText,
  customFilterOperators,
  customImportFields,
  customPrintLines,
  customSearchColumnOf,
  customValueColumns,
  customValueColumnsSql,
  customValuesPatch,
  keyOfCustomFieldRef,
  readCustomCell,
  readCustomFilter,
  readCustomImportRow,
} from "../../lib/index";
import type { CustomFieldFilter } from "../../lib/index";
import { COLOURS, field } from "../support/fields";

const author = field(
  { key: "yazar", type: "text", hint: "Tam adı", showInPrint: true },
  { position: 0 }
);
const pages = field(
  { key: "sayfa", type: "number", config: { unit: "sf" } },
  { position: 1 }
);
const price = field(
  { key: "fiyat", type: "money", required: true },
  { position: 2 }
);
const printed = field(
  { key: "basim", type: "date", showInPrint: true, searchable: true },
  { position: 3 }
);
const colour = field(
  { key: "renk", type: "select", config: { choices: COLOURS }, scope: "kitap" },
  { position: 4 }
);
const signed = field({ key: "imzali", type: "boolean" }, { position: 5 });
const code = field(
  { key: "kod", type: "barcode", config: { barcode: "ean13" } },
  { position: 6 }
);
const weight = field(
  { key: "agirlik", type: "number", config: { decimals: 2 } },
  { position: 7 }
);
const yen = field(
  { key: "yen", type: "money", config: { currency: "JPY" } },
  { position: 8 }
);
const old = field(
  { key: "eski", type: "text" },
  { position: 9, archivedAt: "2026-01-01T00:00:00.000Z" }
);
const hidden = field(
  {
    key: "gizli",
    type: "text",
    showInExport: false,
    showInPrint: true,
    searchable: false,
  },
  { position: 10 }
);
const FIELDS = [
  hidden,
  old,
  yen,
  weight,
  code,
  signed,
  colour,
  printed,
  price,
  pages,
  author,
];

describe("activeFields", () => {
  test("the fields a record of a scope sees, in their order", () => {
    expect(activeFields(FIELDS).map((item) => item.key)).toEqual([
      "yazar",
      "sayfa",
      "fiyat",
      "basim",
      "imzali",
      "kod",
      "agirlik",
      "yen",
      "gizli",
    ]);
    expect(activeFields(FIELDS, "kitap")).toHaveLength(10);
    expect(activeFields(FIELDS, "*")).toHaveLength(10);
    const a = field({ key: "a", type: "text" }, { position: 0 });
    const b = field({ key: "b", type: "text" }, { position: 0 });
    expect(activeFields([b, a]).map((item) => item.key)).toEqual(["a", "b"]);
    expect(activeFields([a, b]).map((item) => item.key)).toEqual(["a", "b"]);
  });
});

describe("search text and host columns", () => {
  test("the searchable values as the user reads them, folded; a date both ways", () => {
    expect(
      customFieldSearchText(FIELDS, {
        yazar: "Sait Faik",
        renk: "kirmizi",
        basim: "1941-01-01",
        sayfa: 120,
        gizli: "x",
        eski: "y",
      })
    ).toBe("sait faik 01 01 1941 1941 01 01 kirmizi");
  });

  test("the two columns of the host table, named by default or by the host", () => {
    expect(CUSTOM_VALUES_COLUMN).toBe("custom_json");
    expect(CUSTOM_SEARCH_COLUMN).toBe("custom_search");
    expect(customSearchColumnOf("custom_json")).toBe("custom_search");
    expect(customSearchColumnOf("extra")).toBe("extra_search");
    expect(customValueColumns()).toEqual({
      custom_json: { type: "json", specName: "ozel_alanlar" },
      custom_search: { type: "text" },
    });
    expect(Object.keys(customValueColumns({ column: "extra_json" }))).toEqual([
      "extra_json",
      "extra_search",
    ]);
    expect(customValueColumnsSql()).toBe(
      "custom_json TEXT NOT NULL DEFAULT '{}', custom_search TEXT NOT NULL DEFAULT ''"
    );
    expect(customValueColumnsSql({ column: "a", searchColumn: "b" })).toBe(
      "a TEXT NOT NULL DEFAULT '{}', b TEXT NOT NULL DEFAULT ''"
    );
    expect(() => customValueColumns({ column: "Bad" })).toThrow(
      /customValueColumns/
    );
    expect(() => customValueColumnsSql({ searchColumn: "x;" })).toThrow(
      TypeError
    );
  });

  test("the patch a host writes: the JSON column and the search text", () => {
    expect(customValuesPatch(FIELDS, { yazar: "Orhan", sayfa: 12 })).toEqual({
      custom_json: '{"sayfa":12,"yazar":"Orhan"}',
      custom_search: "orhan",
    });
    expect(
      customValuesPatch(
        FIELDS,
        { yazar: "Orhan" },
        { column: "x", searchColumn: "y", texts: CUSTOM_FIELD_TEXTS }
      )
    ).toEqual({
      x: '{"yazar":"Orhan"}',
      y: "orhan",
    });
  });
});

describe("import", () => {
  test("the import fields map headers by label or key", () => {
    const fields = customImportFields(FIELDS);
    expect(fields[0]).toEqual({
      key: "custom.yazar",
      label: "Yazar",
      type: "custom:text",
      required: false,
      aliases: ["yazar", "yazar"],
      hint: "Tam adı",
    });
    expect(
      fields.find((item) => item.key === "custom.sayfa")
    ).not.toHaveProperty("hint");
    expect(customImportFields(FIELDS, "")).toHaveLength(9);
    const mapping = suggestMapping(["Yazar", "sayfa", "Fiyat"], fields);
    expect(mapping["custom.yazar"]).toBe(0);
    expect(mapping["custom.sayfa"]).toBe(1);
    expect(customFieldRef("renk")).toBe("custom.renk");
  });

  test("a cell of each kind", () => {
    const value = (
      target: typeof author,
      cell: Parameters<typeof readCustomCell>[1]
    ) => {
      const check = readCustomCell(target, cell);
      return check.ok ? check.value : check.code;
    };
    expect(value(printed, new Date("1941-01-01T00:00:00Z"))).toBe("1941-01-01");
    expect(value(printed, new Date("x"))).toBe("NOT_A_DATE");
    expect(value(author, new Date("1941-01-01T00:00:00Z"))).toMatch(/1941/);
    expect(value(weight, 12.345)).toBe(1235);
    expect(value(weight, 1e300)).toBe("NOT_A_NUMBER");
    expect(value(price, 1234.56)).toBe(123_456);
    expect(value(signed, 1)).toBe(true);
    expect(value(code, 4006381333931)).toBe("4006381333931");
    expect(value(code, 4.5)).toBe("BARCODE_INVALID");
    expect(value(author, 12)).toBe("12");
    expect(value(author, true)).toBe("Evet");
    expect(value(author, false)).toBe("Hayır");
    expect(value(signed, false)).toBeUndefined();
    expect(value(price, null)).toBeUndefined();
  });

  test("a row merges over the record's values and enforces required fields", () => {
    expect(
      readCustomImportRow(
        FIELDS,
        { "custom.sayfa": "12", "custom.yazar": "", "custom.fiyat": "1,5" },
        { previous: { yazar: "Eski", renk: "mavi" } }
      )
    ).toEqual({ values: { sayfa: 12, renk: "mavi", fiyat: 150 }, errors: {} });
    expect(
      readCustomImportRow(
        FIELDS,
        { "custom.sayfa": "on" },
        { texts: CUSTOM_FIELD_TEXTS }
      )
    ).toEqual({
      values: {},
      errors: {
        sayfa: "Sayfa sayı olarak okunamadı. Örnek: 1.250,75",
        fiyat: "Fiyat boş bırakılamaz.",
      },
    });
    expect(
      readCustomImportRow([price], { "custom.fiyat": undefined as never })
    ).toMatchObject({
      errors: { fiyat: "Fiyat boş bırakılamaz." },
    });
  });
});

describe("export and print", () => {
  test("columns typed by the field and cells as the real values", () => {
    expect(customExportColumns(FIELDS)).toEqual([
      { header: "Yazar", kind: "text" },
      { header: "Sayfa", kind: "integer" },
      { header: "Fiyat", kind: "money" },
      { header: "Basim", kind: "date" },
      { header: "Renk", kind: "text" },
      { header: "Imzali", kind: "text" },
      { header: "Kod", kind: "text" },
      { header: "Agirlik", kind: "number" },
      { header: "Yen", kind: "integer" },
    ]);
    expect(
      customExportCells(FIELDS, {
        yazar: "Orhan",
        sayfa: 120,
        fiyat: 123_456,
        basim: "1941-01-01",
        renk: "mor",
        kod: "4006381333931",
        agirlik: 1250,
        yen: 1500,
      })
    ).toEqual([
      "Orhan",
      120,
      1234.56,
      new Date("1941-01-01T00:00:00Z"),
      null,
      "Hayır",
      "4006381333931",
      12.5,
      1500,
    ]);
    expect(
      customExportCells(FIELDS, { renk: "mavi" }, { scope: "" })
    ).toHaveLength(8);
  });

  test("the lines of the fields marked for print that hold a value", () => {
    expect(
      customPrintLines(FIELDS, {
        yazar: "Orhan Veli",
        basim: "1941-01-01",
        gizli: null,
        sayfa: 5,
      })
    ).toEqual([
      { key: "custom.yazar", label: "Yazar", text: "Orhan Veli" },
      { key: "custom.basim", label: "Basim", text: "01.01.1941" },
    ]);
    expect(customPrintLines(FIELDS, { yazar: "   " }, { scope: "" })).toEqual(
      []
    );
  });
});

describe("filters", () => {
  const read = (
    target: typeof author,
    filter: Omit<CustomFieldFilter, "key">
  ) => readCustomFilter(target, { key: target.key, ...filter });

  test("the operators of each type", () => {
    expect(customFilterOperators("text")).toEqual([
      "contains",
      "equals",
      "empty",
      "notEmpty",
    ]);
    expect(customFilterOperators("boolean")).toEqual(["isTrue", "isFalse"]);
    expect(customFilterOperators("weird" as never)).toEqual([]);
  });

  test("values are read for the field, without its limits", () => {
    const bounded = field({
      key: "en",
      type: "number",
      config: { min: 1, max: 5 },
    });
    expect(read(bounded, { operator: "atLeast", value: "0" })).toEqual({
      key: "en",
      operator: "atLeast",
      value: 0,
    });
    expect(read(bounded, { operator: "between", value: "1", to: "9" })).toEqual(
      { key: "en", operator: "between", value: 1, to: 9 }
    );
    expect(
      read(bounded, { operator: "between", value: "1", to: "x" })
    ).toBeNull();
    expect(read(bounded, { operator: "equals", value: "x" })).toBeNull();
    expect(read(bounded, { operator: "contains", value: "1" })).toBeNull();
    expect(read(colour, { operator: "anyOf", value: "Kırmızı; mavi" })).toEqual(
      { key: "renk", operator: "anyOf", value: ["kirmizi", "mavi"] }
    );
    expect(read(code, { operator: "contains", value: "400" })).toEqual({
      key: "kod",
      operator: "contains",
      value: "400",
    });
    expect(read(author, { operator: "empty", value: "x" })).toEqual({
      key: "yazar",
      operator: "empty",
    });
    expect(
      readCustomFilter(author, { key: "baska", operator: "empty" })
    ).toBeNull();
  });

  test("a custom field's ref", () => {
    expect(keyOfCustomFieldRef("custom.renk")).toBe("renk");
    expect(keyOfCustomFieldRef("custom.Renk")).toBeNull();
    expect(keyOfCustomFieldRef("name")).toBeNull();
  });
});
