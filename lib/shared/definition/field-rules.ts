import { BASE_CURRENCY } from "@handijitcom/decimal";
import { foldTurkish } from "@handijitcom/tr";

import type {
  BarcodeKind,
  CustomFieldConfig,
  CustomFieldDraft,
  CustomFieldInput,
  CustomFieldType,
} from "../../types/field";

/** Every field type, in the order the editor offers them. */
const CUSTOM_FIELD_TYPES: readonly CustomFieldType[] = [
  "text",
  "number",
  "money",
  "date",
  "select",
  "multiSelect",
  "boolean",
  "barcode",
];

/** Every barcode kind, in the order the editor offers them. */
const BARCODE_KINDS: readonly BarcodeKind[] = [
  "code128",
  "ean13",
  "ean8",
  "gs1",
  "any",
];

/**
 * A key and a choice value: a lower-case letter, then lower-case letters, digits and `_`, at
 * most 40 characters. Such a name is safe as a JSON path step and as part of an SQL identifier.
 */
const CUSTOM_FIELD_KEY_PATTERN = /^[a-z][a-z0-9_]{0,39}$/;

/**
 * An entity, as the data contract names one (§3.2): a package's short name, a dot and the
 * entity's name, `product.product`, `party.account`, `asset.asset`.
 */
const CUSTOM_FIELD_ENTITY_PATTERN =
  /^[a-z][a-z0-9]{0,23}\.[a-z][a-z0-9_]{0,39}$/;

/**
 * A scope: a plain name (a file type: `dava`), or an entity and a record's id after a colon
 * (`asset.type:0193a3c4-7e21-7a3b-9c4d-2f1e0b9a8c71`), the record that types the records the
 * field belongs to.
 */
const CUSTOM_FIELD_SCOPE_PATTERN =
  /^(?:[a-z][a-z0-9_]{0,39}|[a-z][a-z0-9]{0,23}\.[a-z][a-z0-9_]{0,39}:[0-9a-z][0-9a-z_-]{0,63})$/;

/**
 * The prefix of a custom field's key wherever it meets the host's own names: an import field
 * key, a list column key, a sort key (`custom.renk`).
 */
const CUSTOM_FIELD_PREFIX = "custom.";

/** The limits a definition is checked against (lengths in characters). */
const LIMITS = {
  label: 60,
  hint: 200,
  unit: 12,
  choiceLabel: 80,
  choices: 200,
  maxLength: 10_000,
  defaultMaxLength: 500,
  fieldsPerEntity: 100,
  decimals: 3,
} as const;

const DEFAULT_CONFIG: CustomFieldConfig = {
  currency: BASE_CURRENCY,
  maxLength: LIMITS.defaultMaxLength,
  multiline: false,
  unique: false,
  decimals: 0,
  min: null,
  max: null,
  unit: "",
  minDate: null,
  maxDate: null,
  choices: [],
  barcode: "code128",
};

/** The settings each type reads; the others stay at their neutral value. */
const CONFIG_KEYS: Record<
  CustomFieldType,
  readonly (keyof CustomFieldConfig)[]
> = {
  text: ["maxLength", "multiline", "unique"],
  number: ["decimals", "min", "max", "unit"],
  money: ["min", "max", "currency"],
  date: ["minDate", "maxDate"],
  select: ["choices"],
  multiSelect: ["choices"],
  boolean: [],
  barcode: ["barcode", "unique"],
};

/** Types whose values are words a user searches for. */
const SEARCHABLE_BY_DEFAULT = new Set<CustomFieldType>([
  "text",
  "barcode",
  "select",
  "multiSelect",
]);

/** A text setting trimmed; anything that is not text (it crossed a process boundary) is empty. */
const trimmed = (value: unknown): string =>
  typeof value === "string" ? value.trim() : "";

const isFieldType = (value: unknown): value is CustomFieldType =>
  typeof value === "string" &&
  (CUSTOM_FIELD_TYPES as readonly string[]).includes(value);

/** The settings of `type`, from `config`, with every other setting at its neutral value. */
const normalizeConfig = (
  type: CustomFieldType,
  config: Partial<CustomFieldConfig> = {}
): CustomFieldConfig => {
  const normalized: CustomFieldConfig = { ...DEFAULT_CONFIG, choices: [] };
  const keys = isFieldType(type) ? CONFIG_KEYS[type] : [];
  for (const key of keys) {
    const value = config[key];
    if (value !== undefined) Object.assign(normalized, { [key]: value });
  }
  // What crossed a process boundary may be anything: a malformed choice becomes an empty one,
  // which the check refuses, instead of a throw here.
  const choices: unknown[] = Array.isArray(normalized.choices)
    ? normalized.choices
    : [];
  normalized.choices = choices.map((choice) => {
    const {
      value = "",
      label = "",
      archived,
    } = typeof choice === "object" && choice !== null
      ? (choice as Partial<Record<string, unknown>>)
      : {};
    return {
      value: typeof value === "string" ? value.trim() : "",
      label: typeof label === "string" ? label.trim() : "",
      archived: archived === true,
    };
  });
  normalized.unit = trimmed(normalized.unit);
  normalized.currency = trimmed(normalized.currency).toUpperCase();
  normalized.multiline = normalized.multiline === true;
  normalized.unique = normalized.unique === true;
  return normalized;
};

/**
 * A field as given by the host, with every setting filled: texts trimmed, the key folded to
 * lower case (`Renk` → `renk`, data contract §8.4), the switches at their defaults, the settings
 * its type does not read dropped. It does not check anything; `checkFieldDefinition` does.
 */
const normalizeFieldInput = (input: CustomFieldInput): CustomFieldDraft => ({
  entity: trimmed(input.entity),
  scope: trimmed(input.scope),
  key: foldTurkish(trimmed(input.key)),
  label: trimmed(input.label),
  type: input.type,
  hint: trimmed(input.hint),
  required: input.required === true,
  showInList: input.showInList !== false,
  showInPrint: input.showInPrint === true,
  showInExport: input.showInExport !== false,
  searchable:
    typeof input.searchable === "boolean"
      ? input.searchable
      : SEARCHABLE_BY_DEFAULT.has(input.type),
  config: normalizeConfig(input.type, input.config),
  source: input.source === "package" ? "package" : "user",
});

/**
 * A key for a field named `label`: its Turkish letters folded, anything else as `_`, starting
 * with a letter (`alan_` before a leading digit), at most 40 characters, and different from
 * every key in `taken` (`_2`, `_3` … appended). "Ruhsat No." → `ruhsat_no`.
 */
const fieldKeyFromLabel = (
  label: string,
  taken: Iterable<string> = []
): string => {
  const used = new Set(taken);
  let base = foldTurkish(label)
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  if (base === "") base = "alan";
  if (!/^[a-z]/.test(base)) base = `alan_${base}`;
  base = base.slice(0, 40).replace(/_+$/, "");
  if (!used.has(base)) return base;
  for (let suffix = 2; ; suffix += 1) {
    const tail = `_${String(suffix)}`;
    const candidate = `${base.slice(0, 40 - tail.length)}${tail}`;
    if (!used.has(candidate)) return candidate;
  }
};

/**
 * The scope of the fields of records typed by another record: `customFieldScope("asset.type",
 * typeId)` → `asset.type:<typeId>` (an asset type's own fields). Throws `TypeError` for an entity
 * or an id the scope pattern does not take.
 */
const customFieldScope = (entity: string, id: string): string => {
  const scope = `${entity}:${id}`;
  if (
    !CUSTOM_FIELD_ENTITY_PATTERN.test(entity) ||
    !CUSTOM_FIELD_SCOPE_PATTERN.test(scope)
  )
    throw new TypeError(
      `customFieldScope: an entity (\`asset.type\`) and an id of letters, digits, - and _ are expected, received ${JSON.stringify(scope)}`
    );
  return scope;
};

export {
  BARCODE_KINDS,
  CUSTOM_FIELD_ENTITY_PATTERN,
  CUSTOM_FIELD_KEY_PATTERN,
  CUSTOM_FIELD_SCOPE_PATTERN,
  customFieldScope,
  CUSTOM_FIELD_PREFIX,
  CUSTOM_FIELD_TYPES,
  fieldKeyFromLabel,
  isFieldType,
  LIMITS,
  normalizeConfig,
  normalizeFieldInput,
};
