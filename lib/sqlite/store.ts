import { mergeTexts } from "@handijitcom/app-kit";
import { createStore } from "@handijitcom/data/sqlite";
import type { DataContext } from "@handijitcom/data/sqlite";
import type {
  CustomFieldConfig,
  CustomFieldDefinition,
  CustomFieldDraft,
  CustomFieldErrorCode,
  CustomFieldId,
  CustomFieldInput,
  CustomFieldPatch,
  CustomFieldSource,
  CustomFieldTextOverrides,
  CustomFieldTexts,
  CustomFieldType,
  FieldProblem,
  FieldProblemCode,
} from "@handijitcom/domain-custom-field";
import {
  checkFieldDefinition,
  CUSTOM_FIELD_LIMITS,
  CUSTOM_FIELD_TEXTS,
  CustomFieldError,
  customFieldProblemsOf,
  isCustomFieldError,
  normalizeFieldInput,
} from "@handijitcom/domain-custom-field";

import { CUSTOM_FIELD_TABLES } from "./tables";

/** What a write saved. */
type SaveResult = {
  field: CustomFieldDefinition;
  /**
   * The records' search text may have changed (the field became searchable or stopped being,
   * was archived or brought back, or a searchable field's choices or unit changed): the host
   * rebuilds the search text of the entity's records (`reindexCustomValues`).
   */
  reindex: boolean;
};

/** Which fields `list` returns. */
type ListQuery = {
  entity: string;
  /**
   * Absent: every scope of the entity. `""`: only the entity-wide fields. A scope: the
   * entity-wide fields and that scope's.
   */
  scope?: string;
  /** Archived fields too (the editor's archive section). Default false. */
  includeArchived?: boolean;
};

/** What `installFields` did. */
type InstallResult = {
  /** Fields that were not there and were added. */
  added: CustomFieldDefinition[];
  /** Package fields that gained choices they lacked. */
  updated: CustomFieldDefinition[];
  /** Fields that could not be installed, by key, and why. */
  refused: { key: string; problems: FieldProblem[] }[];
};

/**
 * The definition store. Every method is synchronous, runs in the data context's transaction
 * and writes through `@handijitcom/data`'s record store: UUIDv7 ids, `version`, ISO 8601 times,
 * soft deletes and one journal entry per write. A refused write throws `CustomFieldError`
 * (`INVALID` with the problems, `NOT_FOUND`, `WRONG_STATUS`); a stale `version` throws data's
 * `DataError` `VERSION_CONFLICT`.
 */
type CustomFieldStore = {
  /** The live fields, in their order. */
  list: (query: ListQuery) => CustomFieldDefinition[];
  /** A live field, or null. */
  get: (id: CustomFieldId) => CustomFieldDefinition | null;
  /** Adds a field at the end of its entity's fields. */
  create: (input: CustomFieldInput) => SaveResult;
  /**
   * Changes what may change: never the entity, scope, key, type or source, nor a number's
   * decimals or a money field's currency.
   */
  update: (
    id: CustomFieldId,
    version: number,
    patch: CustomFieldPatch
  ) => SaveResult;
  /**
   * Puts the listed fields of `entity` first, in the given order; the others follow in their
   * old order. Unknown ids and ids of another entity are ignored. Each field that moves is one
   * write (its `version` grows).
   */
  reorder: (
    entity: string,
    ids: readonly CustomFieldId[]
  ) => CustomFieldDefinition[];
  /** Hides a field from forms, lists and exports; records keep its values. */
  archive: (id: CustomFieldId, version: number) => SaveResult;
  /** Brings an archived field back where it was. */
  restore: (id: CustomFieldId, version: number) => SaveResult;
  /**
   * Removes an archived field the user made (a soft delete, data contract §9.1; `WRONG_STATUS` for
   * any other). Records keep their values under its key until the host clears them
   * (`clearCustomValues`); a field made later with the same key would read them, so clear them
   * first when the key will be reused.
   */
  remove: (id: CustomFieldId, version: number) => void;
  /**
   * A sector package's fields, as package fields: those missing are added (in the given order,
   * after the existing ones), those present keep the user's changes and only gain the choices
   * they lack. Idempotent: run it at every start.
   */
  installFields: (inputs: readonly CustomFieldInput[]) => InstallResult;
};

/** Options of `createCustomFieldStore`. */
type CustomFieldStoreOptions = {
  /** Replaces any of the sentences the store's errors carry (app-kit's `mergeTexts`). */
  texts?: CustomFieldTextOverrides;
};

type Row = {
  id: string;
  version: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  entity: string;
  scope: string;
  field_key: string;
  label: string;
  type: CustomFieldType;
  hint: string;
  required: number;
  show_in_list: number;
  show_in_print: number;
  show_in_export: number;
  searchable: number;
  config: string;
  source: CustomFieldSource;
  position: number;
  archived_at: string | null;
};

/** A stored config as an object; a damaged one reads as the type's defaults. */
const readConfig = (json: string): Partial<CustomFieldConfig> => {
  try {
    const parsed: unknown = JSON.parse(json);
    return typeof parsed === "object" && parsed !== null
      ? (parsed as Partial<CustomFieldConfig>)
      : {};
  } catch {
    return {};
  }
};

const toDefinition = (row: Row): CustomFieldDefinition => ({
  id: row.id as CustomFieldId,
  version: row.version,
  ...normalizeFieldInput({
    entity: row.entity,
    scope: row.scope,
    key: row.field_key,
    label: row.label,
    type: row.type,
    hint: row.hint,
    required: row.required === 1,
    showInList: row.show_in_list === 1,
    showInPrint: row.show_in_print === 1,
    showInExport: row.show_in_export === 1,
    searchable: row.searchable === 1,
    config: readConfig(row.config),
    source: row.source,
  }),
  position: row.position,
  archivedAt: row.archived_at,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

/** The columns a draft writes (everything but the key parts on an update). */
const settingsOf = (draft: CustomFieldDraft) => ({
  label: draft.label,
  hint: draft.hint,
  required: draft.required,
  show_in_list: draft.showInList,
  show_in_print: draft.showInPrint,
  show_in_export: draft.showInExport,
  searchable: draft.searchable,
  config: JSON.stringify(draft.config),
});

/**
 * The field definitions of every entity, over the host's data context (`createDataContext` of
 * `@handijitcom/data/sqlite`, after `migrateDataTables` and `migrateCustomFieldSchema`). Writes
 * check the definition first (`checkFieldDefinition`) and throw `CustomFieldError` with the
 * problems, which the data process's bridge carries to the editor as they are.
 */
const createCustomFieldStore = (
  data: DataContext,
  { texts }: CustomFieldStoreOptions = {}
): CustomFieldStore => {
  const words: CustomFieldTexts = mergeTexts(CUSTOM_FIELD_TEXTS, texts);
  const rows = createStore<Row>(data, CUSTOM_FIELD_TABLES.definition);
  const nextPosition = data.db.prepare(
    `SELECT COALESCE(MAX(position) + 1, 0) AS position FROM customfield_definition
     WHERE entity = ? AND deleted_at IS NULL`
  );

  const refuse = (
    code: CustomFieldErrorCode,
    problem: FieldProblemCode,
    path = "id"
  ): never => {
    throw new CustomFieldError(code, [
      { code: problem, path, message: words.definition[problem] },
    ]);
  };
  const invalid = (problems: readonly FieldProblem[]): void => {
    if (problems.length > 0) throw new CustomFieldError("INVALID", problems);
  };

  const get = (id: CustomFieldId): CustomFieldDefinition | null => {
    const row = rows.get(id);
    return row === undefined ? null : toDefinition(row);
  };
  const required = (id: CustomFieldId): CustomFieldDefinition =>
    get(id) ?? refuse("NOT_FOUND", "NOT_FOUND");

  const ofEntity = (entity: string): CustomFieldDefinition[] =>
    rows
      .list({
        where: "entity = ?",
        params: [entity],
        orderBy: "position, id",
      })
      .map(toDefinition);

  const list = ({
    entity,
    scope,
    includeArchived = false,
  }: ListQuery): CustomFieldDefinition[] =>
    ofEntity(entity).filter(
      (field) =>
        (includeArchived || field.archivedAt === null) &&
        (scope === undefined || field.scope === "" || field.scope === scope)
    );

  const insert = (draft: CustomFieldDraft): CustomFieldDefinition => {
    const { position } = nextPosition.get(draft.entity) as {
      position: number;
    };
    return toDefinition(
      rows.insert({
        entity: draft.entity,
        scope: draft.scope,
        field_key: draft.key,
        type: draft.type,
        source: draft.source,
        position,
        ...settingsOf(draft),
      })
    );
  };

  const create = (input: CustomFieldInput): SaveResult =>
    data.transaction(() => {
      const draft = normalizeFieldInput(input);
      invalid(
        checkFieldDefinition(draft, ofEntity(draft.entity), { texts: words })
      );
      const field = insert(draft);
      return { field, reindex: field.searchable };
    });

  const update = (
    id: CustomFieldId,
    version: number,
    patch: CustomFieldPatch
  ): SaveResult =>
    data.transaction(() => {
      const previous = required(id);
      // A key given as undefined leaves the setting as it was.
      const given = Object.fromEntries(
        Object.entries(patch).filter(([, value]) => value !== undefined)
      ) as CustomFieldPatch;
      const draft = normalizeFieldInput({
        ...previous,
        ...given,
        // The parts that cannot change are always the saved ones.
        entity: previous.entity,
        scope: previous.scope,
        key: previous.key,
        type: previous.type,
        source: previous.source,
        config: { ...previous.config, ...given.config },
      });
      invalid(
        checkFieldDefinition(draft, ofEntity(draft.entity), {
          previous,
          texts: words,
        })
      );
      const field = toDefinition(rows.update(id, version, settingsOf(draft)));
      const reindex =
        previous.searchable !== field.searchable ||
        (field.searchable &&
          JSON.stringify(previous.config) !== JSON.stringify(field.config));
      return { field, reindex };
    });

  const reorder = (
    entity: string,
    ids: readonly CustomFieldId[]
  ): CustomFieldDefinition[] =>
    data.transaction(() => {
      const fields = ofEntity(entity);
      const byId = new Map(fields.map((field) => [field.id, field]));
      const first = [...new Set(ids)].filter((id) => byId.has(id));
      const order = [
        ...first,
        ...fields.map((field) => field.id).filter((id) => !first.includes(id)),
      ];
      order.forEach((id, position) => {
        const field = byId.get(id) as CustomFieldDefinition;
        if (field.position !== position)
          rows.update(id, field.version, { position });
      });
      return ofEntity(entity);
    });

  const setArchived = (
    id: CustomFieldId,
    version: number,
    archived: boolean
  ): SaveResult =>
    data.transaction(() => {
      const previous = required(id);
      if (archived === (previous.archivedAt !== null))
        return { field: previous, reindex: false };
      if (!archived) {
        const active = ofEntity(previous.entity).filter(
          (field) => field.archivedAt === null
        );
        if (active.length >= CUSTOM_FIELD_LIMITS.fieldsPerEntity)
          refuse("INVALID", "TOO_MANY_FIELDS", "entity");
      }
      const field = toDefinition(
        rows.update(id, version, {
          archived_at: archived ? data.now() : null,
        })
      );
      return { field, reindex: field.searchable };
    });

  const remove = (id: CustomFieldId, version: number): void => {
    data.transaction(() => {
      const previous = required(id);
      if (previous.source !== "user" || previous.archivedAt === null)
        refuse("WRONG_STATUS", "REMOVE_NOT_ALLOWED");
      rows.remove(id, version);
    });
  };

  const installFields = (inputs: readonly CustomFieldInput[]): InstallResult =>
    data.transaction(() => {
      const result: InstallResult = { added: [], updated: [], refused: [] };
      for (const input of inputs) {
        const draft = normalizeFieldInput({ ...input, source: "package" });
        const siblings = ofEntity(draft.entity);
        const existing = siblings.find(
          (field) => field.key === draft.key && field.scope === draft.scope
        );
        if (existing === undefined) {
          const problems = checkFieldDefinition(draft, siblings, {
            texts: words,
          });
          if (problems.length > 0)
            result.refused.push({ key: draft.key, problems });
          else result.added.push(insert(draft));
          continue;
        }
        if (existing.source !== "package" || existing.type !== draft.type) {
          result.refused.push({
            key: draft.key,
            problems: [
              {
                code: "KEY_TAKEN",
                path: "key",
                message: words.definition.KEY_TAKEN,
              },
            ],
          });
          continue;
        }
        const known = new Set(existing.config.choices.map((c) => c.value));
        const missing = draft.config.choices.filter((c) => !known.has(c.value));
        if (missing.length === 0) continue;
        try {
          const saved = update(existing.id, existing.version, {
            config: { choices: [...existing.config.choices, ...missing] },
          });
          result.updated.push(saved.field);
        } catch (error) {
          if (!isCustomFieldError(error)) throw error;
          result.refused.push({
            key: draft.key,
            problems: customFieldProblemsOf(error),
          });
        }
      }
      return result;
    });

  return {
    list,
    get,
    create,
    update,
    reorder,
    archive: (id, version) => setArchived(id, version, true),
    restore: (id, version) => setArchived(id, version, false),
    remove,
    installFields,
  };
};

export type {
  CustomFieldStore,
  CustomFieldStoreOptions,
  InstallResult,
  ListQuery,
  SaveResult,
};
export { createCustomFieldStore };
