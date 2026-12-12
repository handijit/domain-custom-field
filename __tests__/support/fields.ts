import { normalizeFieldInput } from "../../lib/index";
import type {
  CustomFieldChoice,
  CustomFieldDefinition,
  CustomFieldId,
  CustomFieldInput,
} from "../../lib/index";

let counter = 0;

/** A saved field as the store gives it: the input normalized, numbered ids in creation order. */
const field = (
  input: Partial<CustomFieldInput> & Pick<CustomFieldInput, "key" | "type">,
  saved: Partial<
    Pick<CustomFieldDefinition, "id" | "position" | "archivedAt" | "version">
  > = {}
): CustomFieldDefinition => {
  counter += 1;
  return {
    ...normalizeFieldInput({
      entity: "product.product",
      label: input.key.charAt(0).toUpperCase() + input.key.slice(1),
      ...input,
    }),
    id: `0193a3c4-7e21-7a3b-9c4d-${String(counter).padStart(12, "0")}` as CustomFieldId,
    version: 1,
    position: counter,
    archivedAt: null,
    createdAt: "2026-12-12T07:00:00.000Z",
    updatedAt: "2026-12-12T07:00:00.000Z",
    ...saved,
  };
};

/** An active choice. */
const choice = (
  value: string,
  label: string,
  archived = false
): CustomFieldChoice => ({
  value,
  label,
  archived,
});

/** Choices of a colour field: two active, one archived. */
const COLOURS: CustomFieldChoice[] = [
  choice("kirmizi", "Kırmızı"),
  choice("mavi", "Mavi"),
  choice("eski", "Eski renk", true),
];

export { choice, COLOURS, field };
