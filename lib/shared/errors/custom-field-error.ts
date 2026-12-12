import { isServiceError, ServiceError } from "@handijitcom/data";
import type { ServiceErrorOptions } from "@handijitcom/data";

import type { FieldProblem, FieldProblemCode } from "../../types/field";

/**
 * Why a write of the definition store was refused (ORTAK §10):
 *
 * - `INVALID`: the definition breaks a rule; `fields` and `details.problems` say which and why.
 * - `NOT_FOUND`: the field does not exist (any more).
 * - `WRONG_STATUS`: the field does not take the operation in its state: only an archived field
 *   the user made may be removed.
 *
 * A stale `version` is data's `VERSION_CONFLICT`.
 */
type CustomFieldErrorCode = "INVALID" | "NOT_FOUND" | "WRONG_STATUS";

/** The refusal behind an error, in its `details.reason`. */
type CustomFieldRefusal = "invalid" | "fieldNotFound" | "removeNotAllowed";

const REASONS: Readonly<Record<CustomFieldErrorCode, CustomFieldRefusal>> =
  Object.freeze({
    INVALID: "invalid",
    NOT_FOUND: "fieldNotFound",
    WRONG_STATUS: "removeNotAllowed",
  });

/**
 * A refusal of the definition store with a sentence for the user (`message`, Turkish by
 * default), a `code`, the settings to correct (`fields`: `{ field: "config.choices", message }`),
 * `details.reason` (`CustomFieldRefusal`) and the problems themselves (`details.problems`, each
 * with its `FieldProblemCode`): `@handijitcom/data`'s `ServiceError`, so the data process's bridge
 * carries it to the editor with its class, code, fields and details. The store throws it;
 * `customFieldProblemsOf` reads it back.
 */
class CustomFieldError extends ServiceError<CustomFieldErrorCode> {
  constructor(
    code: CustomFieldErrorCode,
    problems: readonly FieldProblem[],
    options: Omit<ServiceErrorOptions, "fields" | "details"> = {}
  ) {
    super((problems[0] as FieldProblem).message, code, {
      ...options,
      fields: problems.map(({ path, message }) => ({ field: path, message })),
      details: {
        reason: REASONS[code],
        problems: problems.map(({ code: problem, path, message }) => ({
          code: problem,
          path,
          message,
        })),
      },
    });
    this.name = "CustomFieldError";
  }
}

/** True for a `CustomFieldError`, also one from another copy of this package or another process. */
const isCustomFieldError = (value: unknown): value is CustomFieldError =>
  isServiceError(value, "CustomFieldError");

const isProblem = (value: unknown): value is FieldProblem =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as { code?: unknown }).code === "string" &&
  typeof (value as { path?: unknown }).path === "string" &&
  typeof (value as { message?: unknown }).message === "string";

/**
 * The problems a `CustomFieldError` carries (after a process boundary too), or an empty list for
 * any other value: what the editor shows next to each setting.
 */
const customFieldProblemsOf = (error: unknown): FieldProblem[] => {
  if (!isCustomFieldError(error)) return [];
  const problems = error.details.problems;
  return Array.isArray(problems)
    ? problems.filter(isProblem).map(({ code, path, message }) => ({
        code: code as FieldProblemCode,
        path,
        message,
      }))
    : [];
};

export type { CustomFieldErrorCode, CustomFieldRefusal };
export { CustomFieldError, isCustomFieldError, customFieldProblemsOf };
