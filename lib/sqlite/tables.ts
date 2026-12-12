import { defineTable, schemaTable } from "@handijitcom/data";

const PREFIX = "customfield_";

// The module's tables as `@handijitcom/data`'s table registry knows them (data contract §1, §14):
// the class of each and its columns. The store, the sync, the export archive and the contract
// gate read these declarations; `CUSTOM_FIELD_SCHEMA_V1_SQL` makes the same tables. The values
// are not here: they live in a JSON column of the host's own record (`customValueColumns`).

const definition = defineTable({
  name: "customfield_definition",
  prefix: PREFIX,
  class: "main",
  columns: {
    entity: { type: "text", specName: "varlik" },
    scope: { type: "text", specName: "kapsam" },
    field_key: { type: "text", specName: "alan_kodu" },
    label: { type: "text", specName: "etiket" },
    type: { type: "text", specName: "tur" },
    hint: { type: "text", specName: "aciklama" },
    required: { type: "boolean", specName: "zorunlu" },
    show_in_list: { type: "boolean", specName: "listede" },
    show_in_print: { type: "boolean", specName: "ciktida" },
    show_in_export: { type: "boolean", specName: "disa_aktarimda" },
    searchable: { type: "boolean", specName: "aranabilir" },
    config: { type: "json", specName: "ayarlar" },
    source: { type: "text", specName: "kaynak" },
    position: { type: "integer", specName: "sira" },
    archived_at: { type: "instant", nullable: true, specName: "arsiv" },
  },
  description:
    "A custom field of an entity (or of one of its scopes): its type, settings, order and switches; its key is unique among the live fields of the entity and scope.",
});

/** The module's tables: the definitions and the version of the tables (`customfield_schema`). */
const CUSTOM_FIELD_TABLES = Object.freeze({
  definition,
  schema: schemaTable(PREFIX),
});

export { CUSTOM_FIELD_TABLES };
