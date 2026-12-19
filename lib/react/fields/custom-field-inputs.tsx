import type {
  CustomFieldChoice,
  CustomFieldDefinition,
  CustomFieldValues,
} from "@handijitcom/domain-custom-field";
import {
  activeFields,
  checkCustomValue,
  inputTextOf,
} from "@handijitcom/domain-custom-field";
import {
  Checkbox,
  ChipGroup,
  DateField,
  Field,
  Input,
  Select,
  Textarea,
} from "@handijitcom/ui";
import { useState } from "react";
import type { ReactElement } from "react";

import { useCustomFieldTexts } from "../texts-context";

/** Props of `CustomFieldInputs`. */
type CustomFieldInputsProps = {
  /** The entity's fields (archived ones and other scopes' are skipped). */
  fields: readonly CustomFieldDefinition[];
  /** The record's subtype; default `""` (the entity-wide fields only). */
  scope?: string;
  /**
   * The record's values: its JSON column as saved, then what the user changed. A number, money
   * or date field holds the typed text until `validateCustomValues` reads it on save.
   */
  values: CustomFieldValues;
  /** Called with every change: the same object with one key changed or removed. */
  onChange: (values: CustomFieldValues) => void;
  /** The messages of a refused save (`validateCustomValues`), by field key. */
  errors?: Readonly<Record<string, string>>;
  /** Shown and focusable, not editable (the license is not in force). */
  isReadOnly?: boolean;
  isDisabled?: boolean;
  /** The prefix of the inputs' ids (`<prefix>-<key>`); default `custom-field`. */
  idPrefix?: string;
  testId?: string;
};

/** The choices to offer: the active ones, and an archived one only while the value holds it. */
const offeredChoices = (
  choices: readonly CustomFieldChoice[],
  held: readonly string[]
): CustomFieldChoice[] =>
  choices.filter((choice) => !choice.archived || held.includes(choice.value));

/**
 * The inputs of a record's custom fields, in their order, built from @handijitcom/ui's `Field`,
 * `Input`, `Textarea`, `DateField`, `Select`, `ChipGroup` and `Checkbox`, so they sit in the
 * host's own form as its other fields do. Controlled: `values` in, `onChange` out. A value is
 * checked when its input loses focus (a choice when it changes); `errors` of a save show at
 * once.
 */
const CustomFieldInputs = ({
  fields,
  scope = "",
  values,
  onChange,
  errors = {},
  isReadOnly = false,
  isDisabled = false,
  idPrefix = "custom-field",
  testId,
}: CustomFieldInputsProps): ReactElement | null => {
  const texts = useCustomFieldTexts();
  const [touched, setTouched] = useState<ReadonlySet<string>>(new Set());
  const shown = activeFields(fields, scope);
  if (shown.length === 0) return null;

  const touch = (key: string): void => {
    setTouched((previous) =>
      previous.has(key) ? previous : new Set([...previous, key])
    );
  };
  const set = (key: string, next: unknown): void => {
    const changed: CustomFieldValues = { ...values };
    const isEmpty =
      next === undefined ||
      next === "" ||
      next === false ||
      (Array.isArray(next) && next.length === 0);
    if (isEmpty) delete changed[key];
    else changed[key] = next;
    onChange(changed);
  };
  const errorOf = (field: CustomFieldDefinition): string | undefined => {
    const given = errors[field.key];
    if (given !== undefined) return given;
    if (!touched.has(field.key)) return undefined;
    const check = checkCustomValue(field, values[field.key], texts);
    return check.ok ? undefined : check.message;
  };

  return (
    <div className="hd-custom-field-form" data-testid={testId}>
      {shown.map((field) => {
        const id = `${idPrefix}-${field.key}`;
        const value = values[field.key];
        const error = errorOf(field);
        const hint = field.hint === "" ? undefined : field.hint;
        const common = {
          isRequired: field.required,
          requiredLabel: texts.form.requiredLabel,
        };

        if (field.type === "boolean") {
          return (
            <div className="hd-custom-field-form__wide" key={field.key}>
              <Checkbox
                id={id}
                label={field.label}
                hint={hint}
                error={error}
                checked={value === true}
                disabled={isDisabled}
                readOnly={isReadOnly}
                required={field.required}
                onChange={(event) => {
                  if (isReadOnly) return;
                  set(field.key, event.currentTarget.checked);
                  touch(field.key);
                }}
              />
            </div>
          );
        }

        if (field.type === "select") {
          const held = typeof value === "string" ? [value] : [];
          const options = offeredChoices(field.config.choices, held).map(
            (choice) => ({ value: choice.value, label: choice.label })
          );
          return (
            <Field
              key={field.key}
              id={id}
              label={field.label}
              hint={hint}
              error={error}
              {...common}
            >
              {(props) => (
                <Select
                  {...props}
                  label={field.label}
                  options={
                    field.required
                      ? options
                      : [{ value: "", label: texts.form.none }, ...options]
                  }
                  value={typeof value === "string" ? value : null}
                  placeholder={texts.form.selectPlaceholder}
                  isDisabled={isDisabled}
                  isReadOnly={isReadOnly}
                  onChange={(next) => {
                    set(field.key, next);
                    touch(field.key);
                  }}
                />
              )}
            </Field>
          );
        }

        if (field.type === "multiSelect") {
          const held = Array.isArray(value)
            ? value.filter((item): item is string => typeof item === "string")
            : [];
          return (
            <Field
              key={field.key}
              id={id}
              label={field.label}
              hint={hint}
              error={error}
              className="hd-custom-field-form__wide"
              {...common}
            >
              {(props) => (
                <ChipGroup
                  {...props}
                  isMultiple
                  label={field.label}
                  options={offeredChoices(field.config.choices, held).map(
                    (choice) => ({ value: choice.value, label: choice.label })
                  )}
                  value={held}
                  isDisabled={isDisabled}
                  isReadOnly={isReadOnly}
                  onChange={(next) => {
                    set(field.key, next);
                    touch(field.key);
                  }}
                />
              )}
            </Field>
          );
        }

        if (field.type === "date") {
          return (
            <Field
              key={field.key}
              id={id}
              label={field.label}
              hint={hint}
              error={error}
              {...common}
            >
              {(props) => (
                <DateField
                  {...props}
                  value={typeof value === "string" ? value : ""}
                  min={field.config.minDate ?? undefined}
                  max={field.config.maxDate ?? undefined}
                  disabled={isDisabled}
                  readOnly={isReadOnly}
                  onChange={(event) =>
                    set(field.key, event.currentTarget.value)
                  }
                  onBlur={() => touch(field.key)}
                />
              )}
            </Field>
          );
        }

        const text = inputTextOf(field, value);
        if (field.type === "text" && field.config.multiline) {
          return (
            <Field
              key={field.key}
              id={id}
              label={field.label}
              hint={hint}
              error={error}
              className="hd-custom-field-form__wide"
              {...common}
            >
              {(props) => (
                <Textarea
                  {...props}
                  value={text}
                  maxLength={field.config.maxLength}
                  hasCounter
                  isAutoSize
                  maxRows={8}
                  disabled={isDisabled}
                  readOnly={isReadOnly}
                  onChange={(event) =>
                    set(field.key, event.currentTarget.value)
                  }
                  onBlur={() => touch(field.key)}
                />
              )}
            </Field>
          );
        }

        const numeric = field.type === "number" || field.type === "money";
        const suffix =
          field.type === "money"
            ? field.config.currency === "TRY"
              ? texts.form.lira
              : field.config.currency
            : field.type === "number" && field.config.unit !== ""
              ? field.config.unit
              : undefined;
        return (
          <Field
            key={field.key}
            id={id}
            label={field.label}
            hint={hint}
            error={error}
            {...common}
          >
            {(props) => (
              <Input
                {...props}
                value={text}
                inputMode={numeric ? "decimal" : undefined}
                maxLength={
                  field.type === "text" ? field.config.maxLength : undefined
                }
                isTechnical={field.type === "barcode"}
                suffix={suffix}
                autoComplete="off"
                spellCheck={field.type === "text"}
                disabled={isDisabled}
                readOnly={isReadOnly}
                className={numeric ? "hd-custom-field-form__number" : undefined}
                onChange={(event) => set(field.key, event.currentTarget.value)}
                onBlur={() => touch(field.key)}
              />
            )}
          </Field>
        );
      })}
    </div>
  );
};

export type { CustomFieldInputsProps };
export { CustomFieldInputs };
