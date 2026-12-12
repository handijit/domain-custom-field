import { createFormat } from "@handijitcom/app-kit";
import { describe, expect, test } from "vitest";

import {
  checkCustomValue,
  CUSTOM_FIELD_TEXTS,
  formatCustomValue,
  inputTextOf,
  parseCustomValues,
  serializeCustomValues,
  validateCustomValues,
} from "../../lib/index";
import type { ValueCheck, ValueField } from "../../lib/index";
import { dayOfDate, readDay } from "../../lib/shared/values/day";
import { currencyOf, withoutCurrency } from "../../lib/shared/values/money";
import { COLOURS, field } from "../support/fields";

const read = (target: ValueField, raw: unknown): unknown => {
  const check: ValueCheck = checkCustomValue(target, raw);
  return check.ok ? check.value : check.code;
};

const text = field({ key: "not", type: "text", config: { maxLength: 5 } });
const number = field({
  key: "en",
  type: "number",
  config: { decimals: 1, min: 0, max: 1000, unit: "cm" },
});
const money = field({
  key: "fiyat",
  type: "money",
  config: { min: 0, max: 1_000_00 },
});
const dollars = field({
  key: "usd",
  type: "money",
  config: { currency: "USD" },
});
const yen = field({ key: "yen", type: "money", config: { currency: "JPY" } });
const date = field({
  key: "tarih",
  type: "date",
  config: { minDate: "2026-01-01", maxDate: "2026-12-31" },
});
const colour = field({
  key: "renk",
  type: "select",
  config: { choices: COLOURS },
});
const colours = field({
  key: "renkler",
  type: "multiSelect",
  config: { choices: COLOURS },
});
const signed = field({ key: "imzali", type: "boolean" });
const consent = field({ key: "onay", type: "boolean", required: true });
const code = field({
  key: "kod",
  type: "barcode",
  config: { barcode: "code128" },
});

describe("checkCustomValue", () => {
  test("an empty value is no value, or REQUIRED", () => {
    for (const empty of [undefined, null, "", "  ", false, []]) {
      expect(checkCustomValue(text, empty)).toEqual({
        ok: true,
        value: undefined,
      });
    }
    expect(read({ ...text, required: true }, " ")).toBe("REQUIRED");
  });

  test("text", () => {
    expect(read(text, " abc ")).toBe("abc");
    expect(read(text, "abcdef")).toBe("TOO_LONG");
    expect(checkCustomValue(text, "abcdef")).toMatchObject({
      message: "Not en çok 5 karakter olabilir.",
    });
    expect(read(text, 5)).toBe("WRONG_TYPE");
  });

  test("number and money: stored whole numbers and what a user types", () => {
    expect(read(number, 125)).toBe(125);
    expect(read(number, -0)).toBe(0);
    expect(read(number, "12,5")).toBe(125);
    expect(read(number, "12,55")).toBe(126);
    expect(read(number, "100,1")).toBe("TOO_LARGE");
    expect(checkCustomValue(number, "100,1")).toMatchObject({
      message: "En en çok 100 olabilir.",
    });
    expect(read(number, "-1")).toBe("TOO_SMALL");
    expect(read(number, "abc")).toBe("NOT_A_NUMBER");
    expect(read(number, 12.5)).toBe("NOT_A_NUMBER");
    expect(read(number, true)).toBe("WRONG_TYPE");
    expect(read(money, "999,99 TL")).toBe(99_999);
    expect(read(dollars, "1.234,56")).toBe(123_456);
    expect(read(money, "₺ 12,50")).toBe(1250);
    expect(read(money, "12 TRY")).toBe(1200);
    expect(checkCustomValue(money, "2.000")).toMatchObject({
      code: "TOO_LARGE",
      message: expect.stringContaining("1.000,00"),
    });
    expect(read(money, "-1")).toBe("TOO_SMALL");
    expect(read(dollars, "50 USD")).toBe(5000);
    expect(read(dollars, "50,00 usd")).toBe(5000);
    expect(read(yen, "1.500 JPY")).toBe(1500);
  });

  test("date", () => {
    expect(read(date, "2026-12-31")).toBe("2026-12-31");
    expect(read(date, "31.12.2026")).toBe("2026-12-31");
    expect(read(date, "1/2/2026")).toBe("2026-02-01");
    expect(read(date, "29.02.2025")).toBe("NOT_A_DATE");
    expect(read(date, "2026-02-30")).toBe("NOT_A_DATE");
    expect(read(date, "31.12.2025")).toBe("TOO_EARLY");
    expect(checkCustomValue(date, "01.01.2027")).toMatchObject({
      code: "TOO_LATE",
      message: "Tarih 31.12.2026 tarihinden sonra olamaz.",
    });
    expect(read(date, 20261231)).toBe("WRONG_TYPE");
  });

  test("select and multi-select: a choice by its value or its label", () => {
    expect(read(colour, "kirmizi")).toBe("kirmizi");
    expect(read(colour, "KIRMIZI")).toBe("kirmizi");
    expect(read(colour, "Eski renk")).toBe("eski");
    expect(read(colour, "mor")).toBe("UNKNOWN_CHOICE");
    expect(read(colour, ["kirmizi"])).toBe("WRONG_TYPE");
    expect(read(colours, "Mavi; kirmizi")).toEqual(["kirmizi", "mavi"]);
    expect(read(colours, "mavi|mavi")).toEqual(["mavi"]);
    expect(read(colours, ["mavi"])).toEqual(["mavi"]);
    expect(read(colours, ["mor"])).toBe("UNKNOWN_CHOICE");
    expect(read(colours, [1])).toBe("WRONG_TYPE");
    expect(read(colours, " ; ")).toBe("WRONG_TYPE");
    expect(read(colours, 5)).toBe("WRONG_TYPE");
  });

  test("yes/no: words, 0 and 1; a required one must be yes", () => {
    expect(read(signed, "Evet")).toBe(true);
    expect(read(signed, 1)).toBe(true);
    expect(read(signed, "hayır")).toBeUndefined();
    expect(read(signed, 0)).toBeUndefined();
    expect(read(signed, "belki")).toBe("NOT_YES_NO");
    expect(read(signed, 2)).toBe("NOT_YES_NO");
    expect(read(consent, "hayır")).toBe("REQUIRED");
    expect(read(consent, true)).toBe(true);
  });

  test("barcode kinds and check digits", () => {
    const of = (
      barcode: "any" | "code128" | "ean13" | "ean8" | "gs1",
      raw: unknown
    ) => read({ ...code, config: { ...code.config, barcode } }, raw);
    expect(of("code128", " ABC-1 ")).toBe("ABC-1");
    expect(of("code128", "çok")).toBe("BARCODE_INVALID");
    expect(of("any", "çok")).toBe("çok");
    expect(of("any", "a\u0007b")).toBe("BARCODE_INVALID");
    expect(of("any", "X".repeat(81))).toBe("BARCODE_INVALID");
    expect(of("ean13", "4006381333931")).toBe("4006381333931");
    expect(of("ean13", 4006381333931)).toBe("4006381333931");
    expect(of("ean13", "4006381333932")).toBe("BARCODE_CHECK_DIGIT");
    expect(of("ean13", "400638133393")).toBe("BARCODE_INVALID");
    expect(of("ean8", "96385074")).toBe("96385074");
    expect(of("ean8", "96385075")).toBe("BARCODE_CHECK_DIGIT");
    expect(of("gs1", "00012345600012")).toBe("00012345600012");
    expect(of("gs1", "00012345600013")).toBe("BARCODE_CHECK_DIGIT");
    expect(of("gs1", "123")).toBe("BARCODE_INVALID");
    expect(of("qr" as never, "x")).toBe("BARCODE_INVALID");
    expect(of("ean13", -1)).toBe("WRONG_TYPE");
    expect(checkCustomValue(code, "ç")).toMatchObject({
      message: "Kod bu barkod biçimine uymuyor (Code 128).",
    });
  });

  test("a type the package does not know is refused", () => {
    expect(read({ ...text, type: "weird" as never }, "x")).toBe("WRONG_TYPE");
  });
});

describe("formatCustomValue and inputTextOf", () => {
  test("each type as the user reads it", () => {
    expect(formatCustomValue(text, "abc")).toBe("abc");
    expect(formatCustomValue(number, 125)).toBe("12,5 cm");
    expect(
      formatCustomValue(
        { ...number, config: { ...number.config, unit: "" } },
        125
      )
    ).toBe("12,5");
    expect(formatCustomValue(money, 99_999)).toBe("999,99 TL");
    expect(formatCustomValue(dollars, 5000)).toBe("50,00 USD");
    expect(formatCustomValue(date, "2026-12-31")).toBe("31.12.2026");
    expect(formatCustomValue(colour, "eski")).toBe("Eski renk");
    expect(formatCustomValue(colours, ["kirmizi", "mavi"])).toBe(
      "Kırmızı, Mavi"
    );
    expect(formatCustomValue(signed, true)).toBe("Evet");
    expect(formatCustomValue(signed, undefined)).toBe("Hayır");
    expect(formatCustomValue(text, undefined)).toBe("");
    expect(formatCustomValue(code, "ABC")).toBe("ABC");
  });

  test("a value that does not fit is shown as it is", () => {
    expect(formatCustomValue(colour, "mor")).toBe("mor (kaldırılmış seçenek)");
    expect(formatCustomValue(colours, ["mavi", "mor"])).toBe(
      "Mavi, mor (kaldırılmış seçenek)"
    );
    expect(formatCustomValue(number, "abc")).toBe("abc");
    expect(formatCustomValue(text, { a: 1 })).toBe('{"a":1}');
  });

  test("the program's formatters and texts", () => {
    const texts = { ...CUSTOM_FIELD_TEXTS, yes: "Yes" };
    expect(
      formatCustomValue(signed, true, { texts, format: createFormat() })
    ).toBe("Yes");
  });

  test("an input starts from what a user types", () => {
    expect(inputTextOf(number, 125)).toBe("12,5");
    expect(inputTextOf(money, 123_456)).toBe("1.234,56");
    expect(inputTextOf(number, "12,")).toBe("12,");
    expect(inputTextOf(date, "2026-12-31")).toBe("2026-12-31");
    expect(inputTextOf(text, undefined)).toBe("");
    expect(inputTextOf(text, null)).toBe("");
    expect(inputTextOf(signed, true)).toBe("true");
    expect(inputTextOf(number, 1.5)).toBe("1.5");
  });
});

describe("helpers", () => {
  test("currencies and days", () => {
    expect(currencyOf({ currency: "XXQ" })).toBe("TRY");
    expect(withoutCurrency("12 TL", "USD")).toBe("12");
    expect(readDay(" 2026-12-31 ")).toBe("2026-12-31");
    expect(readDay("31.12.2026")).toBe("2026-12-31");
    expect(readDay("31.12.0999")).toBe("0999-12-31");
    expect(readDay("x")).toBeNull();
    expect(dayOfDate(new Date("2026-12-31T00:00:00Z"))).toBe("2026-12-31");
    expect(dayOfDate(new Date("x"))).toBeNull();
    expect(dayOfDate(new Date("0500-01-01T00:00:00Z"))).toBeNull();
    expect(dayOfDate(new Date("+010000-01-01T00:00:00Z"))).toBeNull();
  });

  test("the JSON column: damaged text reads as no values; keys are written sorted", () => {
    expect(parseCustomValues(null)).toEqual({});
    expect(parseCustomValues(undefined)).toEqual({});
    expect(parseCustomValues("")).toEqual({});
    expect(parseCustomValues("{")).toEqual({});
    expect(parseCustomValues("[]")).toEqual({});
    expect(parseCustomValues("5")).toEqual({});
    expect(parseCustomValues('{"b":1,"a":[2]}')).toEqual({ a: [2], b: 1 });
    expect(serializeCustomValues({ b: 1, a: "x", c: undefined })).toBe(
      '{"a":"x","b":1}'
    );
  });
  test("odd inputs: a choice written as punctuation, the year 0, messages without a limit", () => {
    expect(read(colour, "-")).toBe("UNKNOWN_CHOICE");
    expect(readDay("01.01.0000")).toBe("0000-01-01");
    const context = { label: "X" };
    expect(
      (
        [
          "TOO_LONG",
          "TOO_SMALL",
          "TOO_LARGE",
          "TOO_EARLY",
          "TOO_LATE",
          "BARCODE_INVALID",
        ] as const
      ).map((code) => CUSTOM_FIELD_TEXTS.value[code](context))
    ).toEqual([
      "X en çok  karakter olabilir.",
      "X en az  olabilir.",
      "X en çok  olabilir.",
      "X  tarihinden önce olamaz.",
      "X  tarihinden sonra olamaz.",
      "X bu barkod biçimine uymuyor ().",
    ]);
  });
});

describe("validateCustomValues", () => {
  test("merges the read values over the previous ones and keeps keys no form shows", () => {
    const archived = field(
      { key: "eski", type: "text" },
      { archivedAt: "2026-01-01T00:00:00.000Z" }
    );
    const result = validateCustomValues(
      [number, colour, text, archived],
      { en: "12,5", renk: "", not: "x" },
      {
        previous: { renk: "mavi", eski: "dur", baska: 1 },
      }
    );
    expect(result).toEqual({
      ok: true,
      values: { en: 125, eski: "dur", baska: 1, not: "x" },
    });
  });

  test("collects every refused value and checks uniqueness through the host", () => {
    const unique = field({
      key: "seri",
      type: "text",
      config: { unique: true },
    });
    const seen: unknown[] = [];
    const result = validateCustomValues(
      [number, unique, text],
      { en: "abc", seri: "S1", not: "abcdef" },
      {
        isTaken: (target, value) => {
          seen.push([target.key, value]);
          return true;
        },
      }
    );
    expect(seen).toEqual([["seri", "S1"]]);
    expect(result).toEqual({
      ok: false,
      errors: {
        en: "En sayı olarak okunamadı. Örnek: 1.250,75",
        seri: "Seri başka bir kayıtta kullanılıyor; her kayıtta farklı olmalı.",
        not: "Not en çok 5 karakter olabilir.",
      },
      values: {},
    });
    expect(validateCustomValues([unique], { seri: "S1" })).toEqual({
      ok: true,
      values: { seri: "S1" },
    });
  });
});
