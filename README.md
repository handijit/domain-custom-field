# @handijitcom/domain-custom-field

> Previously `@handijit/domain-custom-field` 0.5.0 (unpublished); see [Migrating from 0.5](#migrating-from-handijitdomain-custom-field-05).

[![npm version](https://img.shields.io/npm/v/@handijitcom/domain-custom-field.svg)](https://www.npmjs.com/package/@handijitcom/domain-custom-field)
[![npm downloads](https://img.shields.io/npm/dm/@handijitcom/domain-custom-field.svg)](https://www.npmjs.com/package/@handijitcom/domain-custom-field)
[![license](https://img.shields.io/npm/l/@handijitcom/domain-custom-field.svg)](./LICENSE)

User-defined custom fields ("özel alan") for any record of Han Dijit's offline desktop
programs: a product's colour code, a book's publisher, a licence number on a customer card,
the fields an asset type adds to its assets. The user (or the program's sector package) defines
the fields; the program keeps their values in one JSON column of its own record, and the fields
appear in the record form, the list, search, filters, printouts and Excel.

- **Eight types**: text, number (a whole number at its decimals), money (a `Kurus` of the
  field's currency), date, select, multi-select, yes/no and barcode (Code 128, EAN-13, EAN-8,
  GTIN with its check digit, or free).
- **Definitions** with order, required flags, a hint, show-in-list / print / export switches
  and a search switch, for a whole entity (`product.product`) or one of its scopes (a file type, or
  the records of one asset type: `asset.type:<id>`); archiving instead of deleting, so a record
  never loses a value.
- **The data contract** (`@handijitcom/data`): the definitions are a main table declared with its
  class, keyed by UUIDv7 with `version`, ISO 8601 times and soft deletes, migrated with data's
  module migration (one step), written through data's record store and journal. A refusal is
  data's `ServiceError` with `details.reason` (ORTAK §10).
- **Values** checked the way a Turkish user types them (`1.250,75`, `1.234,56 TL`, `50 USD`,
  `31.12.2026`, `evet`), kept in the host's own record, so a value change is a write of the
  record (its `version` grows, it syncs with it), never merged away by a form that does not show
  the field.
- **Search, import, export, print**: the searchable values in the record's `search`, import
  fields for data's column mapping, typed Excel and CSV columns, print lines.
- **React** on `@handijitcom/ui` and `@handijitcom/app-kit`: the field editor, the record form's
  inputs, `VirtualTable` columns, a detail list, filter rows and the texts provider; one
  stylesheet on `@handijitcom/ui`'s design tokens.
- **Turkish by default**: every message and word is a default the program can replace with
  app-kit's one text pattern.
- **79 tests, 100 % coverage** of statements, branches, functions and lines; the SQL runs
  against a real `node:sqlite` database; every component scanned by axe.

## Table of contents

- [Requirements](#requirements)
- [Installation](#installation)
- [Quick start](#quick-start)
- [Concepts](#concepts)
- [Tables](#tables)
- [API reference](#api-reference)
- [Semantics](#semantics)
- [Texts](#texts)
- [Bundle size](#bundle-size)
- [TypeScript](#typescript)
- [Migrating from @handijit/domain-custom-field 0.5](#migrating-from-handijitdomain-custom-field-05)
- [Contributing](#contributing)
- [License](#license)

## Requirements

- Node.js 24 or later (the `engines` floor; `node:sqlite` for the sqlite entry).

| Entry                                         | Runs in                                 | Peers                                                                                                                                                               |
| --------------------------------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@handijitcom/domain-custom-field`            | anywhere (main, data process, renderer) | `@handijitcom/data` ^2.1, `@handijitcom/decimal` ^1.0, `@handijitcom/tr` ^1.1, `@handijitcom/tr-codes` ^1.0, `@handijitcom/app-kit` ^1.0, `@handijitcom/print` ^1.1 |
| `@handijitcom/domain-custom-field/sqlite`     | the process that owns the database      | the above; a data context (`createDataContext` of `@handijitcom/data/sqlite`) over the program's connection                                                         |
| `@handijitcom/domain-custom-field/react`      | a renderer                              | the above, `react` ^19, `@handijitcom/ui` ^3.20, `react-bootstrap-icons` ≥ 1.11                                                                                     |
| `@handijitcom/domain-custom-field/styles.css` | a renderer                              | `@handijitcom/ui` tokens, after `@handijitcom/ui/styles.css` and `@handijitcom/app-kit/styles.css`                                                                  |

None of the entries imports `node:*` or `electron`: the connection comes with the data context.

## Installation

```sh
npm install @handijitcom/domain-custom-field
# or
yarn add @handijitcom/domain-custom-field
# or
pnpm add @handijitcom/domain-custom-field
```

## Quick start

### 1. The tables (data process)

The module owns the definitions; the host's own table keeps the values in two columns it
declares with `customValueColumns`.

```ts
import { defineTable } from "@handijitcom/data";
import {
  COMMON_COLUMNS_SQL,
  createDataContext,
  createStore,
  migrateDataTables,
  SEARCH_COLUMN_SQL,
} from "@handijitcom/data/sqlite";
import {
  customValueColumns,
  customValueColumnsSql,
} from "@handijitcom/domain-custom-field";
import {
  createCustomFieldStore,
  migrateCustomFieldSchema,
  registerCustomFieldFunctions,
} from "@handijitcom/domain-custom-field/sqlite";

// In a step of the program's migration chain: data's tables, then each package's.
migrateDataTables(db);
migrateCustomFieldSchema(db); // customfield_definition, version in customfield_schema
db.exec(`CREATE TABLE product_product (${COMMON_COLUMNS_SQL}, name TEXT NOT NULL,
  ${customValueColumnsSql()}, ${SEARCH_COLUMN_SQL})`); // the product package's own table

// The host's declaration: the values' search text is one of its search fields.
const PRODUCT = defineTable({
  name: "product_product",
  prefix: "product_",
  class: "main",
  columns: { name: { type: "text" }, ...customValueColumns() },
  search: ["name", "custom_search"],
});

// Once per connection (Turkish-folded `contains`, text sorts and unique text fields use it):
registerCustomFieldFunctions(db);

const data = createDataContext(db, { actor: () => currentUserId });
const fields = createCustomFieldStore(data);
const products = createStore(data, PRODUCT);

fields.create({
  entity: "product.product",
  key: "yazar",
  label: "Yazar",
  type: "text",
});
fields.create({
  entity: "product.product",
  key: "en",
  label: "En",
  type: "number",
  config: { decimals: 1, unit: "cm" }, // 12,5 cm is stored as 125
});
```

For an engine's migration chain, `CUSTOM_FIELD_MODULE` (same entry) declares the module as
`@handijitcom/engine-kit`'s `defineEngineModule` takes it: `customfield`, layer `domain`, its tables
and steps, nothing before it but `data` and `enginekit`.

A sector package installs its fields at every start; it is idempotent:

```ts
fields.installFields([
  {
    entity: "product.product",
    key: "ruhsat_no",
    label: "Ruhsat no",
    type: "text",
    required: true,
  },
]);
```

### 2. Saving a record

```ts
import {
  customValuesPatch,
  parseCustomValues,
  validateCustomValues,
} from "@handijitcom/domain-custom-field";
import { customValueTaken } from "@handijitcom/domain-custom-field/sqlite";

const defs = fields.list({ entity: "product.product" });
const row = products.require(id);
const result = validateCustomValues(defs, input.custom, {
  previous: parseCustomValues(row.custom_json as string),
  isTaken: (field, value) =>
    customValueTaken(db, {
      table: "product_product",
      column: "custom_json",
      field,
      value: value as string,
      exceptId: id,
    }),
});
if (!result.ok) return { errors: result.errors }; // field key → message
// One write of the record: version + 1, search rebuilt, journaled, synced with the record.
products.update(
  id,
  row.version as number,
  customValuesPatch(defs, result.values)
);
```

### 3. Listing, filtering, sorting

```ts
import { keyOfCustomFieldRef } from "@handijitcom/domain-custom-field";
import {
  customFilterSql,
  customSortSql,
} from "@handijitcom/domain-custom-field/sqlite";

const byKey = new Map(defs.map((field) => [field.key, field]));
const where = filters
  .map((filter) => {
    const field = byKey.get(filter.key);
    return field === undefined
      ? null
      : customFilterSql(field, filter, { column: "p.custom_json" });
  })
  .filter((part) => part !== null); // an incomplete filter is skipped
const sortField = byKey.get(keyOfCustomFieldRef(sort.key) ?? "");
const orderBy = sortField
  ? customSortSql(sortField, {
      column: "p.custom_json",
      direction: sort.direction,
    })
  : "p.name";
const sql = `SELECT * FROM product_product p WHERE p.deleted_at IS NULL
  ${where.map((part) => ` AND ${part.sql}`).join("")} ORDER BY ${orderBy}`;
const rows = db.prepare(sql).all(...where.flatMap((part) => part.params));
```

### 4. The screens (renderer)

```tsx
import "@handijitcom/domain-custom-field/styles.css";
import {
  CustomFieldEditor,
  CustomFieldInputs,
  CustomFieldTextsProvider,
  customFieldColumns,
} from "@handijitcom/domain-custom-field/react";

// Settings → Custom fields. A refused save rejects with the store's CustomFieldError, whose
// problems the dialog shows next to their settings (they cross data's service bridge intact).
<CustomFieldTextsProvider texts={programTexts}>
  <CustomFieldEditor
    entity="product.product"
    fields={allFieldsIncludingArchived}
    onCreate={(input) => api.customFields.create(input)}
    onUpdate={(id, version, patch) =>
      api.customFields.update(id, version, patch)
    }
    onReorder={(ids) => api.customFields.reorder("product.product", ids)}
    onArchive={(id, version) => api.customFields.archive(id, version)}
    onRestore={(id, version) => api.customFields.restore(id, version)}
    // A program that prints no custom field: no switch, no badge (default: both are shown)
    hiddenSwitches={["print"]}
  />
</CustomFieldTextsProvider>;

// The record form, next to the host's own fields
<CustomFieldInputs
  fields={defs}
  values={draft.custom}
  errors={saveErrors}
  onChange={(custom) => setDraft({ ...draft, custom })}
/>;

// The list
const columns = [
  ...ownColumns,
  ...customFieldColumns<Product>(defs, { valuesOf: (row) => row.custom }),
];
```

## Concepts

- **Entity**: the kind of record a field belongs to, named as the data contract names an
  entity (§3.2): `<package short name>.<entity>`, `product.product`, `party.account`,
  `asset.asset`.
- **Scope**: `""` for every record of the entity, a plain name (a file type: `dava`), or the
  record that types the records (`customFieldScope("asset.type", typeId)` →
  `asset.type:<typeId>`, the fields of one asset type). A record of scope `x` sees the
  entity-wide fields and those of `x`. A key is unique among the fields one record sees; the
  same key in two scopes keeps one type.
- **Key**: folded to lower case when saved (`Renk` → `renk`), then lower-case letters, digits
  and `_`, starting with a letter, at most 40 characters: safe as a JSON path and inside SQL.
  `field_key` is its own folded key column (data contract §8.4): a CHECK lets only that form
  into the file, as TEXT with no embedded NUL (SQLite's `length()` and `GLOB` stop at one), in
  any file encoding (UTF-8, UTF-16le, UTF-16be).
- **Key uniqueness, in the file and in the store**: the live unique index holds a key once per
  entity and scope, whoever writes the row (the store, a sync, a hand edit); `renk` in scope
  `dava` and `renk` in scope `sozluk` are two fields. Two rules span scopes and only the store
  keeps them (`checkFieldDefinition`): an entity-wide key is taken in every scope of its entity,
  and one key keeps one type in all of them. A row that bypasses the store (a sync's apply, a
  hand edit) can leave a live entity-wide `renk` beside a live `renk` of scope `x`; both then
  read and write `custom.renk` of a record of scope `x`, so the program lists both in that scope
  and the user archives one.
- **Definition vs value**: definitions live in `customfield_definition`; values live in the host's
  record (`product_product.custom_json`), so a record and its values are written, synced, backed up,
  exported and restored together. A value change is a write of the record; the values are never
  synced on their own.
- **Archive, not delete**: an archived field leaves forms, lists and exports; records keep its
  values and restoring brings everything back. Only an archived field the user made can be
  removed (`remove`, a soft delete); `clearCustomValues` then takes its values off the records.
- **Package fields** (`source: "package"`) come from the program's sector package. The user can
  rename, hide and archive them, never remove them; `installFields` adds what is missing and the
  choices a field lacks, and never overwrites the user's changes.
- **`custom.<key>`** (`customFieldRef`) is the name a field goes by among the host's own names:
  its import field key, list column key, sort key and print binding.

## Tables

Every table starts with `customfield_` (ORTAK §2) and is declared in
`CUSTOM_FIELD_TABLES` (register them with data's `createTableRegistry` after `DATA_TABLES`).

| Table                    | Class (data contract §1) | Synced | What it holds                                                                |
| ------------------------ | ------------------------ | ------ | ---------------------------------------------------------------------------- |
| `customfield_definition` | main                     | yes    | A field of an entity or scope: type, settings, order, switches; soft-deleted |
| `customfield_schema`     | auxiliary                | no     | The tables' version (`migrateCustomFieldSchema`)                             |

The host's record carries two more columns (`customValueColumns`): `custom_json` (JSON, the values)
and `custom_search` (text, one of the record's search fields).

Specification names and code names (the common columns map as in data contract §3.1):

| Specification                                        | Code                                                                   |
| ---------------------------------------------------- | ---------------------------------------------------------------------- |
| `varlik`, `kapsam`, `alan_kodu`, `etiket`, `tur`     | `customfield_definition.entity`, `scope`, `field_key`, `label`, `type` |
| `aciklama`, `zorunlu`, `sira`, `kaynak`              | `hint`, `required`, `position`, `source`                               |
| `listede`, `ciktida`, `disa_aktarimda`, `aranabilir` | `show_in_list`, `show_in_print`, `show_in_export`, `searchable`        |
| `ayarlar`, `arsiv`                                   | `config` (JSON), `archived_at` (an instant)                            |
| `ozel_alanlar`                                       | the host's `custom_json` (JSON)                                        |

## API reference

### Pure entry: `@handijitcom/domain-custom-field`

| Export                                                                                                                                                                       | What it does                                                                                                     |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `normalizeFieldInput(input)`                                                                                                                                                 | Fills every setting with its default, trims texts, folds the key, keeps only the settings the type reads.        |
| `checkFieldDefinition(draft, siblings, { previous, texts })`                                                                                                                 | Every reason a definition cannot be saved (`FieldProblem[]`: `code`, `path`, `message`).                         |
| `fieldKeyFromLabel(label, taken)`                                                                                                                                            | `"Ruhsat No."` → `ruhsat_no`; `_2`, `_3` … against `taken`.                                                      |
| `customFieldScope(entity, id)`                                                                                                                                               | `asset.type:<id>`, the scope of the records another record types.                                                |
| `checkCustomValue(field, raw, texts)`                                                                                                                                        | Reads one value: `{ ok: true, value }` (undefined = empty) or `{ ok: false, code, message }`.                    |
| `validateCustomValues(fields, input, { previous, isTaken, texts })`                                                                                                          | Checks the active fields and merges over `previous`; `{ ok, values, errors }`.                                   |
| `parseCustomValues(json)` / `serializeCustomValues(values)`                                                                                                                  | The JSON column; damage reads as `{}`; keys sorted on write.                                                     |
| `formatCustomValue(field, value, { format, texts })`                                                                                                                         | A value as the user reads it (`12,5 cm`, `1.234,56 TL`, `50,00 USD`, `31.12.2026`, labels, `Evet`).              |
| `inputTextOf(field, value)`                                                                                                                                                  | The text an input starts from, as a Turkish user types it (`1.250,5`, `1.234,56`, `YYYY-MM-DD`).                 |
| `activeFields(fields, scope)`                                                                                                                                                | Not archived, of the scope (`"*"` for every scope), in order.                                                    |
| `customFieldSearchText(fields, values, options)`                                                                                                                             | The searchable values, folded as `@handijitcom/data` folds a query.                                              |
| `customValueColumns({ column, searchColumn })` / `customValueColumnsSql(…)`                                                                                                  | The host's two value columns, as a `defineTable` declaration and as DDL.                                         |
| `customValuesPatch(fields, values, { column, searchColumn, format, texts })`                                                                                                 | What the host's record store writes: the sorted JSON and the search text.                                        |
| `customImportFields(fields, scope)`                                                                                                                                          | `ImportField`s for `@handijitcom/data`'s column mapping (`custom.<key>`, label and key as aliases).              |
| `readCustomCell(field, cell, texts)` / `readCustomImportRow(fields, row, { previous, texts })`                                                                               | Spreadsheet cells as values; a row merged over the record, required fields enforced.                             |
| `customExportColumns(fields, scope)` / `customExportCells(fields, values, options)`                                                                                          | `WriteColumn`s and cells for `writeXlsx` / `writeCsv` (numbers and money as real numbers, dates as dates).       |
| `customPrintLines(fields, values, options)`                                                                                                                                  | `{ key, label, text }` of the filled fields marked for print.                                                    |
| `customFilterOperators(type)` / `readCustomFilter(field, filter)`                                                                                                            | Operators per type; a filter's values read, or null when it cannot apply.                                        |
| `customFieldRef(key)` / `keyOfCustomFieldRef(ref)`                                                                                                                           | `renk` ↔ `custom.renk`.                                                                                          |
| `CustomFieldError`, `isCustomFieldError(value)`, `customFieldProblemsOf(error)`                                                                                              | The store's refusal (`@handijitcom/data`'s `ServiceError`: `INVALID`, `NOT_FOUND`, `CONFLICT`) and its problems. |
| `CUSTOM_FIELD_TEXTS`                                                                                                                                                         | Every user-facing word (Turkish); replace any with app-kit's `mergeTexts`.                                       |
| `CUSTOM_FIELD_TYPES`, `BARCODE_KINDS`, `CUSTOM_FIELD_LIMITS`, `CUSTOM_FIELD_KEY_PATTERN`, `CUSTOM_FIELD_ENTITY_PATTERN`, `CUSTOM_FIELD_SCOPE_PATTERN`, `CUSTOM_FIELD_PREFIX` | The constants.                                                                                                   |

### SQLite entry: `@handijitcom/domain-custom-field/sqlite`

| Export                                                                             | What it does                                                                                                                         |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `migrateCustomFieldSchema(db, { transaction })`                                    | Brings the tables to `CUSTOM_FIELD_SCHEMA_VERSION` with data's `migrateModule`; idempotent; a newer file throws `SchemaTooNewError`. |
| `customFieldSchemaVersion(db)`                                                     | The version recorded in `customfield_schema` (0 when none).                                                                          |
| `CUSTOM_FIELD_TABLES`, `CUSTOM_FIELD_SCHEMA_SQL`                                   | The table declarations (`defineTable`) and their DDL.                                                                                |
| `createCustomFieldStore(data, { texts })`                                          | `list`, `get`, `create`, `update(id, version, patch)`, `reorder`, `archive(id, version)`, `restore`, `remove`, `installFields`.      |
| `customFilterSql(field, filter, { column })`                                       | `{ sql, params }` for a `WHERE`, or null for an incomplete filter.                                                                   |
| `customSortSql(field, { column, direction })`                                      | An `ORDER BY` term, empty values last in both directions.                                                                            |
| `customValueSql(key, { column })`                                                  | `json_extract(column, '$.key')`, both names checked.                                                                                 |
| `customValueTaken(db, { table, column, field, value, idColumn, exceptId, where })` | Whether another live record holds the value of a unique field (text folded, barcode exact).                                          |
| `reindexCustomValues(store, fields, options)`                                      | Rebuilds the values' search text of the host's records through its record store, a page at a time.                                   |
| `clearCustomValues(store, key, fields, options)`                                   | Takes a removed field's values off the host's live records through its record store.                                                 |
| `registerCustomFieldFunctions(db)`                                                 | Adds `customfield_fold(text)` to the connection.                                                                                     |

Writes answer `{ field, reindex }`. `reindex` is true when the records' search text may have
changed (the field became searchable or stopped being, was archived or brought back, or a
searchable field's choices or unit changed): run `reindexCustomValues` over the entity's table.
A refused write throws `CustomFieldError` (`INVALID` with the problems in `fields` and
`details.problems`, `NOT_FOUND`, `WRONG_STATUS` for a field that cannot be removed; `details.reason` names the refusal); a stale
`version` throws data's `DataError` `VERSION_CONFLICT`.

### React entry: `@handijitcom/domain-custom-field/react`

| Export                                                                             | What it is                                                                                      |
| ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `CustomFieldEditor`                                                                | The settings screen: list, order, badges, archive and restore, and the new or edit dialog.      |
| `CustomFieldInputs`                                                                | The record form's inputs, controlled (`values`, `onChange`, `errors`), checked on blur.         |
| `customFieldColumns(fields, { valuesOf, scope, isSortable, drop, format, texts })` | `Column`s for app-kit's `VirtualTable` (`texts`: `useCustomFieldTexts()` in the host's screen). |
| `CustomFieldDetails`                                                               | A description list of the filled values, for a detail pane.                                     |
| `CustomFieldFilters`                                                               | Filter rows: field, condition, value (two for "between").                                       |
| `CustomFieldTextsProvider`, `useCustomFieldTexts`                                  | App-kit's `createTextsContext`: a program's words over the defaults for every screen below it.  |

## Semantics

| Type          | Stored as                                                        | Typed / imported as                                                      |
| ------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `text`        | the trimmed string                                               | anything; at most `config.maxLength` characters (default 500)            |
| `number`      | a whole number at `config.decimals` (0–3): 12,5 at 1 place → 125 | `1.250,75`, `1250.75`, an Excel number; rounded half away from zero      |
| `money`       | a `Kurus` in the minor unit of `config.currency` (default TRY)   | `1.234,56 TL`, `₺5`, `50 USD`, an Excel number in that currency          |
| `date`        | `YYYY-MM-DD`                                                     | `31.12.2026`, `31/12/2026`, `2026-12-31`, an Excel date (its UTC day)    |
| `select`      | the choice's `value`                                             | the value or the label (Turkish-folded)                                  |
| `multiSelect` | an array of values, in the choices' order                        | a list, or `a; b`, `a \| b`, `a, b`                                      |
| `boolean`     | `true`; no is not stored                                         | `evet`, `e`, `var`, `x`, `1`, `true` / `hayır`, `h`, `yok`, `0`, `false` |
| `barcode`     | the trimmed string                                               | per `config.barcode`; EAN and GTIN check digits verified                 |

- Numbers never pass through floating point (data contract §4): typed text and spreadsheet
  numbers are read by `@handijitcom/decimal`, `min` and `max` are in the stored scale, and an
  export cell is the real number the value stands for (`toNumber`).
- An empty value is never stored; the key is removed. A **required** field refuses an empty
  value; a required yes/no field must be yes (a consent box).
- Keys the active fields do not cover (archived fields, other scopes, a newer program's fields)
  are carried over from `previous` unchanged.
- A saved field's entity, scope, key, type and source never change, nor a number's decimals or
  a money field's currency (the values are in their scale; a second currency is a second
  field). A saved choice is archived, never removed (records may hold it); an archived choice is
  no longer offered but still reads and shows.
- **Unique** text and barcode fields: the host answers `isTaken`; `customValueTaken` does it in
  one query over live records, a text field Turkish-folded (`Çiçek` and `cicek` are one value),
  a barcode exact (for a large table, add an expression index on the expression
  `customValueSql` gives).
- A record whose JSON column is not JSON (a hand edit, a bad sync) reads as one without values
  in every query of the sqlite entry instead of failing it (`json_valid` guards SQLite's JSON
  functions), as `parseCustomValues` reads it.
- A value that does not fit its field (a damaged file, a hand edit) is shown as it is, never
  thrown on; a stored choice the field no longer has is marked "(kaldırılmış seçenek)".
- Filters read their values like stored values but without the field's limits; `contains` and a
  text `equals` compare Turkish-folded text; a yes/no "hayır" includes unset values.
- In a sync, a definition merges field by field like every main record (data contract §11.5);
  the search text `reindexCustomValues` writes is the same on every node.
- At most 100 active fields per entity, 200 choices per field; labels 60, hints 200, choice
  labels 80 and units 12 characters.

## Texts

Every message and word is in `CUSTOM_FIELD_TEXTS` (Turkish), with app-kit's one text pattern:

```tsx
import { mergeTexts } from "@handijitcom/app-kit";
import { CUSTOM_FIELD_TEXTS } from "@handijitcom/domain-custom-field";
import { CustomFieldTextsProvider } from "@handijitcom/domain-custom-field/react";

const words = { editor: { title: "Ek bilgiler" } };
// The screens below the provider
<CustomFieldTextsProvider texts={words}>{screens}</CustomFieldTextsProvider>;
// The store's refusals
createCustomFieldStore(data, { texts: words });
// The pure helpers take the whole texts
checkCustomValue(field, raw, mergeTexts(CUSTOM_FIELD_TEXTS, words));
```

## Bundle size

Unminified ES modules, gzip: about 15 kB for the pure entry, 7 kB for `sqlite`, 8 kB for
`react` and 1.1 kB for the stylesheet. `npm run size` reports them and fails over budget.

## TypeScript

Types ship with every entry (`.d.ts` for CommonJS, `.d.mts` for ES modules). Ids are
`@handijitcom/data`'s branded UUIDv7s (`CustomFieldId` is `Id<"customfield.definition">`); times are ISO
8601 instants. `ValueCheck` and `ValidateValuesResult` are tagged unions on `ok`; narrow before
reading.

## Migrating from @handijit/domain-custom-field 0.5

0.5.0 was never published and no program used it, so 1.0.0 starts the table anew (one schema
step) instead of moving data.

| 0.5                                                   | 1.0                                                                             |
| ----------------------------------------------------- | ------------------------------------------------------------------------------- |
| `@handijit/domain-custom-field`                       | `@handijitcom/domain-custom-field`                                              |
| tables `ozelalan_tanim`, `ozelalan_schema`            | `customfield_definition`, `customfield_schema`                                  |
| `CustomFieldId` = `Id<"ozelalan.tanim">`              | `Id<"customfield.definition">`                                                  |
| host columns `ozel`, `ozel_search` (default)          | `custom_json`, `custom_search` (`CUSTOM_VALUES_COLUMN`, `CUSTOM_SEARCH_COLUMN`) |
| `searchColumn` default `<column>_search`              | `customSearchColumnOf(column)`: `_json` dropped, then `_search`                 |
| refs and import keys `ozel.<key>`, type `ozel:<type>` | `custom.<key>`, `custom:<type>` (`CUSTOM_FIELD_PREFIX`)                         |
| SQL function `ozelalan_fold`                          | `customfield_fold`                                                              |
| `CUSTOM_FIELD_SCHEMA_V1_SQL`                          | `CUSTOM_FIELD_SCHEMA_SQL`                                                       |
| `remove` of an active or package field: `CONFLICT`    | `WRONG_STATUS`; every refusal carries `details.reason`                          |
| CSS classes `hd-ozel-alan-*`, input ids `ozel-alan-*` | `hd-custom-field-*`, `custom-field-*`                                           |
| peers ui 2, data 0.9, app-kit 0.5 …                   | ui 3.20, data 2.1, app-kit 1.0, decimal 1, print 1.1, tr-codes 1                |
| `program-tools verify contract`                       | removed                                                                         |

## Releasing

Add the version's section to `CHANGELOG.md`, raise `version` in `package.json` and push to
`master`: the publish workflow verifies, publishes with provenance, tags `v<version>` and
creates the GitHub Release.

## Contributing

```sh
npm install
npm run verify   # lint, architecture, typecheck, tests with 100 % coverage, build, build checks, size, package lint, tarball smoke
```

## License

[MIT](./LICENSE)
