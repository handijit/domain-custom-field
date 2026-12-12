import { BASE_CURRENCY } from "@handijitcom/decimal";
import { isCurrencyCode, minorUnitOf } from "@handijitcom/tr-codes";

import type { CustomFieldConfig } from "../../types/field";

/**
 * The currency a money field's values are in: its `currency` setting, or the lira for a setting
 * the code table does not know (a damaged or hand-made definition, which the check refuses).
 */
const currencyOf = (config: Pick<CustomFieldConfig, "currency">): string =>
  isCurrencyCode(config.currency) ? config.currency : BASE_CURRENCY;

/** The decimal places of a money field's `Kurus`: its currency's minor unit (TRY 2, JPY 0). */
const minorDigitsOf = (config: Pick<CustomFieldConfig, "currency">): number =>
  minorUnitOf(currencyOf(config));

/** Currency marks a typed amount may carry: `₺`, `TL`, `TRY` and the field's own code. */
const withoutCurrency = (text: string, currency: string): string =>
  text
    .replaceAll("₺", "")
    .replace(
      new RegExp(
        `(^|[\\s\\d])(?:TL|TRY|${currency.replace(/[^A-Z0-9]/gi, "\\$&")})(?=$|[\\s\\d])`,
        "gi"
      ),
      "$1"
    )
    .trim();

export { currencyOf, minorDigitsOf, withoutCurrency };
