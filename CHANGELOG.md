# Changelog

All notable changes to this package are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the package follows
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.4.0] - 2026-12-23

### Added

- `CustomFieldEditor`'s `hiddenSwitches` (`"print"`, `"export"`): a program that prints or exports no custom
  field hides that switch and its badge, each on its own. A field keeps the value it has. Without it nothing
  changes. The empty screen then says `emptyHintPlain`, which promises no line or column.

## [1.3.6] - 2026-12-22

### Changed

- `@handijitcom/app-kit` 8 is accepted beside 7: nothing this package uses changed in it.

## [1.3.5] - 2026-12-22

### Fixed

- The editor's "Yeni alan" is a secondary button, as every other "ekle" of a settings page: the page
  keeps its one primary for what it saves (TASARIM section 12).

## [1.3.4] - 2026-12-19

### Changed

- Works with `@handijitcom/app-kit` 7 (peer `|| ^7.0.0`): the license-key model (D43) changes only
  a program's start, frame and settings, nothing this package uses.
- Doc comments name the license (not the trial or the subscription) as what makes the program read-only.

## [1.3.3] - 2026-12-18

### Changed

- Works with `@handijitcom/app-kit` 6 (peer `|| ^6.0.0`): Back is now the shell's (owner, 18 Dec 2026, S1).

## [1.3.2] - 2026-12-16

### Changed

- Accepts `@handijitcom/app-kit` 5 (peer `^1.0.0 || ^2.0.0 || ^3.0.0 || ^4.0.0 || ^5.0.0`): 5 changes only the program frame
  (D41: Eklentiler in the menu, the sign-in gate), nothing this package uses.

## [1.3.1] - 2026-12-15

### Changed

- Accepts `@handijitcom/app-kit` 4 (peer `^1.0.0 || ^2.0.0 || ^3.0.0 || ^4.0.0`): 4.0 removed only the feature
  switches and the menu limit, which this package never used.

## [1.3.0] - 2026-12-15

### Changed

- Accepts `@handijitcom/app-kit` 3 (peer `^1.0.0 || ^2.0.0 || ^3.0.0`); tests run
  against it. The smoke test installs the peers at the lockfile's versions
  (`@handijitcom/config`'s `handijit-smoke-install`).

## [1.2.0] - 2026-12-15

### Changed

- Accepts the new majors; tests and the smoke test run against ui 4 and app-kit 2. Peers:
  `@handijitcom/ui` `^3.20.0 || ^4.0.0` and `@handijitcom/app-kit` `^1.0.0 || ^2.0.0`.
- The editor's "required" badge is `neutral` (was `ink`, gone in ui 4).

## [1.1.0] - 2026-12-13

### Added

- `CUSTOM_FIELD_MODULE` from `/sqlite`: the module (`customfield`) for `@handijitcom/engine-kit`'s migration
  chain, so an engine declares it without an adapter.

## [1.0.0] - 2026-12-12

First release under the `@handijitcom` scope: previously `@handijit/domain-custom-field` 0.5.0,
unpublished and used by no program, so the owner's decisions of 12 December 2026 are taken here:
English names, one schema step and no move of older data. The three entries are the same
(`@handijitcom/domain-custom-field`, `/sqlite`, `/react`). An archive build and this one were run
side by side on 188,010 random calls of the pure functions and 60 random SQLite scenarios
(5,436 store, host, filter, sort and uniqueness operations), names mapped; they differ only
where listed below. [The README's migration table](./README.md#migrating-from-handijitdomain-custom-field-05)
lists each change.

### Changed

- **Renamed** to `@handijitcom/domain-custom-field`; the entries import each other by the new
  name. Peers: `@handijitcom/app-kit` ^1.0, `data` ^2.1, `decimal` ^1.0, `print` ^1.1, `tr`
  ^1.1, `tr-codes` ^1.0, optional `ui` ^3.20.
- **English names** (ORTAK §2): the tables are `customfield_definition` and
  `customfield_schema` (module `customfield`, `CustomFieldId` = `Id<"customfield.definition">`),
  the SQL function `customfield_fold`, `CUSTOM_FIELD_SCHEMA_V1_SQL` → `CUSTOM_FIELD_SCHEMA_SQL`.
- **The host's columns are `custom_json` and `custom_search`** (were `ozel`, `ozel_search`):
  the defaults of `customValueColumns`, `customValueColumnsSql`, `customValuesPatch`,
  `reindexCustomValues` and `clearCustomValues`. New: `CUSTOM_VALUES_COLUMN`,
  `CUSTOM_SEARCH_COLUMN` and `customSearchColumnOf` (a named column's search column drops a
  `_json` suffix: `extra_json` → `extra_search`). The specification name stays `ozel_alanlar`.
- **Refs are `custom.<key>`** (were `ozel.<key>`): `CUSTOM_FIELD_PREFIX`, `customFieldRef`,
  `keyOfCustomFieldRef`, import field keys and list column and sort keys; an import field's
  `type` is `custom:<type>`.
- **Refusals follow ORTAK §10:** a `CustomFieldError` carries `details.reason`
  (`invalid`, `fieldNotFound`, `removeNotAllowed`); removing an active or a package field is
  `WRONG_STATUS` (was `CONFLICT`).
- **ui 3:** the editor's package badge is a solid neutral badge and its required badge `ink`
  (ui 3 has no `highlight` or `warning` tone); CSS classes are `hd-custom-field-*` and input
  ids `custom-field-<key>`.
- Typed days go through `@handijitcom/tr`'s `parseDateTr`, which also reads `31/12/2026`.

### Fixed

- A record whose JSON column is not JSON (a hand edit, a bad sync) failed every query that
  touched it with SQLite's "malformed JSON": the list's filters and sort, `customValueTaken` and
  `clearCustomValues`. The JSON functions now read such a record as one without values.
- The field dialog's "Seçenek ekle" button submitted the dialog (ui 3's `Button` has no
  default `type`), saving the half-filled field; every button of the editor and the filter rows
  is now `type="button"`.

### Removed

- The `program-tools` contract step (D10) and its test-results report; the tests are unit tests
  at 100 % coverage.

[Unreleased]: https://github.com/handijit/domain-custom-field/compare/v1.1.0...HEAD
[1.1.0]: https://github.com/handijit/domain-custom-field/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/handijit/domain-custom-field/releases/tag/v1.0.0
