import type { Format } from "@handijitcom/app-kit";
import type {
  CustomFieldDefinition,
  CustomFieldValues,
} from "@handijitcom/domain-custom-field";
import {
  activeFields,
  formatCustomValue,
} from "@handijitcom/domain-custom-field";
import type { ReactElement } from "react";

import { useCustomFieldTexts } from "../texts-context";

/** Props of `CustomFieldDetails`. */
type CustomFieldDetailsProps = {
  fields: readonly CustomFieldDefinition[];
  /** The record's subtype; default `""` (the entity-wide fields only). */
  scope?: string;
  values: CustomFieldValues;
  /** Fields without a value too, as a dash. Default false. */
  isEmptyShown?: boolean;
  format?: Format;
  testId?: string;
};

/**
 * A record's custom values as a description list, for a detail pane or a preview: each field's
 * label and its value as the user reads it, in the fields' order. Nothing is drawn when there is
 * nothing to show.
 */
const CustomFieldDetails = ({
  fields,
  scope = "",
  values,
  isEmptyShown = false,
  format,
  testId,
}: CustomFieldDetailsProps): ReactElement | null => {
  const texts = useCustomFieldTexts();
  const rows = activeFields(fields, scope)
    .map((field) => ({
      field,
      text: formatCustomValue(field, values[field.key], {
        texts,
        ...(format === undefined ? {} : { format }),
      }),
    }))
    .filter(({ text }) => isEmptyShown || text !== "");
  if (rows.length === 0) return null;
  return (
    <dl className="hd-custom-field-details" data-testid={testId}>
      {rows.map(({ field, text }) => (
        <div className="hd-custom-field-details__row" key={field.key}>
          <dt>{field.label}</dt>
          <dd>{text === "" ? texts.form.none : text}</dd>
        </div>
      ))}
    </dl>
  );
};

export type { CustomFieldDetailsProps };
export { CustomFieldDetails };
