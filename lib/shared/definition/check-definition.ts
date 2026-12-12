import { isCalendarDate, searchText } from "@handijitcom/data";
import { isCurrencyCode } from "@handijitcom/tr-codes";

import type {
  CustomFieldDefinition,
  CustomFieldDraft,
  FieldProblem,
  FieldProblemCode,
} from "../../types/field";
import type { CustomFieldTexts } from "../texts/custom-field.texts";
import { CUSTOM_FIELD_TEXTS } from "../texts/custom-field.texts";
import {
  BARCODE_KINDS,
  CUSTOM_FIELD_ENTITY_PATTERN,
  CUSTOM_FIELD_KEY_PATTERN,
  CUSTOM_FIELD_SCOPE_PATTERN,
  isFieldType,
  LIMITS,
} from "./field-rules";

/** Options of `checkFieldDefinition`. */
type CheckDefinitionOptions = {
  /** The saved field this draft would replace (an update); absent for a new field. */
  previous?: CustomFieldDefinition;
  texts?: CustomFieldTexts;
};

const isNullableSafeInteger = (value: unknown): value is number | null =>
  value === null || Number.isSafeInteger(value);

/** Whether two fields share their storage: same entity and a scope of one covers the other. */
const overlaps = (a: CustomFieldDraft, b: CustomFieldDraft): boolean =>
  a.entity === b.entity &&
  (a.scope === b.scope || a.scope === "" || b.scope === "");

/**
 * Every reason `draft` cannot be saved next to `siblings` (the other saved fields of its entity,
 * archived ones too), or an empty list. A key is unique among the fields a record of the scope
 * sees (its scope's and the entity-wide ones); the same key in two scopes must keep one type, so
 * a list column or a filter over every record reads one kind of value. On an update (`previous`)
 * the entity, the scope, the key, the type and the source cannot change, and no saved choice may
 * go (archive it instead): records may hold it. Nor may a number's decimals or a money field's
 * currency: the stored values are whole numbers in that scale.
 */
const checkFieldDefinition = (
  draft: CustomFieldDraft,
  siblings: readonly CustomFieldDefinition[],
  { previous, texts = CUSTOM_FIELD_TEXTS }: CheckDefinitionOptions = {}
): FieldProblem[] => {
  const problems: FieldProblem[] = [];
  const add = (code: FieldProblemCode, path: string): void => {
    problems.push({ code, path, message: texts.definition[code] });
  };
  const others = siblings.filter(
    (field) =>
      field.entity === draft.entity &&
      (previous === undefined || field.id !== previous.id)
  );

  if (!CUSTOM_FIELD_ENTITY_PATTERN.test(draft.entity))
    add("ENTITY_INVALID", "entity");
  if (draft.scope !== "" && !CUSTOM_FIELD_SCOPE_PATTERN.test(draft.scope))
    add("SCOPE_INVALID", "scope");
  if (!CUSTOM_FIELD_KEY_PATTERN.test(draft.key)) {
    add("KEY_INVALID", "key");
  } else if (
    others.some((field) => field.key === draft.key && overlaps(field, draft))
  ) {
    add("KEY_TAKEN", "key");
  } else if (
    others.some((field) => field.key === draft.key && field.type !== draft.type)
  ) {
    add("KEY_TYPE_CLASH", "key");
  }
  if (draft.label === "") add("LABEL_EMPTY", "label");
  else if (draft.label.length > LIMITS.label) add("LABEL_TOO_LONG", "label");
  if (draft.hint.length > LIMITS.hint) add("HINT_TOO_LONG", "hint");

  if (previous !== undefined) {
    if (
      draft.entity !== previous.entity ||
      draft.scope !== previous.scope ||
      draft.key !== previous.key ||
      draft.type !== previous.type ||
      draft.source !== previous.source
    ) {
      add("CHANGE_NOT_ALLOWED", "key");
    } else if (
      (draft.type === "number" &&
        draft.config.decimals !== previous.config.decimals) ||
      (draft.type === "money" &&
        draft.config.currency !== previous.config.currency)
    ) {
      add(
        "CHANGE_NOT_ALLOWED",
        draft.type === "number" ? "config.decimals" : "config.currency"
      );
    }
    const kept = new Set(draft.config.choices.map((choice) => choice.value));
    if (previous.config.choices.some((choice) => !kept.has(choice.value)))
      add("CHOICE_REMOVED", "config.choices");
  } else if (
    others.filter((field) => field.archivedAt === null).length >=
    LIMITS.fieldsPerEntity
  ) {
    add("TOO_MANY_FIELDS", "entity");
  }

  const { config } = draft;
  // Bounds are whole numbers in the stored scale (data contract §4.1).
  const checkRange = (): void => {
    if (
      !isNullableSafeInteger(config.min) ||
      !isNullableSafeInteger(config.max) ||
      (config.min !== null && config.max !== null && config.min > config.max)
    )
      add("RANGE_INVALID", "config.min");
  };
  switch (isFieldType(draft.type) ? draft.type : null) {
    case "text":
      if (
        !Number.isInteger(config.maxLength) ||
        config.maxLength < 1 ||
        config.maxLength > LIMITS.maxLength
      )
        add("MAX_LENGTH_INVALID", "config.maxLength");
      break;
    case "number":
      if (
        !Number.isInteger(config.decimals) ||
        config.decimals < 0 ||
        config.decimals > LIMITS.decimals
      )
        add("DECIMALS_INVALID", "config.decimals");
      checkRange();
      if (config.unit.length > LIMITS.unit) add("UNIT_TOO_LONG", "config.unit");
      break;
    case "money":
      if (!isCurrencyCode(config.currency))
        add("CURRENCY_INVALID", "config.currency");
      checkRange();
      break;
    case "date":
      if (
        (config.minDate !== null && !isCalendarDate(config.minDate)) ||
        (config.maxDate !== null && !isCalendarDate(config.maxDate)) ||
        (config.minDate !== null &&
          config.maxDate !== null &&
          config.minDate > config.maxDate)
      )
        add("DATE_RANGE_INVALID", "config.minDate");
      break;
    case "select":
    case "multiSelect": {
      const { choices } = config;
      if (choices.length > LIMITS.choices) {
        add("CHOICES_TOO_MANY", "config.choices");
        break;
      }
      if (choices.every((choice) => choice.archived))
        add("CHOICES_EMPTY", "config.choices");
      if (
        choices.some(
          (choice) =>
            !CUSTOM_FIELD_KEY_PATTERN.test(choice.value) ||
            choice.label === "" ||
            choice.label.length > LIMITS.choiceLabel
        )
      ) {
        add("CHOICE_INVALID", "config.choices");
      }
      const values = new Set(choices.map((choice) => choice.value));
      const labels = new Set(choices.map((choice) => searchText(choice.label)));
      if (values.size < choices.length || labels.size < choices.length)
        add("CHOICE_DUPLICATE", "config.choices");
      break;
    }
    case "barcode":
      if (!BARCODE_KINDS.includes(config.barcode))
        add("BARCODE_KIND_INVALID", "config.barcode");
      break;
    case "boolean":
      break;
    case null:
      add("TYPE_INVALID", "type");
      break;
  }
  return problems;
};

export type { CheckDefinitionOptions };
export { checkFieldDefinition };
