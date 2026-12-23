import { parseDecimal, parseKurus } from "@handijitcom/app-kit";
import type {
  BarcodeKind,
  CustomFieldChoice,
  CustomFieldConfig,
  CustomFieldDefinition,
  CustomFieldId,
  CustomFieldInput,
  CustomFieldPatch,
  CustomFieldType,
  FieldProblem,
} from "@handijitcom/domain-custom-field";
import {
  BARCODE_KINDS,
  checkFieldDefinition,
  CUSTOM_FIELD_LIMITS,
  CUSTOM_FIELD_TYPES,
  customFieldProblemsOf,
  fieldKeyFromLabel,
  inputTextOf,
  normalizeFieldInput,
} from "@handijitcom/domain-custom-field";
import {
  Alert,
  Button,
  DateField,
  Field,
  IconButton,
  Input,
  Modal,
  Select,
  Switch,
  UIVariant,
} from "@handijitcom/ui";
import { useState } from "react";
import type { ReactElement } from "react";
import { Archive, ArrowCounterclockwise, Plus, X } from "react-bootstrap-icons";

import { useCustomFieldTexts } from "../texts-context";

/** A subtype the editor offers for a field (a file type, an asset type). */
type ScopeOption = { value: string; label: string };

/**
 * What a save does: resolves on success; throws (rejects with) the store's `CustomFieldError`,
 * whose problems the dialog shows next to their settings, or any other error, shown as a
 * failure.
 */
type SaveAnswer = void | Promise<void>;

/** Where a field's value goes out: a printed page or label, an Excel or CSV file. */
type FieldOutput = "print" | "export";

type FieldDialogProps = {
  /** The field being edited, or undefined for a new one. */
  field: CustomFieldDefinition | undefined;
  entity: string;
  /** Every field of the entity, archived ones too (for the key and the limits). */
  siblings: readonly CustomFieldDefinition[];
  scopes: readonly ScopeOption[];
  currencies: readonly string[];
  hiddenSwitches: readonly FieldOutput[];
  onCreate: (input: CustomFieldInput) => SaveAnswer;
  onUpdate: (
    id: CustomFieldId,
    version: number,
    patch: CustomFieldPatch
  ) => SaveAnswer;
  onClose: () => void;
};

/** The dialog's form: the settings as the inputs hold them (numbers as typed text). */
type FormState = {
  label: string;
  key: string;
  isKeyEdited: boolean;
  type: CustomFieldType;
  scope: string;
  hint: string;
  required: boolean;
  showInList: boolean;
  showInPrint: boolean;
  showInExport: boolean;
  searchable: boolean;
  isSearchableEdited: boolean;
  maxLength: string;
  multiline: boolean;
  unique: boolean;
  decimals: string;
  min: string;
  max: string;
  unit: string;
  currency: string;
  minDate: string;
  maxDate: string;
  choices: CustomFieldChoice[];
  barcode: BarcodeKind;
};

const stateOf = (
  field: CustomFieldDefinition | undefined,
  entity: string
): FormState => {
  const base =
    field ?? normalizeFieldInput({ entity, key: "", label: "", type: "text" });
  const { config } = base;
  const bound = (value: number | null): string =>
    value === null ? "" : inputTextOf(base, value);
  return {
    label: base.label,
    key: base.key,
    isKeyEdited: field !== undefined,
    type: base.type,
    scope: base.scope,
    hint: base.hint,
    required: base.required,
    showInList: base.showInList,
    showInPrint: base.showInPrint,
    showInExport: base.showInExport,
    searchable: base.searchable,
    isSearchableEdited: field !== undefined,
    maxLength: String(config.maxLength),
    multiline: config.multiline,
    unique: config.unique,
    decimals: String(config.decimals),
    min: bound(config.min),
    max: bound(config.max),
    unit: config.unit,
    currency: config.currency,
    minDate: config.minDate ?? "",
    maxDate: config.maxDate ?? "",
    choices: config.choices.map((choice) => ({ ...choice })),
    barcode: config.barcode,
  };
};

/**
 * A typed bound in the stored scale (a number at its decimals, money in its currency's minor
 * unit): null for blank, NaN for text that does not read.
 */
const readBound = (text: string, state: FormState): number | null => {
  if (text.trim() === "") return null;
  const scaled =
    state.type === "money"
      ? parseKurus(text, state.currency)
      : parseDecimal(text, Number(state.decimals));
  return scaled ?? Number.NaN;
};

/** The field's settings from the form; new choices get their stored value from their label. */
const configOf = (state: FormState): Partial<CustomFieldConfig> => {
  const decimals = Number(state.decimals);
  const taken = state.choices
    .map((choice) => choice.value)
    .filter((value) => value !== "");
  const choices = state.choices
    .filter((choice) => choice.value !== "" || choice.label.trim() !== "")
    .map((choice) => {
      if (choice.value !== "") return choice;
      const value = fieldKeyFromLabel(choice.label, taken);
      taken.push(value);
      return { ...choice, value };
    });
  return {
    maxLength:
      state.maxLength.trim() === "" ? Number.NaN : Number(state.maxLength),
    multiline: state.multiline,
    unique: state.unique,
    decimals,
    min: readBound(state.min, state),
    max: readBound(state.max, state),
    unit: state.unit,
    currency: state.currency,
    minDate: state.minDate === "" ? null : state.minDate,
    maxDate: state.maxDate === "" ? null : state.maxDate,
    choices,
    barcode: state.barcode,
  };
};

/** The new or edited field's settings dialog, checked as the store checks before it saves. */
const FieldDialog = ({
  field,
  entity,
  siblings,
  scopes,
  currencies,
  hiddenSwitches,
  onCreate,
  onUpdate,
  onClose,
}: FieldDialogProps): ReactElement => {
  const texts = useCustomFieldTexts();
  const [state, setState] = useState<FormState>(() => stateOf(field, entity));
  const [problems, setProblems] = useState<FieldProblem[]>([]);
  const [failure, setFailure] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const words = texts.editor;
  const isNew = field === undefined;

  const change = (patch: Partial<FormState>): void => {
    setState((previous) => {
      const next = { ...previous, ...patch };
      if (isNew && !next.isKeyEdited && patch.label !== undefined) {
        next.key = fieldKeyFromLabel(
          next.label,
          siblings.map((sibling) => sibling.key)
        );
      }
      if (isNew && !next.isSearchableEdited && patch.type !== undefined) {
        next.searchable = normalizeFieldInput({
          entity,
          key: "a",
          label: "a",
          type: next.type,
        }).searchable;
      }
      return next;
    });
  };
  const errorAt = (...paths: string[]): string | undefined =>
    problems.find((problem) => paths.includes(problem.path))?.message;

  const save = async (): Promise<void> => {
    setFailure(null);
    const input: CustomFieldInput = {
      entity,
      scope: state.scope,
      key: state.key,
      label: state.label,
      type: state.type,
      hint: state.hint,
      required: state.required,
      showInList: state.showInList,
      showInPrint: state.showInPrint,
      showInExport: state.showInExport,
      searchable: state.searchable,
      config: configOf(state),
      ...(field === undefined ? {} : { source: field.source }),
    };
    const found = checkFieldDefinition(normalizeFieldInput(input), siblings, {
      texts,
      ...(field === undefined ? {} : { previous: field }),
    });
    setProblems(found);
    if (found.length > 0) return;
    setIsSaving(true);
    try {
      if (field === undefined) await onCreate(input);
      else
        await onUpdate(field.id, field.version, {
          label: input.label,
          hint: input.hint as string,
          required: input.required as boolean,
          showInList: input.showInList as boolean,
          showInPrint: input.showInPrint as boolean,
          showInExport: input.showInExport as boolean,
          searchable: input.searchable as boolean,
          config: input.config as Partial<CustomFieldConfig>,
        });
      onClose();
    } catch (error) {
      const refused = customFieldProblemsOf(error);
      if (refused.length > 0) setProblems(refused);
      else setFailure(words.saveFailed);
    } finally {
      setIsSaving(false);
    }
  };

  const general = problems.filter((problem) =>
    ["entity", "id"].includes(problem.path)
  );
  const isChoice = state.type === "select" || state.type === "multiSelect";
  const isRange = state.type === "number" || state.type === "money";

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={isNew ? words.newTitle : words.editTitle}
      closeLabel={words.close}
      size="lg"
      testId="custom-field-dialog"
      footer={
        <>
          <Button type="button" variant={UIVariant.SECONDARY} onClick={onClose}>
            {words.cancel}
          </Button>
          <Button
            type="button"
            variant={UIVariant.PRIMARY}
            isLoading={isSaving}
            onClick={() => void save()}
          >
            {words.save}
          </Button>
        </>
      }
    >
      <form
        className="hd-custom-field-dialog"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        {failure === null ? null : <Alert tone="danger">{failure}</Alert>}
        {general.map((problem) => (
          <Alert tone="danger" key={problem.code}>
            {problem.message}
          </Alert>
        ))}
        <div className="hd-custom-field-dialog__grid">
          <Field
            label={words.label}
            error={errorAt("label")}
            isRequired
            requiredLabel={texts.form.requiredLabel}
          >
            {(props) => (
              <Input
                {...props}
                value={state.label}
                maxLength={CUSTOM_FIELD_LIMITS.label}
                data-ui-autofocus
                onChange={(event) =>
                  change({ label: event.currentTarget.value })
                }
              />
            )}
          </Field>
          <Field label={words.key} hint={words.keyHint} error={errorAt("key")}>
            {(props) => (
              <Input
                {...props}
                value={state.key}
                isTechnical
                readOnly={!isNew}
                maxLength={40}
                onChange={(event) =>
                  change({ key: event.currentTarget.value, isKeyEdited: true })
                }
              />
            )}
          </Field>
          <Field
            label={words.type}
            hint={isNew ? undefined : words.typeLocked}
            error={errorAt("type")}
          >
            {(props) => (
              <Select
                placeholder={texts.form.selectPlaceholder}
                {...props}
                label={words.type}
                options={CUSTOM_FIELD_TYPES.map((type) => ({
                  value: type,
                  label: texts.types[type],
                }))}
                value={state.type}
                isReadOnly={!isNew}
                onChange={(type) => change({ type })}
              />
            )}
          </Field>
          {scopes.length === 0 ? null : (
            <Field label={words.scope} error={errorAt("scope")}>
              {(props) => (
                <Select
                  placeholder={texts.form.selectPlaceholder}
                  {...props}
                  label={words.scope}
                  options={[{ value: "", label: words.scopeAll }, ...scopes]}
                  value={state.scope}
                  isReadOnly={!isNew}
                  onChange={(scope) => change({ scope })}
                />
              )}
            </Field>
          )}
          <Field
            label={words.hint}
            error={errorAt("hint")}
            className="hd-custom-field-dialog__wide"
          >
            {(props) => (
              <Input
                {...props}
                value={state.hint}
                maxLength={CUSTOM_FIELD_LIMITS.hint}
                onChange={(event) =>
                  change({ hint: event.currentTarget.value })
                }
              />
            )}
          </Field>
        </div>

        {state.type === "text" ? (
          <div className="hd-custom-field-dialog__grid">
            <Field label={words.maxLength} error={errorAt("config.maxLength")}>
              {(props) => (
                <Input
                  {...props}
                  value={state.maxLength}
                  inputMode="numeric"
                  onChange={(event) =>
                    change({ maxLength: event.currentTarget.value })
                  }
                />
              )}
            </Field>
            <div className="hd-custom-field-dialog__switches">
              <Switch
                label={words.multiline}
                checked={state.multiline}
                onChange={(event) =>
                  change({ multiline: event.currentTarget.checked })
                }
              />
              <Switch
                label={words.unique}
                checked={state.unique}
                onChange={(event) =>
                  change({ unique: event.currentTarget.checked })
                }
              />
            </div>
          </div>
        ) : null}

        {isRange ? (
          <div className="hd-custom-field-dialog__grid">
            {state.type === "number" ? (
              <Field label={words.decimals} error={errorAt("config.decimals")}>
                {(props) => (
                  <Select
                    placeholder={texts.form.selectPlaceholder}
                    {...props}
                    label={words.decimals}
                    options={["0", "1", "2", "3"].map((value) => ({
                      value,
                      label: value,
                    }))}
                    value={state.decimals}
                    isReadOnly={!isNew}
                    onChange={(decimals) => change({ decimals })}
                  />
                )}
              </Field>
            ) : (
              <Field label={words.currency} error={errorAt("config.currency")}>
                {(props) => (
                  <Select
                    placeholder={texts.form.selectPlaceholder}
                    {...props}
                    label={words.currency}
                    options={[...new Set([...currencies, state.currency])].map(
                      (code) => ({ value: code, label: code })
                    )}
                    value={state.currency}
                    isReadOnly={!isNew}
                    onChange={(currency) => change({ currency })}
                  />
                )}
              </Field>
            )}
            <Field label={words.min} error={errorAt("config.min")}>
              {(props) => (
                <Input
                  {...props}
                  value={state.min}
                  inputMode="decimal"
                  onChange={(event) =>
                    change({ min: event.currentTarget.value })
                  }
                />
              )}
            </Field>
            <Field label={words.max}>
              {(props) => (
                <Input
                  {...props}
                  value={state.max}
                  inputMode="decimal"
                  onChange={(event) =>
                    change({ max: event.currentTarget.value })
                  }
                />
              )}
            </Field>
            {state.type === "number" ? (
              <Field label={words.unit} error={errorAt("config.unit")}>
                {(props) => (
                  <Input
                    {...props}
                    value={state.unit}
                    maxLength={CUSTOM_FIELD_LIMITS.unit}
                    onChange={(event) =>
                      change({ unit: event.currentTarget.value })
                    }
                  />
                )}
              </Field>
            ) : null}
          </div>
        ) : null}

        {state.type === "date" ? (
          <div className="hd-custom-field-dialog__grid">
            <Field label={words.minDate} error={errorAt("config.minDate")}>
              {(props) => (
                <DateField
                  {...props}
                  value={state.minDate}
                  onChange={(event) =>
                    change({ minDate: event.currentTarget.value })
                  }
                />
              )}
            </Field>
            <Field label={words.maxDate}>
              {(props) => (
                <DateField
                  {...props}
                  value={state.maxDate}
                  onChange={(event) =>
                    change({ maxDate: event.currentTarget.value })
                  }
                />
              )}
            </Field>
          </div>
        ) : null}

        {isChoice ? (
          <fieldset className="hd-custom-field-dialog__choices">
            <legend>{words.choices}</legend>
            {errorAt("config.choices") === undefined ? null : (
              <Alert tone="danger">{errorAt("config.choices")}</Alert>
            )}
            {state.choices.map((choice, index) => {
              const position = String(index + 1);
              const replace = (next: Partial<CustomFieldChoice>): void => {
                change({
                  choices: state.choices.map((item, at) =>
                    at === index ? { ...item, ...next } : item
                  ),
                });
              };
              return (
                <div
                  key={choice.value === "" ? `new-${position}` : choice.value}
                  className={
                    choice.archived
                      ? "hd-custom-field-dialog__choice hd-custom-field-dialog__choice--archived"
                      : "hd-custom-field-dialog__choice"
                  }
                >
                  <Input
                    aria-label={`${words.choiceLabel} ${position}`}
                    value={choice.label}
                    maxLength={CUSTOM_FIELD_LIMITS.choiceLabel}
                    onChange={(event) =>
                      replace({ label: event.currentTarget.value })
                    }
                  />
                  {choice.value === "" ? (
                    <IconButton
                      size="sm"
                      variant="ghost"
                      icon={<X aria-hidden />}
                      label={`${words.removeChoice} ${position}`}
                      onClick={() =>
                        change({
                          choices: state.choices.filter(
                            (_, at) => at !== index
                          ),
                        })
                      }
                    />
                  ) : (
                    <IconButton
                      size="sm"
                      variant="ghost"
                      icon={
                        choice.archived ? (
                          <ArrowCounterclockwise aria-hidden />
                        ) : (
                          <Archive aria-hidden />
                        )
                      }
                      label={`${choice.archived ? words.restoreChoice : words.archiveChoice} ${position}`}
                      onClick={() => replace({ archived: !choice.archived })}
                    />
                  )}
                </div>
              );
            })}
            <Button
              type="button"
              variant={UIVariant.GHOST}
              startIcon={<Plus aria-hidden />}
              onClick={() =>
                change({
                  choices: [
                    ...state.choices,
                    { value: "", label: "", archived: false },
                  ],
                })
              }
            >
              {words.addChoice}
            </Button>
          </fieldset>
        ) : null}

        {state.type === "barcode" ? (
          <div className="hd-custom-field-dialog__grid">
            <Field label={words.barcode} error={errorAt("config.barcode")}>
              {(props) => (
                <Select
                  placeholder={texts.form.selectPlaceholder}
                  {...props}
                  label={words.barcode}
                  options={BARCODE_KINDS.map((kind) => ({
                    value: kind,
                    label: texts.barcodeKinds[kind],
                  }))}
                  value={state.barcode}
                  onChange={(barcode) => change({ barcode })}
                />
              )}
            </Field>
            <div className="hd-custom-field-dialog__switches">
              <Switch
                label={words.unique}
                checked={state.unique}
                onChange={(event) =>
                  change({ unique: event.currentTarget.checked })
                }
              />
            </div>
          </div>
        ) : null}

        <div className="hd-custom-field-dialog__switches">
          <Switch
            label={words.required}
            hint={
              state.type === "boolean" ? words.requiredBooleanHint : undefined
            }
            checked={state.required}
            onChange={(event) =>
              change({ required: event.currentTarget.checked })
            }
          />
          <Switch
            label={words.showInList}
            checked={state.showInList}
            onChange={(event) =>
              change({ showInList: event.currentTarget.checked })
            }
          />
          {hiddenSwitches.includes("print") ? null : (
            <Switch
              label={words.showInPrint}
              checked={state.showInPrint}
              onChange={(event) =>
                change({ showInPrint: event.currentTarget.checked })
              }
            />
          )}
          {hiddenSwitches.includes("export") ? null : (
            <Switch
              label={words.showInExport}
              checked={state.showInExport}
              onChange={(event) =>
                change({ showInExport: event.currentTarget.checked })
              }
            />
          )}
          <Switch
            label={words.searchable}
            checked={state.searchable}
            onChange={(event) =>
              change({
                searchable: event.currentTarget.checked,
                isSearchableEdited: true,
              })
            }
          />
        </div>
        {/* Enter in a text input saves, as in every dialog of the program. */}
        <button type="submit" hidden aria-hidden tabIndex={-1} />
      </form>
    </Modal>
  );
};

export type { FieldOutput, SaveAnswer, ScopeOption };
export { FieldDialog };
