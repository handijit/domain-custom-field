import {
  formatDay,
  formatMoney,
  formatScaled,
  parseDecimal,
} from "@handijitcom/app-kit";
import { searchText } from "@handijitcom/data";
import { encodeLinear, isValidGs1 } from "@handijitcom/print";

import type { Kurus } from "@handijitcom/decimal";

import type {
  BarcodeKind,
  CustomFieldChoice,
  CustomFieldDraft,
  CustomFieldValue,
  ValueCheck,
  ValueProblemCode,
} from "../../types/field";
import type { CustomFieldTexts } from "../texts/custom-field.texts";
import { CUSTOM_FIELD_TEXTS } from "../texts/custom-field.texts";
import { readDay } from "./day";
import { currencyOf, minorDigitsOf, withoutCurrency } from "./money";

/** The parts of a field a value is checked against (a draft or a saved definition). */
type ValueField = Pick<
  CustomFieldDraft,
  "label" | "type" | "required" | "config"
>;

const YES = new Set([
  "evet",
  "e",
  "var",
  "1",
  "true",
  "yes",
  "y",
  "x",
  "dogru",
]);
const NO = new Set(["hayir", "h", "yok", "0", "false", "no", "n", "yanlis"]);

/** Separators of a multi-select value written as text: `;`, `|` or `,`. */
const LIST_SEPARATOR = /[;|,]/;

/** The longest barcode accepted: what Code 128 can print, and a sane cap for free codes. */
const MAX_BARCODE_LENGTH = 80;

/** GTIN lengths: GTIN-8, GTIN-12 (UPC-A), GTIN-13 (EAN-13), GTIN-14. */
const GTIN = /^(\d{8}|\d{12,14})$/;

const PRINTABLE_ASCII = /^[\x20-\x7e]+$/;
const CONTROL = /\p{Cc}/u;

/** A stored scaled value: a safe integer, else null. */
const wholeOrNull = (value: number): number | null =>
  Number.isSafeInteger(value) ? value + 0 : null;

/** The choice a stored or written value names: by its value first, else by its folded label. */
const findChoice = (
  choices: readonly CustomFieldChoice[],
  written: string
): CustomFieldChoice | undefined => {
  const trimmed = written.trim();
  const byValue = choices.find((choice) => choice.value === trimmed);
  if (byValue !== undefined) return byValue;
  const folded = searchText(trimmed);
  return folded === ""
    ? undefined
    : choices.find((choice) => searchText(choice.label) === folded);
};

/** Whether a value counts as nothing: absent, null, blank text, an empty list, or `false`. */
const isEmptyValue = (raw: unknown): boolean =>
  raw === undefined ||
  raw === null ||
  raw === false ||
  (typeof raw === "string" && raw.trim() === "") ||
  (Array.isArray(raw) && raw.length === 0);

/**
 * Reads and checks one value of `field`: what to store (undefined for an empty value, which is
 * not stored), or why it is refused. It takes the stored form (a whole number at the field's
 * scale: a number at its `decimals`, money in its currency's minor unit; an ISO day, a choice
 * value, a list of them, a boolean) and, for every type, what a user types: `1.250,75`,
 * `1.234,56 TL`, `31.12.2026`, a choice's label, `a; b` for several choices, `evet` and `hayır`.
 * Typed text past the scale is rounded half away from zero (`@handijitcom/decimal`).
 * A required yes/no field must be yes (a consent box). Uniqueness is the host's to check:
 * `validateCustomValues` takes its `isTaken`.
 */
const checkCustomValue = (
  field: ValueField,
  raw: unknown,
  texts: CustomFieldTexts = CUSTOM_FIELD_TEXTS
): ValueCheck => {
  const fail = (code: ValueProblemCode, limit?: string): ValueCheck => ({
    ok: false,
    code,
    message: texts.value[code]({
      label: field.label,
      ...(limit === undefined ? {} : { limit }),
    }),
  });
  const done = (value: CustomFieldValue): ValueCheck => ({ ok: true, value });

  if (isEmptyValue(raw)) {
    return field.required ? fail("REQUIRED") : { ok: true, value: undefined };
  }
  const { config } = field;
  switch (field.type) {
    case "text": {
      if (typeof raw !== "string") return fail("WRONG_TYPE");
      const text = raw.trim();
      return text.length > config.maxLength
        ? fail("TOO_LONG", formatScaled(config.maxLength, 0))
        : done(text);
    }
    case "number":
    case "money": {
      const isMoney = field.type === "money";
      const scale = isMoney ? minorDigitsOf(config) : config.decimals;
      let value: number | null;
      if (typeof raw === "number") value = wholeOrNull(raw);
      else if (typeof raw === "string")
        value = parseDecimal(
          isMoney ? withoutCurrency(raw, currencyOf(config)) : raw,
          scale
        );
      else return fail("WRONG_TYPE");
      if (value === null) return fail("NOT_A_NUMBER");
      const limit = (bound: number): string =>
        isMoney
          ? formatMoney(bound as Kurus, currencyOf(config))
          : formatScaled(bound, scale);
      if (config.min !== null && value < config.min)
        return fail("TOO_SMALL", limit(config.min));
      if (config.max !== null && value > config.max)
        return fail("TOO_LARGE", limit(config.max));
      return done(value);
    }
    case "date": {
      if (typeof raw !== "string") return fail("WRONG_TYPE");
      const day = readDay(raw);
      if (day === null) return fail("NOT_A_DATE");
      if (config.minDate !== null && day < config.minDate)
        return fail("TOO_EARLY", formatDay(config.minDate));
      if (config.maxDate !== null && day > config.maxDate)
        return fail("TOO_LATE", formatDay(config.maxDate));
      return done(day);
    }
    case "select": {
      if (typeof raw !== "string") return fail("WRONG_TYPE");
      const choice = findChoice(config.choices, raw);
      return choice === undefined ? fail("UNKNOWN_CHOICE") : done(choice.value);
    }
    case "multiSelect": {
      const written: unknown[] =
        typeof raw === "string"
          ? raw.split(LIST_SEPARATOR).filter((part) => part.trim() !== "")
          : Array.isArray(raw)
            ? raw
            : [];
      if (
        written.length === 0 ||
        written.some((part) => typeof part !== "string")
      )
        return fail("WRONG_TYPE");
      const picked = new Set<string>();
      for (const part of written as string[]) {
        const choice = findChoice(config.choices, part);
        if (choice === undefined) return fail("UNKNOWN_CHOICE");
        picked.add(choice.value);
      }
      // Stored in the order of the choices, so the same picks are always the same value.
      return done(
        config.choices
          .map((choice) => choice.value)
          .filter((value) => picked.has(value))
      );
    }
    case "boolean": {
      let yes: boolean | null = null;
      if (typeof raw === "boolean") yes = raw;
      else if (typeof raw === "number" && (raw === 0 || raw === 1))
        yes = raw === 1;
      else if (typeof raw === "string") {
        const word = searchText(raw);
        yes = YES.has(word) ? true : NO.has(word) ? false : null;
      }
      if (yes === null) return fail("NOT_YES_NO");
      if (!yes)
        return field.required
          ? fail("REQUIRED")
          : { ok: true, value: undefined };
      return done(true);
    }
    case "barcode": {
      let code: string;
      if (typeof raw === "string") code = raw.trim();
      else if (Number.isSafeInteger(raw) && (raw as number) >= 0)
        code = String(raw);
      else return fail("WRONG_TYPE");
      return checkBarcode(code, config.barcode, texts, fail) ?? done(code);
    }
    default:
      return fail("WRONG_TYPE");
  }
};

/** Why a barcode is refused, or null for a good one. */
const checkBarcode = (
  code: string,
  kind: BarcodeKind,
  texts: CustomFieldTexts,
  fail: (code: ValueProblemCode, limit?: string) => ValueCheck
): ValueCheck | null => {
  const kindName = texts.barcodeKinds[kind] ?? String(kind);
  if (code.length > MAX_BARCODE_LENGTH || CONTROL.test(code))
    return fail("BARCODE_INVALID", kindName);
  switch (kind) {
    case "any":
      return null;
    case "code128":
      return PRINTABLE_ASCII.test(code)
        ? null
        : fail("BARCODE_INVALID", kindName);
    case "gs1":
      if (!GTIN.test(code)) return fail("BARCODE_INVALID", kindName);
      return isValidGs1(code) ? null : fail("BARCODE_CHECK_DIGIT");
    case "ean13":
    case "ean8": {
      const length = kind === "ean13" ? 13 : 8;
      if (!new RegExp(`^\\d{${String(length)}}$`).test(code))
        return fail("BARCODE_INVALID", kindName);
      try {
        encodeLinear(kind, code);
        return null;
      } catch {
        return fail("BARCODE_CHECK_DIGIT");
      }
    }
    default:
      return fail("BARCODE_INVALID", kindName);
  }
};

export type { ValueField };
export { checkCustomValue, findChoice, isEmptyValue };
