import type {
  CustomFieldDefinition,
  CustomFieldFilter,
  CustomFilterOperator,
} from "@handijitcom/domain-custom-field";
import {
  activeFields,
  customFilterOperators,
} from "@handijitcom/domain-custom-field";
import {
  Button,
  ChipGroup,
  DateField,
  IconButton,
  Input,
  Select,
  UISize,
  UIVariant,
} from "@handijitcom/ui";
import type { ReactElement } from "react";
import { Plus, X } from "react-bootstrap-icons";

import { useCustomFieldTexts } from "../texts-context";

/** Props of `CustomFieldFilters`. */
type CustomFieldFiltersProps = {
  /** The entity's fields; those shown in the list can be filtered on. */
  fields: readonly CustomFieldDefinition[];
  /** `"*"` (default) for a list of every subtype; a scope for a list of one. */
  scope?: string;
  /**
   * The filters. A value is kept as the user typed it (`"1.250"`, a day, choice values); the
   * host reads each with `customFilterSql`, which skips an incomplete one.
   */
  value: readonly CustomFieldFilter[];
  onChange: (filters: CustomFieldFilter[]) => void;
  testId?: string;
};

const VALUELESS = new Set<CustomFilterOperator>([
  "empty",
  "notEmpty",
  "isTrue",
  "isFalse",
]);

/**
 * Filter rows over the custom fields shown in a list: field, condition, value (two for
 * "between"), each row removable. Controlled: `value` in, `onChange` out. Nothing is drawn when
 * no field can be filtered on.
 */
const CustomFieldFilters = ({
  fields,
  scope = "*",
  value,
  onChange,
  testId,
}: CustomFieldFiltersProps): ReactElement | null => {
  const texts = useCustomFieldTexts();
  const filterable = activeFields(fields, scope).filter(
    (field) => field.showInList
  );
  const first = filterable[0];
  if (first === undefined) return null;
  const byKey = new Map(filterable.map((field) => [field.key, field]));

  const replace = (index: number, next: CustomFieldFilter): void => {
    onChange(value.map((filter, at) => (at === index ? next : filter)));
  };
  const fresh = (field: CustomFieldDefinition): CustomFieldFilter => ({
    key: field.key,
    operator: customFilterOperators(field.type)[0] as CustomFilterOperator,
  });

  return (
    <div
      className="hd-custom-field-filters"
      role="group"
      aria-label={texts.filters.title}
      data-testid={testId}
    >
      {value.map((filter, index) => {
        const field = byKey.get(filter.key) ?? first;
        const operators = customFilterOperators(field.type);
        const operator = operators.includes(filter.operator)
          ? filter.operator
          : (operators[0] as CustomFilterOperator);
        const position = `${String(index + 1)}`;
        const textInput = (
          which: "value" | "to",
          label: string
        ): ReactElement => {
          const current = filter[which];
          const text =
            typeof current === "string"
              ? current
              : current == null
                ? ""
                : String(current);
          return field.type === "date" ? (
            <DateField
              size="sm"
              aria-label={`${label} ${position}`}
              value={text}
              onChange={(event) =>
                replace(index, {
                  ...filter,
                  operator,
                  [which]: event.currentTarget.value,
                })
              }
            />
          ) : (
            <Input
              size="sm"
              aria-label={`${label} ${position}`}
              value={text}
              inputMode={
                field.type === "number" || field.type === "money"
                  ? "decimal"
                  : undefined
              }
              onChange={(event) =>
                replace(index, {
                  ...filter,
                  operator,
                  [which]: event.currentTarget.value,
                })
              }
            />
          );
        };
        let input: ReactElement | null;
        if (VALUELESS.has(operator)) input = null;
        else if (field.type === "select" || field.type === "multiSelect") {
          const picked = Array.isArray(filter.value) ? filter.value : [];
          input = (
            <ChipGroup
              isMultiple
              size="sm"
              label={`${texts.filters.value} ${position}`}
              options={field.config.choices
                .filter(
                  (choice) => !choice.archived || picked.includes(choice.value)
                )
                .map((choice) => ({
                  value: choice.value,
                  label: choice.label,
                }))}
              value={picked}
              onChange={(next) =>
                replace(index, { ...filter, operator, value: next })
              }
            />
          );
        } else if (operator === "between") {
          input = (
            <>
              {textInput("value", texts.filters.from)}
              {textInput("to", texts.filters.to)}
            </>
          );
        } else input = textInput("value", texts.filters.value);

        return (
          <div className="hd-custom-field-filters__row" key={index}>
            <Select
              placeholder={texts.form.selectPlaceholder}
              size="sm"
              label={`${texts.filters.field} ${position}`}
              options={filterable.map((option) => ({
                value: option.key,
                label: option.label,
              }))}
              value={field.key}
              onChange={(key) =>
                replace(index, fresh(byKey.get(key) as CustomFieldDefinition))
              }
            />
            <Select
              placeholder={texts.form.selectPlaceholder}
              size="sm"
              label={`${texts.filters.operator} ${position}`}
              options={operators.map((option) => ({
                value: option,
                label: texts.operators[option],
              }))}
              value={operator}
              onChange={(next) =>
                replace(index, {
                  key: field.key,
                  operator: next,
                  // A value typed for one comparison stays for the next; a list for a choice field too.
                  ...(filter.value === undefined
                    ? {}
                    : { value: filter.value }),
                })
              }
            />
            {input}
            <IconButton
              size="sm"
              variant="ghost"
              icon={<X aria-hidden />}
              label={`${texts.filters.remove} ${position}`}
              onClick={() => onChange(value.filter((_, at) => at !== index))}
            />
          </div>
        );
      })}
      <Button
        type="button"
        variant={UIVariant.GHOST}
        size={UISize.SMALL}
        startIcon={<Plus aria-hidden />}
        onClick={() => onChange([...value, fresh(first)])}
      >
        {texts.filters.add}
      </Button>
    </div>
  );
};

export type { CustomFieldFiltersProps };
export { CustomFieldFilters };
