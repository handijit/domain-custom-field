import { describe, expect, test } from "vitest";

import {
  customFilterSql,
  customSortSql,
  customValueTaken,
  clearCustomValues,
} from "../lib/sqlite";
import { openStore } from "./support/db";
import { COLOURS, field } from "./support/fields";

// Each test reproduces a bug of @handijit/domain-custom-field 0.5.0 and fails when the fix is
// reverted (NPM_PACKAGE.md section 19, "Hata düzeltme").

describe("a record whose JSON column is not JSON", () => {
  // 0.5.0 handed the column straight to SQLite's JSON functions, which raise "malformed JSON":
  // one damaged record (a hand edit, a bad sync) failed the whole list query, the uniqueness
  // check and the clearing of a removed field. Such a record now reads as one without values, as
  // `parseCustomValues` reads it.
  test("filters, sorts, the uniqueness check and clearing skip it", () => {
    const { db, host } = openStore();
    const colour = field({
      key: "renk",
      type: "select",
      config: { choices: COLOURS },
    });
    const tags = field({
      key: "etiket",
      type: "multiSelect",
      config: { choices: COLOURS },
    });
    const author = field({
      key: "yazar",
      type: "text",
      config: { unique: true },
    });
    host.insert({
      name: "good",
      custom_json: '{"renk":"mavi","etiket":["mavi"],"yazar":"Ada"}',
      custom_search: "",
    });
    host.insert({ name: "bad", custom_json: "bozuk", custom_search: "" });
    const names = (
      target: typeof colour,
      operator: "anyOf" | "allOf" | "empty",
      value?: string[]
    ) => {
      const fragment = customFilterSql(
        target,
        {
          key: target.key,
          operator,
          ...(value === undefined ? {} : { value }),
        },
        { column: "custom_json" }
      );
      return (
        db
          .prepare(
            `SELECT name FROM host_item WHERE ${fragment!.sql} ORDER BY name`
          )
          .all(...(fragment!.params as string[])) as { name: string }[]
      ).map((row) => row.name);
    };
    expect(names(colour, "anyOf", ["mavi"])).toEqual(["good"]);
    expect(names(tags, "anyOf", ["mavi"])).toEqual(["good"]);
    expect(names(tags, "allOf", ["mavi"])).toEqual(["good"]);
    expect(names(tags, "empty")).toEqual(["bad"]);
    expect(
      db
        .prepare(
          `SELECT name FROM host_item ORDER BY ${customSortSql(colour, { column: "custom_json" })}`
        )
        .all()
    ).toEqual([{ name: "good" }, { name: "bad" }]);
    expect(
      customValueTaken(db, {
        table: "host_item",
        column: "custom_json",
        field: author,
        value: "ada",
      })
    ).toBe(true);
    expect(clearCustomValues(host, "renk", [])).toBe(1);
  });
});
