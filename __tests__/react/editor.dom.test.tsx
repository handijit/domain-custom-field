import {
  act,
  fireEvent,
  render as renderBare,
  screen,
  within,
} from "@testing-library/react";
import { type ReactElement, type ReactNode, useState } from "react";
import { describe, expect, test, vi } from "vitest";

import type { CustomFieldDefinition, CustomFieldInput } from "../../lib/index";
import { CustomFieldError } from "../../lib/index";
import { CustomFieldEditor } from "../../lib/react";
import type { CustomFieldEditorProps } from "../../lib/react";
import { openStore } from "../support/db";
import { violationsInBothThemes } from "../support/dom";
import { COLOURS, field } from "../support/fields";

const Main = ({ children }: { children: ReactNode }) => <main>{children}</main>;
const render = (ui: ReactElement) => renderBare(ui, { wrapper: Main });
const ENTITY = "product.product";

/** The editor over a real store, as a host wires it. */
const Wired = ({
  seed = [] as CustomFieldInput[],
  ...props
}: { seed?: CustomFieldInput[] } & Partial<CustomFieldEditorProps>) => {
  const [{ store }] = useState(() => {
    const opened = openStore();
    for (const input of seed) opened.store.create(input);
    return opened;
  });
  const read = () => store.list({ entity: ENTITY, includeArchived: true });
  const [fields, setFields] = useState<CustomFieldDefinition[]>(read);
  const refresh = () => setFields(read());
  return (
    <CustomFieldEditor
      entity={ENTITY}
      fields={fields}
      scopes={[{ value: "kitap", label: "Kitap" }]}
      onCreate={(input) => {
        store.create(input);
        refresh();
      }}
      onUpdate={(id, version, patch) => {
        store.update(id, version, patch);
        refresh();
      }}
      onReorder={(ids) => {
        store.reorder(ENTITY, ids);
        refresh();
      }}
      onArchive={(id, version) => {
        store.archive(id, version);
        refresh();
      }}
      onRestore={(id, version) => {
        store.restore(id, version);
        refresh();
      }}
      testId="editor"
      {...props}
    />
  );
};

const click = async (element: Element) => {
  await act(async () => {
    fireEvent.click(element);
  });
};
const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const choose = async (combobox: RegExp, option: string) => {
  await click(screen.getByRole("combobox", { name: combobox }));
  await click(screen.getByRole("option", { name: option }));
};
const save = () => click(screen.getByRole("button", { name: "Kaydet" }));
const rows = (name = "Özel alanlar") =>
  within(screen.getByRole("list", { name }))
    .getAllByRole("listitem")
    .map(
      (item) =>
        item.querySelector(".hd-custom-field-editor__label")?.textContent
    );

describe("CustomFieldEditor", () => {
  test("hides the switch and the badge the program has no use for, and keeps the field's value", async () => {
    const onUpdate = vi.fn();
    const seed = [
      {
        entity: ENTITY,
        key: "renk",
        label: "Renk",
        type: "text",
        showInPrint: true,
      },
    ] as CustomFieldInput[];
    const shown = () =>
      ["Çıktıda", "Dışa aktarımda"].filter(
        (badge) => screen.queryByText(badge) !== null
      );
    const switches = () =>
      [/Çıktılarda/, /dışa aktarımına/].map(
        (name) => screen.queryByRole("switch", { name }) !== null
      );
    const { rerender } = render(<Wired seed={seed} />);
    expect(shown()).toEqual(["Çıktıda", "Dışa aktarımda"]);
    rerender(<Wired hiddenSwitches={["print"]} />);
    expect(shown()).toEqual(["Dışa aktarımda"]);
    await click(screen.getByRole("button", { name: "Düzenle: Renk" }));
    expect(switches()).toEqual([false, true]);
    await click(screen.getByRole("button", { name: "Vazgeç" }));
    rerender(
      <Wired hiddenSwitches={["print", "export"]} onUpdate={onUpdate} />
    );
    expect(shown()).toEqual([]);
    await click(screen.getByRole("button", { name: "Düzenle: Renk" }));
    expect(switches()).toEqual([false, false]);
    type(/^Alan adı|^Ad/, "Renk kodu");
    await save();
    expect(onUpdate.mock.calls[0]?.[2]).toMatchObject({
      label: "Renk kodu",
      showInPrint: true,
      showInExport: true,
    });
  });

  test("promises no column or line where a switch is hidden", () => {
    render(<Wired hiddenSwitches={["export"]} />);
    expect(screen.queryByText(/Excel'de sütun/)).toBeNull();
    expect(screen.getByText(/kayıt kartına alan olarak/)).toBeTruthy();
  });

  test("empty, then a new field of each kind through the dialog", async () => {
    render(<Wired />);
    expect(screen.getByText("Henüz özel alan yok")).toBeTruthy();
    expect(await violationsInBothThemes()).toEqual([]);

    await click(screen.getByRole("button", { name: "Yeni alan" }));
    const dialog = screen.getByTestId("custom-field-dialog");
    expect(await violationsInBothThemes(dialog)).toEqual([]);
    await save();
    expect(within(dialog).getByText("Alan adını yazın.")).toBeTruthy();
    type(/^Alan adı/, "Ruhsat No.");
    expect(screen.getByLabelText(/^Alan kodu/)).toHaveProperty(
      "value",
      "ruhsat_no"
    );
    type(/^En çok karakter/, "");
    fireEvent.click(screen.getByRole("switch", { name: "Çok satırlı" }));
    fireEvent.click(
      screen.getByRole("switch", { name: "Her kayıtta farklı olmalı" })
    );
    await save();
    expect(
      screen.getByText("En çok karakter 1 ile 10.000 arasında olmalı.")
    ).toBeTruthy();
    type(/^En çok karakter/, "40");
    type(/^Açıklama/, "Ruhsattaki numara");
    await choose(/^Hangi kayıtlarda/, "Kitap");
    for (const name of [
      "Zorunlu",
      "Listede sütun olarak göster",
      "Çıktılarda ve etiketlerde göster",
      "Excel ve CSV dışa aktarımına ekle",
      "Aramada bul",
    ])
      fireEvent.click(screen.getByRole("switch", { name }));
    await save();
    expect(screen.queryByTestId("custom-field-dialog")).toBeNull();
    expect(rows()).toEqual(["Ruhsat No."]);
    expect(screen.getByText("Kitap")).toBeTruthy();

    // A number with its scale, range and unit.
    await click(screen.getByRole("button", { name: "Yeni alan" }));
    type(/^Alan adı/, "En");
    await choose(/^Alan türü/, "Sayı");
    await choose(/^Ondalık basamak/, "1");
    type(/^En küçük/, "10");
    type(/^En büyük/, "1");
    type(/^Birim/, "cm");
    await save();
    expect(screen.getByText(/En küçük ve en büyük değer/)).toBeTruthy();
    type(/^En büyük/, "abc");
    await save();
    type(/^En büyük/, "100,5");
    await save();

    // Money in dollars.
    await click(screen.getByRole("button", { name: "Yeni alan" }));
    type(/^Alan adı/, "Fiyat");
    await choose(/^Alan türü/, "Tutar");
    await choose(/^Para birimi/, "USD");
    type(/^En küçük/, "1,50");
    await save();

    // A date with its range.
    await click(screen.getByRole("button", { name: "Yeni alan" }));
    type(/^Alan adı/, "Tarih");
    await choose(/^Alan türü/, "Tarih");
    type(/^İlk tarih/, "2026-01-01");
    type(/^Son tarih/, "2026-12-31");
    fireEvent.click(screen.getByRole("switch", { name: "Zorunlu" }));
    await save();

    // A yes/no field explains what "required" means for it.
    await click(screen.getByRole("button", { name: "Yeni alan" }));
    type(/^Alan adı/, "Onay");
    await choose(/^Alan türü/, "Evet / Hayır");
    expect(
      screen.getByText("Kayıt ancak bu kutu işaretliyken kaydedilir.")
    ).toBeTruthy();
    await save();

    // A barcode.
    await click(screen.getByRole("button", { name: "Yeni alan" }));
    type(/^Alan adı/, "Kod");
    type(/^Alan kodu/, "barkod");
    type(/^Alan adı/, "Barkod");
    expect(screen.getByLabelText(/^Alan kodu/)).toHaveProperty(
      "value",
      "barkod"
    );
    await choose(/^Alan türü/, "Barkod");
    await choose(/^Barkod biçimi/, "EAN-13");
    fireEvent.click(
      screen.getByRole("switch", { name: "Her kayıtta farklı olmalı" })
    );
    await save();

    // A select: choices get their stored value from their label; a new one can go again.
    await click(screen.getByRole("button", { name: "Yeni alan" }));
    type(/^Alan adı/, "Renk");
    await choose(/^Alan türü/, "Seçim");
    await save();
    expect(screen.getByText("En az bir seçenek ekleyin.")).toBeTruthy();
    for (const label of ["Kırmızı", "Mavi", "Mavi 2", ""]) {
      await click(screen.getByRole("button", { name: "Seçenek ekle" }));
      const inputs = screen.getAllByLabelText(/^Seçenek adı/);
      fireEvent.change(inputs[inputs.length - 1]!, {
        target: { value: label },
      });
    }
    await click(screen.getByRole("button", { name: "Seçeneği kaldır 3" }));
    await save();
    expect(rows()).toEqual([
      "Ruhsat No.",
      "En",
      "Fiyat",
      "Tarih",
      "Onay",
      "Barkod",
      "Renk",
    ]);
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("edit, archive a choice, reorder, archive and restore a field", async () => {
    render(
      <Wired
        seed={[
          {
            entity: ENTITY,
            key: "renk",
            label: "Renk",
            type: "multiSelect",
            config: { choices: COLOURS },
          },
          {
            entity: ENTITY,
            key: "en",
            label: "En",
            type: "number",
            config: { decimals: 1, min: 5, unit: "cm" },
          },
          {
            entity: ENTITY,
            key: "fiyat",
            label: "Fiyat",
            type: "money",
            config: { max: 1_000_00 },
            source: "package",
          },
          {
            entity: ENTITY,
            key: "cilt",
            label: "Cilt",
            type: "text",
            scope: "defter",
          },
        ]}
      />
    );
    // A scope the editor was not given shows as it is.
    expect(screen.getByText("defter")).toBeTruthy();
    await click(screen.getByRole("button", { name: "Arşivle: Cilt" }));
    expect(rows()).toEqual(["Renk", "En", "Fiyat"]);
    expect(screen.getByText("Hazır")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Yukarı taşı: Renk" })
    ).toHaveProperty("disabled", true);
    expect(
      screen.getByRole("button", { name: "Aşağı taşı: Fiyat" })
    ).toHaveProperty("disabled", true);

    // Edit: the key, type and scale are locked; a saved choice is archived, not removed.
    await click(screen.getByRole("button", { name: "Düzenle: Renk" }));
    expect(
      screen.getByText("Kayıtlı alanın türü değiştirilemez.")
    ).toBeTruthy();
    expect(screen.getByLabelText(/^Alan kodu/)).toHaveProperty(
      "readOnly",
      true
    );
    expect(
      screen.getByRole("button", { name: "Seçeneği geri al 3" })
    ).toBeTruthy();
    await click(screen.getByRole("button", { name: "Seçeneği arşivle 1" }));
    await click(screen.getByRole("button", { name: "Seçeneği geri al 1" }));
    await click(screen.getByRole("button", { name: "Seçeneği arşivle 2" }));
    type(/^Alan adı/, "Renkler");
    await save();
    expect(rows()).toEqual(["Renkler", "En", "Fiyat"]);
    await click(screen.getByRole("button", { name: "Düzenle: En" }));
    expect(screen.getByLabelText(/^En küçük/)).toHaveProperty("value", "0,5");
    type(/^En küçük/, "");
    fireEvent.submit(
      screen.getByTestId("custom-field-dialog").querySelector("form")!
    );
    await act(async () => undefined);
    expect(screen.queryByTestId("custom-field-dialog")).toBeNull();
    await click(screen.getByRole("button", { name: "Düzenle: Fiyat" }));
    expect(screen.getByLabelText(/^En büyük/)).toHaveProperty(
      "value",
      "1.000,00"
    );
    await click(screen.getByRole("button", { name: "Vazgeç" }));

    await click(screen.getByRole("button", { name: "Aşağı taşı: Renkler" }));
    expect(rows()).toEqual(["En", "Renkler", "Fiyat"]);
    await click(screen.getByRole("button", { name: "Yukarı taşı: Fiyat" }));
    expect(rows()).toEqual(["En", "Fiyat", "Renkler"]);
    await click(screen.getByRole("button", { name: "Arşivle: Fiyat" }));
    expect(rows()).toEqual(["En", "Renkler"]);
    expect(rows("Arşivdeki alanlar")).toEqual(["Fiyat", "Cilt"]);
    await click(screen.getByRole("button", { name: "Geri al: Fiyat" }));
    await click(screen.getByRole("button", { name: "Geri al: Cilt" }));
    expect(
      screen.queryByRole("list", { name: "Arşivdeki alanlar" })
    ).toBeNull();
  });

  // Regression: ui 3's `Button` draws a `<button>` without a type, a submit button in a form, so
  // "Seçenek ekle" saved the half-filled dialog instead of adding a row.
  test("adding a choice adds a row and leaves the dialog open", async () => {
    const onCreate = vi.fn();
    render(<Wired onCreate={onCreate} />);
    await click(screen.getByRole("button", { name: "Yeni alan" }));
    type(/^Alan adı/, "Renk");
    await choose(/^Alan türü/, "Seçim");
    await click(screen.getByRole("button", { name: "Seçenek ekle" }));
    fireEvent.change(screen.getByLabelText("Seçenek adı 1"), {
      target: { value: "Kırmızı" },
    });
    await click(screen.getByRole("button", { name: "Seçenek ekle" }));
    expect(onCreate).not.toHaveBeenCalled();
    expect(screen.getAllByLabelText(/^Seçenek adı/)).toHaveLength(2);
  });

  test("fields at one position keep their id order", () => {
    const later = field(
      { key: "b", type: "text", label: "B" },
      { position: 0, id: "0193a3c4-7e21-7a3b-9c4d-0000000000b2" as never }
    );
    const earlier = field(
      { key: "a", type: "text", label: "A" },
      { position: 0, id: "0193a3c4-7e21-7a3b-9c4d-0000000000b1" as never }
    );
    const noop = vi.fn();
    const { rerender } = render(
      <CustomFieldEditor
        entity={ENTITY}
        fields={[later, earlier]}
        onCreate={noop}
        onUpdate={noop}
        onReorder={noop}
        onArchive={noop}
        onRestore={noop}
      />
    );
    expect(rows()).toEqual(["A", "B"]);
    rerender(
      <CustomFieldEditor
        entity={ENTITY}
        fields={[earlier, later]}
        onCreate={noop}
        onUpdate={noop}
        onReorder={noop}
        onArchive={noop}
        onRestore={noop}
      />
    );
    expect(rows()).toEqual(["A", "B"]);
  });

  test("a store refusal shows next to its setting; another failure as a sentence", async () => {
    const onCreate = vi
      .fn()
      .mockRejectedValueOnce(
        new CustomFieldError("INVALID", [
          { code: "KEY_TAKEN", path: "key", message: "Kod alınmış." },
        ])
      )
      .mockRejectedValueOnce(
        new CustomFieldError("INVALID", [
          { code: "TOO_MANY_FIELDS", path: "entity", message: "Çok alan." },
        ])
      )
      .mockRejectedValueOnce(new Error("disk"));
    render(<Wired onCreate={onCreate} scopes={[]} currencies={["TRY"]} />);
    await click(screen.getByRole("button", { name: "Yeni alan" }));
    expect(
      screen.queryByRole("combobox", { name: /^Hangi kayıtlarda/ })
    ).toBeNull();
    type(/^Alan adı/, "Renk");
    await save();
    expect(screen.getByText("Kod alınmış.")).toBeTruthy();
    await save();
    expect(screen.getByText("Çok alan.")).toBeTruthy();
    await save();
    expect(
      screen.getByText(
        "Alan kaydedilemedi. Bilgileri denetleyip yeniden deneyin."
      )
    ).toBeTruthy();
    await click(screen.getByRole("button", { name: "Kapat" }));
    expect(screen.queryByTestId("custom-field-dialog")).toBeNull();
  });

  test("a failed move, archive or restore shows a sentence; a read-only editor changes nothing", async () => {
    const fail = () => {
      throw new Error("x");
    };
    const { unmount } = render(
      <Wired
        seed={[
          { entity: ENTITY, key: "a", label: "A", type: "text" },
          { entity: ENTITY, key: "b", label: "B", type: "text" },
        ]}
        onReorder={fail}
        onArchive={fail}
      />
    );
    await click(screen.getByRole("button", { name: "Aşağı taşı: A" }));
    expect(screen.getByRole("alert").textContent).toContain(
      "Alan kaydedilemedi"
    );
    await click(screen.getByRole("button", { name: "Arşivle: A" }));
    expect(rows()).toEqual(["A", "B"]);
    unmount();
    render(
      <Wired
        seed={[{ entity: ENTITY, key: "a", label: "A", type: "text" }]}
        isReadOnly
      />
    );
    for (const name of ["Yeni alan", "Düzenle: A", "Arşivle: A"])
      expect(screen.getByRole("button", { name })).toHaveProperty(
        "disabled",
        true
      );
  });
});
