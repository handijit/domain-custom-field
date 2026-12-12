import type { Id } from "@handijitcom/data";

/** A field definition's id: a UUIDv7 (`customfield_definition.id`). */
type CustomFieldId = Id<"customfield.definition">;
/** The kinds of field a user may add to a record. */
type CustomFieldType =
  | "text"
  | "number"
  | "money"
  | "date"
  | "select"
  | "multiSelect"
  | "boolean"
  | "barcode";
/**
 * What a barcode field accepts: `any` printable text, what Code 128 can print, an EAN-13, an
 * EAN-8, or any GS1 trade item number (GTIN-8, GTIN-12, GTIN-13, GTIN-14) with its check digit.
 */
type BarcodeKind = "any" | "code128" | "ean13" | "ean8" | "gs1";
/** Who made a field: the user, or the program's sector package (which the user cannot delete). */
type CustomFieldSource = "user" | "package";
/** One choice of a select or multi-select field. */
type CustomFieldChoice = {
  /** What is stored: lower-case letters, digits and `_`; never changes once saved. */
  value: string;
  /** What the user sees. */
  label: string;
  /** No longer offered for new values; values that hold it still show its label. */
  archived: boolean;
};
/**
 * The settings of a field. One shape for every type; `normalizeFieldInput` keeps only what the
 * field's type reads and fills the rest with the neutral value.
 */
type CustomFieldConfig = {
  /** text: the longest value (characters). Default 500. */
  maxLength: number;
  /** text: a multi-line box instead of a one-line input. */
  multiline: boolean;
  /** text and barcode: no two records hold the same value (the host checks with `isTaken`). */
  unique: boolean;
  /**
   * number: decimal places kept, 0 to 3; the value is stored as a whole number at this scale
   * (12,5 cm at 1 place is `125`). It cannot change once the field is saved.
   */
  decimals: number;
  /**
   * number and money: the smallest value allowed, in the stored scale (number: at `decimals`;
   * money: in the minor unit of `currency`).
   */
  min: number | null;
  /** number and money: the largest value allowed, in the stored scale. */
  max: number | null;
  /**
   * money: the field's currency (a `@handijitcom/tr-codes` code, `TRY` by default); the value is
   * a `Kurus` in its minor unit. A second currency is a second field. It cannot change once the
   * field is saved.
   */
  currency: string;
  /** number: the unit written after the value ("cm", "kg"). */
  unit: string;
  /** date: the earliest day allowed (`YYYY-MM-DD`). */
  minDate: string | null;
  /** date: the latest day allowed (`YYYY-MM-DD`). */
  maxDate: string | null;
  /** select and multiSelect: the choices, in the order they are offered. */
  choices: CustomFieldChoice[];
  /** barcode: what the field accepts. */
  barcode: BarcodeKind;
};
/**
 * A field as the host program gives it to be created: everything but `entity`, `key`, `label`
 * and `type` is optional and takes its default.
 */
type CustomFieldInput = {
  /**
   * The kind of record the field belongs to, as the data contract names an entity:
   * `<package short name>.<entity>` (`product.product`, `party.account`, `asset.asset`).
   */
  entity: string;
  /**
   * The subtype of record the field is limited to, or `""` for every record of the entity.
   * A plain name (a file type: `dava`) or a record of another package that types the record
   * (`asset.type:<id>`, `customFieldScope("asset.type", id)`). Default `""`.
   */
  scope?: string;
  /**
   * The property the value is kept under in the record's JSON column: folded to lower case
   * (`Renk` → `renk`), then letters, digits and `_`.
   */
  key: string;
  label: string;
  type: CustomFieldType;
  /** One sentence under the input. */
  hint?: string;
  required?: boolean;
  /** A column of the record list (and so a filter and a sort). Default true. */
  showInList?: boolean;
  /** A line of the record's printouts and labels. Default false. */
  showInPrint?: boolean;
  /** A column of the record list's Excel and CSV export. Default true. */
  showInExport?: boolean;
  /** Part of the record's search text. Default true for text, barcode and select types. */
  searchable?: boolean;
  config?: Partial<CustomFieldConfig>;
  /** Default `user`. */
  source?: CustomFieldSource;
};
/** A field with every setting filled: what is checked, stored and given to the editor. */
type CustomFieldDraft = {
  entity: string;
  scope: string;
  key: string;
  label: string;
  type: CustomFieldType;
  hint: string;
  required: boolean;
  showInList: boolean;
  showInPrint: boolean;
  showInExport: boolean;
  searchable: boolean;
  config: CustomFieldConfig;
  source: CustomFieldSource;
};
/** A saved field. */
type CustomFieldDefinition = CustomFieldDraft & {
  id: CustomFieldId;
  /** The optimistic lock (data contract §2.4): every write names the version it read. */
  version: number;
  /** Its place among the fields of its entity (0 first). */
  position: number;
  /** When it was archived (an ISO 8601 UTC instant), or null for a field in use. */
  archivedAt: string | null;
  /** ISO 8601 UTC instants. */
  createdAt: string;
  updatedAt: string;
};
/**
 * What may change in a saved field: neither its entity, scope, key, type nor source, nor a
 * number's decimals or a money field's currency (the stored values are in their scale).
 */
type CustomFieldPatch = {
  label?: string;
  hint?: string;
  required?: boolean;
  showInList?: boolean;
  showInPrint?: boolean;
  showInExport?: boolean;
  searchable?: boolean;
  config?: Partial<CustomFieldConfig>;
};
/**
 * A stored value: what the record's JSON column holds under a field's key. A number is a whole
 * number at the field's `decimals` scale, money a `Kurus` of the field's currency, a date
 * `YYYY-MM-DD`, a choice its value, several choices a list of values, yes `true`.
 */
type CustomFieldValue = string | number | boolean | string[];
/**
 * The record's JSON column as an object: field key → value. Keys of archived fields and of
 * fields of another scope are kept as they are.
 */
type CustomFieldValues = Record<string, unknown>;
/** Why a definition cannot be saved, by setting. */
type FieldProblemCode =
  | "ENTITY_INVALID"
  | "SCOPE_INVALID"
  | "KEY_INVALID"
  | "KEY_TAKEN"
  | "KEY_TYPE_CLASH"
  | "LABEL_EMPTY"
  | "LABEL_TOO_LONG"
  | "HINT_TOO_LONG"
  | "TYPE_INVALID"
  | "MAX_LENGTH_INVALID"
  | "DECIMALS_INVALID"
  | "RANGE_INVALID"
  | "UNIT_TOO_LONG"
  | "DATE_RANGE_INVALID"
  | "CHOICES_EMPTY"
  | "CHOICES_TOO_MANY"
  | "CHOICE_INVALID"
  | "CHOICE_DUPLICATE"
  | "CHOICE_REMOVED"
  | "BARCODE_KIND_INVALID"
  | "CURRENCY_INVALID"
  | "TOO_MANY_FIELDS"
  | "CHANGE_NOT_ALLOWED"
  | "REMOVE_NOT_ALLOWED"
  | "NOT_FOUND";
/** One reason a definition cannot be saved. */
type FieldProblem = {
  code: FieldProblemCode;
  /** The setting it is about (`label`, `key`, `config.choices`). */
  path: string;
  /** For the user, in Turkish by default. */
  message: string;
};
/** Why a value cannot be saved. */
type ValueProblemCode =
  | "REQUIRED"
  | "WRONG_TYPE"
  | "TOO_LONG"
  | "NOT_A_NUMBER"
  | "TOO_SMALL"
  | "TOO_LARGE"
  | "NOT_A_DATE"
  | "TOO_EARLY"
  | "TOO_LATE"
  | "UNKNOWN_CHOICE"
  | "NOT_YES_NO"
  | "BARCODE_INVALID"
  | "BARCODE_CHECK_DIGIT"
  | "TAKEN";
/** The reading of one value: the value to store (undefined for empty), or why it is refused. */
type ValueCheck =
  | {
      ok: true;
      value: CustomFieldValue | undefined;
    }
  | {
      ok: false;
      code: ValueProblemCode;
      message: string;
    };

export type {
  BarcodeKind,
  CustomFieldChoice,
  CustomFieldConfig,
  CustomFieldDefinition,
  CustomFieldDraft,
  CustomFieldId,
  CustomFieldInput,
  CustomFieldPatch,
  CustomFieldSource,
  CustomFieldType,
  CustomFieldValue,
  CustomFieldValues,
  FieldProblem,
  FieldProblemCode,
  ValueCheck,
  ValueProblemCode,
};
