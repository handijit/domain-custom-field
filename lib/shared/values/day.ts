import { isCalendarDate, toInstant } from "@handijitcom/data";
import { parseDateTr } from "@handijitcom/tr";

/** Türkiye's offset from UTC (+03:00 all year since 2016), which `parseDateTr` reads days in. */
const TURKIYE_OFFSET_MS = 3 * 60 * 60 * 1000;

/**
 * A day as the user or a spreadsheet writes it, `31.12.2026`, `31/12/2026` or `2026-12-31`, as
 * `YYYY-MM-DD` (`@handijitcom/tr`'s `parseDateTr` reads the Turkish form as the start of that day
 * in Türkiye, `@handijitcom/data` checks the ISO form), or null.
 */
const readDay = (text: string): string | null => {
  const trimmed = text.trim();
  if (isCalendarDate(trimmed)) return trimmed;
  const start = parseDateTr(trimmed);
  return start === undefined
    ? null
    : toInstant(start.getTime() + TURKIYE_OFFSET_MS).slice(0, 10);
};

/**
 * The calendar day of a spreadsheet date: `@handijitcom/data`'s readers make a day's cell midnight
 * UTC, so its day is the UTC one. Null for an invalid date or one outside the years 1000–9999.
 */
const dayOfDate = (date: Date): string | null => {
  const time = date.getTime();
  if (Number.isNaN(time)) return null;
  const year = date.getUTCFullYear();
  return year < 1000 || year > 9999 ? null : toInstant(time).slice(0, 10);
};

export { dayOfDate, readDay };
