import { createFormat } from "@handijitcom/app-kit";
import {
  fireEvent,
  render as renderBare,
  screen,
} from "@testing-library/react";
import { type ReactElement, type ReactNode, useState } from "react";
import { describe, expect, test, vi } from "vitest";

import type { CustomFieldFilter, CustomFieldValues } from "../../lib/index";
import { CUSTOM_FIELD_TEXTS } from "../../lib/index";
import {
  customFieldColumns,
  CustomFieldDetails,
  CustomFieldFilters,
  CustomFieldInputs,
  CustomFieldTextsProvider,
  useCustomFieldTexts,
} from "../../lib/react";
import { violationsInBothThemes } from "../support/dom";
import { COLOURS, field } from "../support/fields";

const Main = ({ children }: { children: ReactNode }) => <main>{children}</main>;
const render = (ui: ReactElement) => renderBare(ui, { wrapper: Main });

const author = field(
  { key: "yazar", type: "text", hint: "Tam adı", required: true },
  { position: 0 }
);
const note = field(
  { key: "not", type: "text", config: { multiline: true } },
  { position: 1 }
);
const pages = field(
  { key: "sayfa", type: "number", config: { unit: "sf", decimals: 1 } },
  { position: 2 }
);
const price = field({ key: "fiyat", type: "money" }, { position: 3 });
const dollars = field(
  { key: "usd", type: "money", config: { currency: "USD" }, showInList: false },
  { position: 4 }
);
const printed = field(
  {
    key: "basim",
    type: "date",
    config: { minDate: "2026-01-01", maxDate: "2026-12-31" },
  },
  { position: 5 }
);
const open = field({ key: "acik", type: "date" }, { position: 11 });
const colour = field(
  { key: "renk", type: "select", config: { choices: COLOURS } },
  { position: 6 }
);
const colourRequired = field(
  {
    key: "zemin",
    type: "select",
    required: true,
    config: { choices: COLOURS },
  },
  { position: 7 }
);
const tags = field(
  { key: "etiket", type: "multiSelect", config: { choices: COLOURS } },
  { position: 8 }
);
const signed = field({ key: "imzali", type: "boolean" }, { position: 9 });
const code = field({ key: "kod", type: "barcode" }, { position: 10 });
const FIELDS = [
  author,
  note,
  pages,
  price,
  dollars,
  printed,
  colour,
  colourRequired,
  tags,
  signed,
  code,
  open,
];

const Form = ({
  initial,
  ...props
}: { initial: CustomFieldValues } & Partial<
  Parameters<typeof CustomFieldInputs>[0]
>) => {
  const [values, setValues] = useState(initial);
  return (
    <>
      <CustomFieldInputs
        fields={FIELDS}
        values={values}
        onChange={setValues}
        {...props}
      />
      <output data-testid="values">{JSON.stringify(values)}</output>
    </>
  );
};
const values = () =>
  JSON.parse(
    screen.getByTestId("values").textContent ?? "{}"
  ) as CustomFieldValues;

describe("CustomFieldInputs", () => {
  test("an input per active field, controlled, each change one key", async () => {
    render(
      <Form
        initial={{ renk: "eski", etiket: ["eski"], sayfa: 125 }}
        testId="form"
      />
    );
    expect(screen.getByLabelText(/Yazar/)).toHaveProperty(
      "id",
      "custom-field-yazar"
    );
    fireEvent.change(screen.getByLabelText(/Yazar/), {
      target: { value: "Ada" },
    });
    fireEvent.change(screen.getByLabelText("Not"), {
      target: { value: "uzun" },
    });
    fireEvent.change(screen.getByLabelText("Sayfa"), {
      target: { value: "13" },
    });
    fireEvent.change(screen.getByLabelText("Fiyat"), { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("Basim"), {
      target: { value: "2026-02-01" },
    });
    fireEvent.click(screen.getByRole("checkbox", { name: "Imzali" }));
    expect(values()).toEqual({
      yazar: "Ada",
      not: "uzun",
      sayfa: "13",
      basim: "2026-02-01",
      imzali: true,
      renk: "eski",
      etiket: ["eski"],
    });
    // A held archived choice is still offered; "none" empties an optional select.
    fireEvent.click(screen.getByRole("combobox", { name: /^Renk/ }));
    expect(screen.getByRole("option", { name: "Eski renk" })).toBeTruthy();
    fireEvent.click(screen.getByRole("option", { name: "–" }));
    expect(values()).not.toHaveProperty("renk");
    fireEvent.click(screen.getByRole("combobox", { name: /^Zemin/ }));
    expect(screen.queryByRole("option", { name: "–" })).toBeNull();
    fireEvent.click(screen.getByRole("option", { name: "Mavi" }));
    expect(values()).toMatchObject({ zemin: "mavi" });
    fireEvent.click(screen.getByRole("button", { name: "Kırmızı" }));
    expect(values()).toMatchObject({ etiket: ["eski", "kirmizi"] });
    fireEvent.click(screen.getByRole("checkbox", { name: "Imzali" }));
    expect(values()).not.toHaveProperty("imzali");
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("a value is checked when its input loses focus; a save's errors show at once", () => {
    render(<Form initial={{}} errors={{ kod: "Kod hatalı." }} />);
    expect(screen.getByText("Kod hatalı.")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Sayfa"), {
      target: { value: "abc" },
    });
    expect(screen.queryByText(/sayı olarak okunamadı/)).toBeNull();
    fireEvent.blur(screen.getByLabelText("Sayfa"));
    fireEvent.blur(screen.getByLabelText("Sayfa"));
    expect(
      screen.getByText("Sayfa sayı olarak okunamadı. Örnek: 1.250,75")
    ).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Basim"), {
      target: { value: "2025-01-01" },
    });
    fireEvent.blur(screen.getByLabelText("Basim"));
    fireEvent.blur(screen.getByLabelText("Not"));
    fireEvent.blur(screen.getByLabelText(/Yazar/));
    expect(
      screen.getByText("Basim 01.01.2026 tarihinden önce olamaz.")
    ).toBeTruthy();
    expect(screen.getByText("Yazar boş bırakılamaz.")).toBeTruthy();
    expect(screen.getByText("TL")).toBeTruthy();
    expect(screen.getByText("USD")).toBeTruthy();
    expect(screen.getByText("sf")).toBeTruthy();
  });

  test("read-only and disabled forms change nothing", () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <CustomFieldInputs
        fields={FIELDS}
        values={{}}
        onChange={onChange}
        isReadOnly
      />
    );
    fireEvent.click(screen.getByRole("checkbox", { name: "Imzali" }));
    expect(onChange).not.toHaveBeenCalled();
    rerender(
      <CustomFieldInputs
        fields={FIELDS}
        values={{}}
        onChange={onChange}
        isDisabled
        idPrefix="x"
      />
    );
    expect(screen.getByLabelText(/Yazar/)).toHaveProperty("disabled", true);
    expect(screen.getByLabelText(/Yazar/)).toHaveProperty("id", "x-yazar");
  });

  test("nothing is drawn without an active field", () => {
    const { container } = render(
      <CustomFieldInputs fields={[]} values={{}} onChange={() => undefined} />
    );
    expect(container.querySelector(".hd-custom-field-form")).toBeNull();
  });
});

describe("CustomFieldDetails and customFieldColumns", () => {
  test("a description list of the values, dashes on request", async () => {
    const { rerender, container } = render(
      <CustomFieldDetails
        fields={FIELDS}
        values={{ yazar: "Ada", sayfa: 125, imzali: true }}
        testId="details"
      />
    );
    expect(screen.getByTestId("details").textContent).toBe(
      "YazarAdaSayfa12,5 sfImzaliEvet"
    );
    expect(await violationsInBothThemes()).toEqual([]);
    rerender(
      <CustomFieldDetails fields={[author, signed]} values={{}} isEmptyShown />
    );
    expect(container.textContent).toBe("Yazar–ImzaliHayır");
    rerender(
      <CustomFieldDetails
        fields={[author]}
        values={{}}
        format={createFormat()}
      />
    );
    expect(container.textContent).toBe("");
  });

  test("the list's columns: key, label, width, alignment, sort, cell", () => {
    type Row = { id: number; custom: CustomFieldValues };
    const columns = customFieldColumns<Row>(FIELDS, {
      valuesOf: (row) => row.custom,
    });
    expect(columns.map((column) => column.key)).toEqual([
      "custom.yazar",
      "custom.not",
      "custom.sayfa",
      "custom.fiyat",
      "custom.basim",
      "custom.renk",
      "custom.zemin",
      "custom.etiket",
      "custom.imzali",
      "custom.kod",
      "custom.acik",
    ]);
    expect(columns[0]).toMatchObject({
      label: "Yazar",
      hint: "Tam adı",
      sortKey: "custom.yazar",
      drop: 1,
      width: "minmax(120px, 1fr)",
    });
    expect(columns[2]).toMatchObject({
      align: "end",
      width: "minmax(96px, 120px)",
    });
    const plain = customFieldColumns<Row>([author], {
      valuesOf: (row) => row.custom,
      isSortable: false,
      drop: 3,
      scope: "",
      texts: CUSTOM_FIELD_TEXTS,
      format: createFormat(),
    });
    expect(plain[0]).not.toHaveProperty("sortKey");
    render(
      <>
        {columns[2]!.render({ id: 1, custom: { sayfa: 125 } })}
        {plain[0]!.render({ id: 1, custom: { yazar: "Ada" } })}
      </>
    );
    expect(screen.getByText("12,5 sf").className).toBe(
      "hd-custom-field-cell hd-custom-field-cell--number"
    );
    expect(screen.getByText("Ada").className).toBe("hd-custom-field-cell");
  });
});

describe("CustomFieldFilters", () => {
  const Filters = ({ initial = [] as CustomFieldFilter[] }) => {
    const [value, setValue] = useState(initial);
    return (
      <>
        <CustomFieldFilters
          fields={FIELDS}
          value={value}
          onChange={setValue}
          testId="filters"
        />
        <output data-testid="filters-value">{JSON.stringify(value)}</output>
      </>
    );
  };
  const filters = () =>
    JSON.parse(
      screen.getByTestId("filters-value").textContent ?? "[]"
    ) as CustomFieldFilter[];

  test("rows of field, condition and value; removable", async () => {
    render(<Filters />);
    fireEvent.click(screen.getByRole("button", { name: "Süzgeç ekle" }));
    expect(filters()).toEqual([{ key: "yazar", operator: "contains" }]);
    fireEvent.change(screen.getByLabelText("Değer 1"), {
      target: { value: "ada" },
    });
    expect(filters()).toEqual([
      { key: "yazar", operator: "contains", value: "ada" },
    ]);
    fireEvent.click(screen.getByRole("combobox", { name: /^Koşul 1/ }));
    fireEvent.click(screen.getByRole("option", { name: "boş" }));
    expect(filters()).toEqual([
      { key: "yazar", operator: "empty", value: "ada" },
    ]);
    expect(screen.queryByLabelText("Değer 1")).toBeNull();
    fireEvent.click(screen.getByRole("combobox", { name: /^Alan 1/ }));
    fireEvent.click(screen.getByRole("option", { name: "Sayfa" }));
    expect(filters()).toEqual([{ key: "sayfa", operator: "equals" }]);
    fireEvent.click(screen.getByRole("combobox", { name: /^Koşul 1/ }));
    fireEvent.click(screen.getByRole("option", { name: "arasında" }));
    fireEvent.change(screen.getByLabelText("Başlangıç 1"), {
      target: { value: "1" },
    });
    fireEvent.change(screen.getByLabelText("Bitiş 1"), {
      target: { value: "9" },
    });
    expect(filters()).toEqual([
      { key: "sayfa", operator: "between", value: "1", to: "9" },
    ]);
    expect(await violationsInBothThemes()).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Süzgeci kaldır 1" }));
    expect(filters()).toEqual([]);
  });

  test("choices as chips, days as date inputs, numbers kept as typed; an unknown field reads as the first", () => {
    render(
      <Filters
        initial={[
          { key: "renk", operator: "anyOf", value: ["eski"] },
          { key: "basim", operator: "atLeast", value: "2026-01-01" },
          { key: "sayfa", operator: "equals", value: 12 },
          { key: "gone", operator: "bogus" as never },
          { key: "renk", operator: "anyOf" },
          { key: "sayfa", operator: "equals", value: null },
        ]}
      />
    );
    expect(screen.getByRole("button", { name: "Eski renk" })).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button", { name: "Mavi" })[0]!);
    expect(filters()[0]).toEqual({
      key: "renk",
      operator: "anyOf",
      value: ["eski", "mavi"],
    });
    fireEvent.change(screen.getByLabelText("Değer 2"), {
      target: { value: "2026-02-01" },
    });
    expect(filters()[1]).toEqual({
      key: "basim",
      operator: "atLeast",
      value: "2026-02-01",
    });
    expect(screen.getByLabelText("Değer 3")).toHaveProperty("value", "12");
    expect(screen.getByLabelText("Değer 4")).toHaveProperty("value", "");
    expect(screen.getByLabelText("Değer 6")).toHaveProperty("value", "");
  });

  test("nothing is drawn when no field is in the list", () => {
    const { container } = render(
      <CustomFieldFilters
        fields={[dollars]}
        value={[]}
        onChange={() => undefined}
      />
    );
    expect(container.querySelector(".hd-custom-field-filters")).toBeNull();
  });
});

describe("CustomFieldTextsProvider", () => {
  test("lays the program's words over the defaults", () => {
    const Probe = () => <span>{useCustomFieldTexts().yes}</span>;
    render(
      <CustomFieldTextsProvider texts={{ yes: "Yes" }}>
        <Probe />
      </CustomFieldTextsProvider>
    );
    expect(screen.getByText("Yes")).toBeTruthy();
  });
});
