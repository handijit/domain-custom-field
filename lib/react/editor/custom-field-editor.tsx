import type {
  CustomFieldDefinition,
  CustomFieldId,
  CustomFieldInput,
  CustomFieldPatch,
} from "@handijitcom/domain-custom-field";
import {
  Alert,
  Badge,
  Button,
  EmptyState,
  IconButton,
  UIVariant,
} from "@handijitcom/ui";
import { useState } from "react";
import type { ReactElement } from "react";
import {
  Archive,
  ArrowCounterclockwise,
  ArrowDown,
  ArrowUp,
  Pencil,
  Plus,
} from "react-bootstrap-icons";

import { useCustomFieldTexts } from "../texts-context";
import type { FieldOutput, SaveAnswer, ScopeOption } from "./field-dialog";
import { FieldDialog } from "./field-dialog";

/** The currencies a new money field offers by default. */
const CURRENCIES: readonly string[] = ["TRY", "USD", "EUR", "GBP"];

const NONE_HIDDEN: readonly FieldOutput[] = [];

/** Props of `CustomFieldEditor`. */
type CustomFieldEditorProps = {
  /** The entity the fields belong to (`product.product`). */
  entity: string;
  /** Every field of the entity, archived ones too (`store.list({ entity, includeArchived: true })`). */
  fields: readonly CustomFieldDefinition[];
  /** Subtypes a field may be limited to; none: every field is entity-wide. */
  scopes?: readonly ScopeOption[];
  /**
   * The currency codes a new money field offers (`@handijitcom/tr-codes` codes). Default TRY, USD,
   * EUR and GBP.
   */
  currencies?: readonly string[];
  /**
   * Switches the program has no use for ("print" when it prints no field, "export" when it exports
   * none): neither they nor their badges are shown. A field keeps the value it has. Default none.
   */
  hiddenSwitches?: readonly FieldOutput[];
  /**
   * Saves a new field (`store.create`); a thrown `CustomFieldError` shows its problems next to
   * their settings.
   */
  onCreate: (input: CustomFieldInput) => SaveAnswer;
  /** Saves a changed field (`store.update`), with the version the editor shows. */
  onUpdate: (
    id: CustomFieldId,
    version: number,
    patch: CustomFieldPatch
  ) => SaveAnswer;
  /** The active fields' ids in their new order. */
  onReorder: (ids: CustomFieldId[]) => void | Promise<void>;
  onArchive: (id: CustomFieldId, version: number) => void | Promise<void>;
  onRestore: (id: CustomFieldId, version: number) => void | Promise<void>;
  /** Shown, not changeable (the license is not in force). */
  isReadOnly?: boolean;
  testId?: string;
};

type DialogState = { field: CustomFieldDefinition | undefined } | null;

/**
 * The settings screen of an entity's custom fields: the fields in their order with their type,
 * subtype and switches, moved up and down, edited in a dialog, archived and brought back; a new
 * field in the same dialog, checked as the store checks it. The host passes the store's answers
 * through the callbacks and gives the fresh list back in `fields`.
 */
const CustomFieldEditor = ({
  entity,
  fields,
  scopes = [],
  currencies = CURRENCIES,
  hiddenSwitches = NONE_HIDDEN,
  onCreate,
  onUpdate,
  onReorder,
  onArchive,
  onRestore,
  isReadOnly = false,
  testId,
}: CustomFieldEditorProps): ReactElement => {
  const texts = useCustomFieldTexts();
  const [dialog, setDialog] = useState<DialogState>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const words = texts.editor;
  const sorted = [...fields].sort(
    (a, b) =>
      a.position - b.position || Number(a.id > b.id) - Number(a.id < b.id)
  );
  const active = sorted.filter((field) => field.archivedAt === null);
  const archived = sorted.filter((field) => field.archivedAt !== null);
  const scopeLabel = new Map(scopes.map((scope) => [scope.value, scope.label]));

  const run = async (action: () => void | Promise<void>): Promise<void> => {
    setFailure(null);
    try {
      await action();
    } catch {
      setFailure(words.saveFailed);
    }
  };
  const move = (index: number, by: -1 | 1): void => {
    const ids = active.map((field) => field.id);
    const [moved] = ids.splice(index, 1) as [CustomFieldId];
    ids.splice(index + by, 0, moved);
    void run(() => onReorder(ids));
  };

  const badges = (field: CustomFieldDefinition): ReactElement => (
    <span className="hd-custom-field-editor__badges">
      <Badge tone="info">{texts.types[field.type]}</Badge>
      {field.scope === "" ? null : (
        <Badge>{scopeLabel.get(field.scope) ?? field.scope}</Badge>
      )}
      {field.source === "package" ? (
        <Badge tone="neutral" variant="solid">
          {words.packageBadge}
        </Badge>
      ) : null}
      {field.required ? (
        <Badge tone="neutral">{words.requiredBadge}</Badge>
      ) : null}
      {field.showInList ? (
        <Badge variant="outline">{words.listBadge}</Badge>
      ) : null}
      {field.showInPrint && !hiddenSwitches.includes("print") ? (
        <Badge variant="outline">{words.printBadge}</Badge>
      ) : null}
      {field.showInExport && !hiddenSwitches.includes("export") ? (
        <Badge variant="outline">{words.exportBadge}</Badge>
      ) : null}
    </span>
  );

  return (
    <section
      className="hd-custom-field-editor"
      aria-label={words.title}
      data-testid={testId}
    >
      <header className="hd-custom-field-editor__head">
        <h2 className="hd-custom-field-editor__title">{words.title}</h2>
        <Button
          type="button"
          variant={UIVariant.SECONDARY}
          startIcon={<Plus aria-hidden />}
          disabled={isReadOnly}
          onClick={() => setDialog({ field: undefined })}
        >
          {words.add}
        </Button>
      </header>
      {failure === null ? null : <Alert tone="danger">{failure}</Alert>}
      {active.length === 0 ? (
        <EmptyState
          size="sm"
          title={words.empty}
          description={
            hiddenSwitches.length === 0 ? words.emptyHint : words.emptyHintPlain
          }
        />
      ) : (
        <ul className="hd-custom-field-editor__list" aria-label={words.title}>
          {active.map((field, index) => (
            <li className="hd-custom-field-editor__row" key={field.id}>
              <span className="hd-custom-field-editor__name">
                <span className="hd-custom-field-editor__label">
                  {field.label}
                </span>
                <code className="hd-custom-field-editor__key">{field.key}</code>
              </span>
              {badges(field)}
              <span className="hd-custom-field-editor__actions">
                <IconButton
                  size="sm"
                  variant="ghost"
                  icon={<ArrowUp aria-hidden />}
                  label={`${words.moveUp}: ${field.label}`}
                  disabled={isReadOnly || index === 0}
                  onClick={() => move(index, -1)}
                />
                <IconButton
                  size="sm"
                  variant="ghost"
                  icon={<ArrowDown aria-hidden />}
                  label={`${words.moveDown}: ${field.label}`}
                  disabled={isReadOnly || index === active.length - 1}
                  onClick={() => move(index, 1)}
                />
                <IconButton
                  size="sm"
                  variant="ghost"
                  icon={<Pencil aria-hidden />}
                  label={`${words.edit}: ${field.label}`}
                  disabled={isReadOnly}
                  onClick={() => setDialog({ field })}
                />
                <IconButton
                  size="sm"
                  variant="ghost"
                  icon={<Archive aria-hidden />}
                  label={`${words.archive}: ${field.label}`}
                  disabled={isReadOnly}
                  onClick={() =>
                    void run(() => onArchive(field.id, field.version))
                  }
                />
              </span>
            </li>
          ))}
        </ul>
      )}
      {archived.length === 0 ? null : (
        <>
          <h3 className="hd-custom-field-editor__subtitle">
            {words.archivedTitle}
          </h3>
          <ul
            className="hd-custom-field-editor__list"
            aria-label={words.archivedTitle}
          >
            {archived.map((field) => (
              <li
                className="hd-custom-field-editor__row hd-custom-field-editor__row--archived"
                key={field.id}
              >
                <span className="hd-custom-field-editor__name">
                  <span className="hd-custom-field-editor__label">
                    {field.label}
                  </span>
                  <code className="hd-custom-field-editor__key">
                    {field.key}
                  </code>
                </span>
                {badges(field)}
                <span className="hd-custom-field-editor__actions">
                  <IconButton
                    size="sm"
                    variant="ghost"
                    icon={<ArrowCounterclockwise aria-hidden />}
                    label={`${words.restore}: ${field.label}`}
                    disabled={isReadOnly}
                    onClick={() =>
                      void run(() => onRestore(field.id, field.version))
                    }
                  />
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      {dialog === null ? null : (
        <FieldDialog
          field={dialog.field}
          entity={entity}
          siblings={fields}
          scopes={scopes}
          currencies={currencies}
          hiddenSwitches={hiddenSwitches}
          onCreate={onCreate}
          onUpdate={onUpdate}
          onClose={() => setDialog(null)}
        />
      )}
    </section>
  );
};

export type { CustomFieldEditorProps };
export { CustomFieldEditor };
