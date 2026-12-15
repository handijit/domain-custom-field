#!/bin/sh
# The gate measures the source; this measures the tarball a consumer installs. It packs the built
# package, installs the tarball into an empty project with its peers, loads every entry by its
# published name as an ES module and as CommonJS, and runs real work through each: the pure
# rules, a migrated file with a field and a host record filtered by its value, and the record
# form drawn on the server. Run it after `npm run build`. Network access is needed for the peers.
set -e

ROOT="$(pwd)"
TARBALL="$ROOT/$(npm pack --silent | tail -n 1)"

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"; rm -f "$TARBALL"' EXIT
cd "$WORK"
npm init -y >/dev/null
npm install --ignore-scripts --no-audit --no-fund --loglevel=error \
  "$TARBALL" "@handijitcom/app-kit@^2.0.0" "@handijitcom/electron@^1.6.2" "@handijitcom/program-identity@^2.0.1" "@handijitcom/subscription@^1.2.1" "@handijitcom/data@^2.1.0" \
  "@handijitcom/decimal@^1.0.0" "@handijitcom/print@^1.3.0" "@handijitcom/tr@^1.1.0" \
  "@handijitcom/tr-codes@^1.0.0" "@handijitcom/ui@^4.0.0" react@^19.0.0 react-dom@^19.0.0 \
  react-bootstrap-icons@^1.11.0

test -f node_modules/@handijitcom/domain-custom-field/build/styles.css

cat > esm.mjs <<'JS'
import { DatabaseSync } from "node:sqlite";

import { createDataContext, createStore, migrateDataTables, COMMON_COLUMNS_SQL } from "@handijitcom/data/sqlite";
import { defineTable } from "@handijitcom/data";
import { checkCustomValue, customValueColumns, customValueColumnsSql, customValuesPatch, isCustomFieldError, normalizeFieldInput } from "@handijitcom/domain-custom-field";
import { createCustomFieldStore, customFilterSql, migrateCustomFieldSchema, registerCustomFieldFunctions } from "@handijitcom/domain-custom-field/sqlite";

const money = normalizeFieldInput({ entity: "product.product", key: "fiyat", label: "Fiyat", type: "money" });
if (checkCustomValue(money, "1.234,56 TL").value !== 123456) throw new Error("ESM: the pure entry is broken");

const db = new DatabaseSync(":memory:");
migrateDataTables(db);
migrateCustomFieldSchema(db);
registerCustomFieldFunctions(db);
db.exec(`CREATE TABLE host_item (${COMMON_COLUMNS_SQL}, name TEXT NOT NULL, ${customValueColumnsSql()}, search TEXT NOT NULL DEFAULT '')`);
const data = createDataContext(db);
const store = createCustomFieldStore(data);
const { field } = store.create({ entity: "product.product", key: "renk", label: "Renk", type: "text" });
const host = createStore(data, defineTable({ name: "host_item", prefix: "host_", class: "main", columns: { name: { type: "text" }, ...customValueColumns() }, search: ["name", "custom_search"] }));
host.insert({ name: "Kalem", ...customValuesPatch([field], { renk: "Kırmızı" }) });
const where = customFilterSql(field, { key: "renk", operator: "contains", value: "kirmizi" }, { column: "custom_json" });
if (db.prepare(`SELECT COUNT(*) AS n FROM host_item WHERE ${where.sql}`).get(...where.params).n !== 1)
  throw new Error("ESM: the sqlite entry is broken");
try {
  store.remove(field.id, field.version);
  throw new Error("ESM: an active field went");
} catch (error) {
  if (!isCustomFieldError(error) || error.code !== "WRONG_STATUS") throw error;
}
console.log("@handijitcom/domain-custom-field, /sqlite: ESM OK");
JS

cat > cjs.cjs <<'JS'
const { createElement } = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const { CUSTOM_FIELD_TEXTS, normalizeFieldInput } = require("@handijitcom/domain-custom-field");
const { CUSTOM_FIELD_SCHEMA_VERSION } = require("@handijitcom/domain-custom-field/sqlite");
const { CustomFieldDetails, CustomFieldEditor } = require("@handijitcom/domain-custom-field/react");

if (CUSTOM_FIELD_TEXTS.yes !== "Evet" || CUSTOM_FIELD_SCHEMA_VERSION !== 1)
  throw new Error("CJS: the pure or sqlite entry is broken");
const field = { ...normalizeFieldInput({ entity: "product.product", key: "imzali", label: "İmzalı", type: "boolean" }), id: "x", version: 1, position: 0, archivedAt: null, createdAt: "", updatedAt: "" };
const html = renderToStaticMarkup(createElement(CustomFieldDetails, { fields: [field], values: { imzali: true } }));
if (!html.includes("hd-custom-field-details") || !html.includes("Evet") || typeof CustomFieldEditor !== "function")
  throw new Error("CJS: the react entry is broken");
console.log("@handijitcom/domain-custom-field, /sqlite, /react: CJS OK");
JS

node esm.mjs
node cjs.cjs
