import { describe, expect, test } from "vitest";

import {
  BARCODE_KINDS,
  checkFieldDefinition,
  CUSTOM_FIELD_LIMITS,
  CUSTOM_FIELD_TEXTS,
  CUSTOM_FIELD_TYPES,
  CustomFieldError,
  customFieldProblemsOf,
  customFieldScope,
  fieldKeyFromLabel,
  isCustomFieldError,
  normalizeFieldInput,
} from "../../lib/index";
import type {
  CustomFieldDefinition,
  CustomFieldInput,
  FieldProblemCode,
} from "../../lib/index";
import { choice, COLOURS, field } from "../support/fields";

const codes = (
  input: Partial<CustomFieldInput> & Pick<CustomFieldInput, "key" | "type">,
  siblings: readonly CustomFieldDefinition[] = [],
  previous?: CustomFieldDefinition
): FieldProblemCode[] =>
  checkFieldDefinition(
    normalizeFieldInput({ entity: "product.product", label: "Alan", ...input }),
    siblings,
    previous === undefined ? {} : { previous }
  ).map((problem) => problem.code);

describe("normalizeFieldInput", () => {
  test("fills the defaults, trims texts, folds the key and keeps only the type's settings", () => {
    const draft = normalizeFieldInput({
      entity: " product.product ",
      key: " Renk ",
      label: "  Renk ",
      type: "select",
      config: {
        choices: [
          { value: " kirmizi ", label: " Kırmızı ", archived: false },
          "bozuk" as never,
          { value: 5, label: null, archived: "yes" } as never,
        ],
        maxLength: 5,
        unit: "cm",
      },
    });
    expect(draft).toMatchObject({
      entity: "product.product",
      scope: "",
      key: "renk",
      label: "Renk",
      hint: "",
      required: false,
      showInList: true,
      showInPrint: false,
      showInExport: true,
      searchable: true,
      source: "user",
    });
    expect(draft.config).toEqual({
      currency: "TRY",
      maxLength: 500,
      multiline: false,
      unique: false,
      decimals: 0,
      min: null,
      max: null,
      unit: "",
      minDate: null,
      maxDate: null,
      choices: [
        { value: "kirmizi", label: "Kırmızı", archived: false },
        { value: "", label: "", archived: false },
        { value: "", label: "", archived: false },
      ],
      barcode: "code128",
    });
  });

  test("reads the switches strictly and searchability by type", () => {
    const draft = normalizeFieldInput({
      entity: "e.e",
      key: "en",
      label: "En",
      type: "number",
      required: "true" as never,
      showInList: false,
      showInPrint: true,
      showInExport: false,
      source: "package",
      config: {
        unit: " cm ",
        currency: " usd ",
        multiline: "x" as never,
        decimals: 1,
      },
    });
    expect(draft).toMatchObject({
      required: false,
      showInList: false,
      showInPrint: true,
      showInExport: false,
      searchable: false,
      source: "package",
    });
    expect(draft.config).toMatchObject({
      unit: "cm",
      currency: "TRY",
      decimals: 1,
    });
    expect(
      normalizeFieldInput({
        entity: "e.e",
        key: "a",
        label: "A",
        type: "money",
        config: { currency: " usd " },
      }).config.currency
    ).toBe("USD");
    expect(
      normalizeFieldInput({
        entity: "e.e",
        key: "a",
        label: "A",
        type: "text",
        searchable: false,
      }).searchable
    ).toBe(false);
    // A type from another program: no settings of its own, none searchable.
    const unknown = normalizeFieldInput({
      entity: "e.e",
      key: "a",
      label: "A",
      type: "weird" as never,
    });
    expect(unknown.searchable).toBe(false);
    expect(unknown.config.choices).toEqual([]);
    // Anything that crossed a process boundary as a non-text reads as empty.
    expect(
      normalizeFieldInput({
        entity: 5 as never,
        key: "a",
        label: "A",
        type: "text",
        config: { choices: "x" as never },
      }).entity
    ).toBe("");
  });
  test("a select's choices that are not a list read as none", () => {
    expect(
      normalizeFieldInput({
        entity: "e.e",
        key: "a",
        label: "A",
        type: "select",
        config: { choices: "x" as never },
      }).config.choices
    ).toEqual([]);
  });
});

describe("fieldKeyFromLabel", () => {
  test("folds Turkish letters, joins words with _, starts with a letter and avoids taken keys", () => {
    expect(fieldKeyFromLabel("Ruhsat No.")).toBe("ruhsat_no");
    expect(fieldKeyFromLabel("İĞNE Ağacı")).toBe("igne_agaci");
    expect(fieldKeyFromLabel("1. alan")).toBe("alan_1_alan");
    expect(fieldKeyFromLabel("___")).toBe("alan");
    expect(fieldKeyFromLabel("Ruhsat No", ["ruhsat_no", "ruhsat_no_2"])).toBe(
      "ruhsat_no_3"
    );
    const long = fieldKeyFromLabel("çok ".repeat(15));
    expect(long).toBe("cok_cok_cok_cok_cok_cok_cok_cok_cok_cok");
    expect(fieldKeyFromLabel("çok ".repeat(15), [long])).toBe(
      "cok_cok_cok_cok_cok_cok_cok_cok_cok_co_2"
    );
  });
});

describe("customFieldScope", () => {
  test("joins an entity and a record id, and refuses what the scope pattern does not take", () => {
    expect(customFieldScope("asset.type", "0193a3c4-7e21")).toBe(
      "asset.type:0193a3c4-7e21"
    );
    expect(() => customFieldScope("Bad", "x")).toThrow(TypeError);
    expect(() => customFieldScope("asset.type", "x y")).toThrow(/asset\.type/);
  });
});

describe("checkFieldDefinition", () => {
  test("a good field of every type passes", () => {
    for (const type of CUSTOM_FIELD_TYPES) {
      expect(
        codes({ key: "alan", type, config: { choices: COLOURS } })
      ).toEqual([]);
    }
    expect(BARCODE_KINDS).toEqual(["code128", "ean13", "ean8", "gs1", "any"]);
  });

  test("names, scope, label and hint", () => {
    expect(codes({ key: "a", type: "text", entity: "urun" })).toEqual([
      "ENTITY_INVALID",
    ]);
    expect(codes({ key: "a", type: "text", scope: "Bad Scope" })).toEqual([
      "SCOPE_INVALID",
    ]);
    expect(codes({ key: "a", type: "text", scope: "asset.type:01" })).toEqual(
      []
    );
    expect(codes({ key: "1a", type: "text" })).toEqual(["KEY_INVALID"]);
    expect(codes({ key: "a", type: "text", label: "" })).toEqual([
      "LABEL_EMPTY",
    ]);
    expect(codes({ key: "a", type: "text", label: "L".repeat(61) })).toEqual([
      "LABEL_TOO_LONG",
    ]);
    expect(codes({ key: "a", type: "text", hint: "h".repeat(201) })).toEqual([
      "HINT_TOO_LONG",
    ]);
    expect(codes({ key: "a", type: "weird" as never })).toEqual([
      "TYPE_INVALID",
    ]);
  });

  test("a key is unique among the fields a record sees and keeps one type across scopes", () => {
    const wide = field({ key: "renk", type: "text" });
    const scoped = field({ key: "kapak", type: "text", scope: "kitap" });
    const other = field({ key: "renk", type: "text", entity: "party.account" });
    expect(codes({ key: "renk", type: "text" }, [wide, other])).toEqual([
      "KEY_TAKEN",
    ]);
    expect(
      codes({ key: "renk", type: "text", scope: "kitap" }, [wide])
    ).toEqual(["KEY_TAKEN"]);
    expect(codes({ key: "kapak", type: "text" }, [scoped])).toEqual([
      "KEY_TAKEN",
    ]);
    expect(
      codes({ key: "kapak", type: "text", scope: "defter" }, [scoped])
    ).toEqual([]);
    expect(
      codes({ key: "kapak", type: "number", scope: "defter" }, [scoped])
    ).toEqual(["KEY_TYPE_CLASH"]);
  });

  test("an update keeps the parts that cannot change and every saved choice", () => {
    const colour = field({
      key: "renk",
      type: "select",
      config: { choices: COLOURS },
    });
    const draft = (patch: Partial<CustomFieldInput>) =>
      checkFieldDefinition(
        normalizeFieldInput({ ...colour, ...patch }),
        [colour],
        { previous: colour }
      ).map((problem) => `${problem.code}@${problem.path}`);
    expect(draft({})).toEqual([]);
    expect(draft({ source: "package" })).toEqual(["CHANGE_NOT_ALLOWED@key"]);
    expect(draft({ config: { choices: COLOURS.slice(0, 2) } })).toEqual([
      "CHOICE_REMOVED@config.choices",
    ]);
    const number = field({
      key: "en",
      type: "number",
      config: { decimals: 1 },
    });
    expect(
      checkFieldDefinition(
        normalizeFieldInput({ ...number, config: { decimals: 2 } }),
        [],
        {
          previous: number,
        }
      ).map((problem) => problem.path)
    ).toEqual(["config.decimals"]);
    const money = field({ key: "fiyat", type: "money" });
    expect(
      checkFieldDefinition(
        normalizeFieldInput({ ...money, config: { currency: "USD" } }),
        [],
        {
          previous: money,
        }
      ).map((problem) => problem.path)
    ).toEqual(["config.currency"]);
  });

  test("at most 100 active fields per entity", () => {
    const many = Array.from(
      { length: CUSTOM_FIELD_LIMITS.fieldsPerEntity },
      (_, index) => field({ key: `a${String(index)}`, type: "text" })
    );
    expect(codes({ key: "yeni", type: "text" }, many)).toEqual([
      "TOO_MANY_FIELDS",
    ]);
    const archived = [
      ...many.slice(1),
      field(
        { key: "z", type: "text" },
        { archivedAt: "2026-01-01T00:00:00.000Z" }
      ),
    ];
    expect(codes({ key: "yeni", type: "text" }, archived)).toEqual([]);
  });

  test("the settings of each type", () => {
    expect(codes({ key: "a", type: "text", config: { maxLength: 0 } })).toEqual(
      ["MAX_LENGTH_INVALID"]
    );
    expect(
      codes({ key: "a", type: "text", config: { maxLength: 10_001 } })
    ).toEqual(["MAX_LENGTH_INVALID"]);
    expect(
      codes({ key: "a", type: "text", config: { maxLength: 2.5 } })
    ).toEqual(["MAX_LENGTH_INVALID"]);
    expect(
      codes({ key: "a", type: "number", config: { decimals: 4 } })
    ).toEqual(["DECIMALS_INVALID"]);
    expect(
      codes({ key: "a", type: "number", config: { decimals: -1 } })
    ).toEqual(["DECIMALS_INVALID"]);
    expect(
      codes({ key: "a", type: "number", config: { decimals: 0.5 } })
    ).toEqual(["DECIMALS_INVALID"]);
    expect(
      codes({ key: "a", type: "number", config: { min: 5, max: 1 } })
    ).toEqual(["RANGE_INVALID"]);
    expect(codes({ key: "a", type: "number", config: { min: 1.5 } })).toEqual([
      "RANGE_INVALID",
    ]);
    expect(codes({ key: "a", type: "number", config: { max: 1e20 } })).toEqual([
      "RANGE_INVALID",
    ]);
    expect(
      codes({ key: "a", type: "number", config: { min: 1, max: 5 } })
    ).toEqual([]);
    expect(
      codes({ key: "a", type: "number", config: { unit: "u".repeat(13) } })
    ).toEqual(["UNIT_TOO_LONG"]);
    expect(
      codes({ key: "a", type: "money", config: { currency: "XXQ" } })
    ).toEqual(["CURRENCY_INVALID"]);
    expect(
      codes({ key: "a", type: "money", config: { min: 10, max: 1 } })
    ).toEqual(["RANGE_INVALID"]);
    expect(
      codes({ key: "a", type: "date", config: { minDate: "2026-02-30" } })
    ).toEqual(["DATE_RANGE_INVALID"]);
    expect(codes({ key: "a", type: "date", config: { maxDate: "x" } })).toEqual(
      ["DATE_RANGE_INVALID"]
    );
    expect(
      codes({
        key: "a",
        type: "date",
        config: { minDate: "2027-01-01", maxDate: "2026-01-01" },
      })
    ).toEqual(["DATE_RANGE_INVALID"]);
    expect(
      codes({
        key: "a",
        type: "date",
        config: { minDate: "2026-01-01", maxDate: "2027-01-01" },
      })
    ).toEqual([]);
    expect(codes({ key: "a", type: "select" })).toEqual(["CHOICES_EMPTY"]);
    expect(
      codes({
        key: "a",
        type: "select",
        config: { choices: [choice("x", "X", true)] },
      })
    ).toEqual(["CHOICES_EMPTY"]);
    expect(
      codes({
        key: "a",
        type: "multiSelect",
        config: {
          choices: Array.from({ length: 201 }, (_, i) =>
            choice(`c${String(i)}`, `C${String(i)}`)
          ),
        },
      })
    ).toEqual(["CHOICES_TOO_MANY"]);
    expect(
      codes({
        key: "a",
        type: "select",
        config: { choices: [choice("Bad", "X")] },
      })
    ).toEqual(["CHOICE_INVALID"]);
    expect(
      codes({
        key: "a",
        type: "select",
        config: { choices: [choice("x", "")] },
      })
    ).toEqual(["CHOICE_INVALID"]);
    expect(
      codes({
        key: "a",
        type: "select",
        config: { choices: [choice("x", "L".repeat(81))] },
      })
    ).toEqual(["CHOICE_INVALID"]);
    expect(
      codes({
        key: "a",
        type: "select",
        config: { choices: [choice("x", "X"), choice("x", "Y")] },
      })
    ).toEqual(["CHOICE_DUPLICATE"]);
    expect(
      codes({
        key: "a",
        type: "select",
        config: { choices: [choice("x", "Çiçek"), choice("y", "cicek")] },
      })
    ).toEqual(["CHOICE_DUPLICATE"]);
    expect(
      codes({ key: "a", type: "barcode", config: { barcode: "qr" as never } })
    ).toEqual(["BARCODE_KIND_INVALID"]);
  });

  test("messages come from the texts given", () => {
    const texts = {
      ...CUSTOM_FIELD_TEXTS,
      definition: { ...CUSTOM_FIELD_TEXTS.definition, LABEL_EMPTY: "Label!" },
    };
    expect(
      checkFieldDefinition(
        normalizeFieldInput({
          entity: "e.e",
          key: "a",
          label: "",
          type: "text",
        }),
        [],
        { texts }
      )
    ).toEqual([{ code: "LABEL_EMPTY", path: "label", message: "Label!" }]);
  });
});

describe("CustomFieldError", () => {
  test("carries the problems as fields, details.reason and details.problems", () => {
    const error = new CustomFieldError("INVALID", [
      { code: "LABEL_EMPTY", path: "label", message: "Alan adını yazın." },
    ]);
    expect(error).toMatchObject({
      name: "CustomFieldError",
      code: "INVALID",
      message: "Alan adını yazın.",
      fields: [{ field: "label", message: "Alan adını yazın." }],
      details: {
        reason: "invalid",
        problems: [
          { code: "LABEL_EMPTY", path: "label", message: "Alan adını yazın." },
        ],
      },
    });
    expect(
      new CustomFieldError("NOT_FOUND", [
        { code: "NOT_FOUND", path: "id", message: "m" },
      ]).details.reason
    ).toBe("fieldNotFound");
    expect(
      new CustomFieldError("WRONG_STATUS", [
        { code: "REMOVE_NOT_ALLOWED", path: "id", message: "m" },
      ]).details.reason
    ).toBe("removeNotAllowed");
    expect(isCustomFieldError(error)).toBe(true);
    expect(isCustomFieldError(new Error("x"))).toBe(false);
  });

  test("customFieldProblemsOf reads the problems back, also after a process boundary", () => {
    const error = new CustomFieldError("INVALID", [
      { code: "KEY_TAKEN", path: "key", message: "m" },
    ]);
    expect(customFieldProblemsOf(error)).toEqual([
      { code: "KEY_TAKEN", path: "key", message: "m" },
    ]);
    // Rebuilt by the bridge: a plain Error with the class's name, code, fields and details.
    const rebuilt = (problems: unknown): Error =>
      Object.assign(new Error("m"), {
        name: "CustomFieldError",
        code: "INVALID",
        fields: [],
        details: { problems },
      });
    expect(
      customFieldProblemsOf(
        rebuilt([
          { code: "KEY_TAKEN", path: "key", message: "m" },
          { code: 1 },
          null,
        ])
      )
    ).toEqual([{ code: "KEY_TAKEN", path: "key", message: "m" }]);
    expect(customFieldProblemsOf(rebuilt("x"))).toEqual([]);
    expect(customFieldProblemsOf(new Error("x"))).toEqual([]);
  });
});
