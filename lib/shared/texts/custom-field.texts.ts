import type { TextOverrides } from "@handijitcom/app-kit";

import type {
  BarcodeKind,
  CustomFieldType,
  FieldProblemCode,
  ValueProblemCode,
} from "../../types/field";
import type { CustomFilterOperator } from "../../types/filter";

/** What a value message is told about the field and its limits. */
type ValueMessageContext = {
  label: string;
  /** TOO_LONG: the longest value; TOO_SMALL and TOO_LARGE: the limit as the user reads it. */
  limit?: string;
};

/**
 * Every word the module shows: messages, type and operator names, and the editor's, the form's
 * and the filters' words. Turkish by default; a program lays its own words over any part with
 * app-kit's `mergeTexts(CUSTOM_FIELD_TEXTS, overrides)` or `CustomFieldTextsProvider`.
 */
type CustomFieldTexts = {
  types: Record<CustomFieldType, string>;
  barcodeKinds: Record<BarcodeKind, string>;
  operators: Record<CustomFilterOperator, string>;
  yes: string;
  no: string;
  /** Joins the labels of a multi-select value. */
  listSeparator: string;
  /** A stored choice the field no longer has. */
  unknownChoice: (value: string) => string;
  definition: Record<FieldProblemCode, string>;
  value: Record<ValueProblemCode, (context: ValueMessageContext) => string>;
  /** The field editor. */
  editor: {
    title: string;
    add: string;
    empty: string;
    emptyHint: string;
    /** The same where the program hides a switch (1.4). */
    emptyHintPlain: string;
    edit: string;
    archive: string;
    restore: string;
    moveUp: string;
    moveDown: string;
    archivedTitle: string;
    packageBadge: string;
    requiredBadge: string;
    listBadge: string;
    printBadge: string;
    exportBadge: string;
    scopeAll: string;
    newTitle: string;
    editTitle: string;
    save: string;
    cancel: string;
    close: string;
    label: string;
    key: string;
    keyHint: string;
    type: string;
    typeLocked: string;
    scope: string;
    hint: string;
    required: string;
    requiredBooleanHint: string;
    showInList: string;
    showInPrint: string;
    showInExport: string;
    searchable: string;
    maxLength: string;
    multiline: string;
    unique: string;
    decimals: string;
    min: string;
    max: string;
    unit: string;
    minDate: string;
    maxDate: string;
    choices: string;
    choiceLabel: string;
    addChoice: string;
    removeChoice: string;
    archiveChoice: string;
    restoreChoice: string;
    barcode: string;
    currency: string;
    saveFailed: string;
  };
  /** The record form. */
  form: {
    requiredLabel: string;
    selectPlaceholder: string;
    none: string;
    /** Written after a lira money input (another currency shows its code). */
    lira: string;
  };
  /** The filter rows. */
  filters: {
    title: string;
    add: string;
    remove: string;
    field: string;
    operator: string;
    value: string;
    from: string;
    to: string;
  };
};

/** Any part of the texts, at any depth; the rest stay the defaults. */
type CustomFieldTextOverrides = TextOverrides<CustomFieldTexts>;

/** The Turkish texts. */
const CUSTOM_FIELD_TEXTS: CustomFieldTexts = {
  types: {
    text: "Metin",
    number: "Sayı",
    money: "Tutar",
    date: "Tarih",
    select: "Seçim",
    multiSelect: "Çoklu seçim",
    boolean: "Evet / Hayır",
    barcode: "Barkod",
  },
  barcodeKinds: {
    any: "Serbest kod",
    code128: "Code 128",
    ean13: "EAN-13",
    ean8: "EAN-8",
    gs1: "GTIN (EAN-8, UPC, EAN-13, GTIN-14)",
  },
  operators: {
    contains: "içerir",
    equals: "eşittir",
    atLeast: "en az",
    atMost: "en çok",
    between: "arasında",
    anyOf: "şunlardan biri",
    allOf: "şunların hepsi",
    isTrue: "evet",
    isFalse: "hayır",
    empty: "boş",
    notEmpty: "dolu",
  },
  yes: "Evet",
  no: "Hayır",
  listSeparator: ", ",
  unknownChoice: (value) => `${value} (kaldırılmış seçenek)`,
  definition: {
    ENTITY_INVALID:
      "Kayıt türü paket kısa adı ve varlık adıyla yazılmalı (product.product gibi).",
    SCOPE_INVALID:
      "Alt tür küçük harf, rakam ve alt çizgiyle (en çok 40 karakter) ya da tür ve kimlikle (asset.type:<kimlik>) yazılmalı ya da boş bırakılmalı.",
    KEY_INVALID:
      "Alan kodu harfle başlamalı; yalnız küçük harf, rakam ve alt çizgi içermeli (en çok 40 karakter).",
    KEY_TAKEN: "Bu alan kodu bu kayıt türünde zaten var. Başka bir kod yazın.",
    KEY_TYPE_CLASH:
      "Bu alan kodu başka bir alt türde farklı bir alan türüyle kullanılıyor. Aynı türü seçin ya da başka bir kod yazın.",
    LABEL_EMPTY: "Alan adını yazın.",
    LABEL_TOO_LONG: "Alan adı en çok 60 karakter olabilir.",
    HINT_TOO_LONG: "Açıklama en çok 200 karakter olabilir.",
    TYPE_INVALID: "Alan türünü listeden seçin.",
    MAX_LENGTH_INVALID: "En çok karakter 1 ile 10.000 arasında olmalı.",
    DECIMALS_INVALID: "Ondalık basamak 0, 1, 2 ya da 3 olabilir.",
    RANGE_INVALID:
      "En küçük ve en büyük değer alanın basamağında geçerli sayılar olmalı; en küçük, en büyükten büyük olamaz.",
    UNIT_TOO_LONG: "Birim en çok 12 karakter olabilir.",
    DATE_RANGE_INVALID:
      "Tarih sınırları geçerli günler olmalı; ilk gün son günden sonra olamaz.",
    CHOICES_EMPTY: "En az bir seçenek ekleyin.",
    CHOICES_TOO_MANY: "Bir alanda en çok 200 seçenek olabilir.",
    CHOICE_INVALID:
      "Her seçeneğin bir adı olmalı (en çok 80 karakter) ve kodu küçük harf, rakam ve alt çizgiden oluşmalı.",
    CHOICE_DUPLICATE: "İki seçenek aynı ada ya da koda sahip olamaz.",
    CHOICE_REMOVED:
      "Kayıtlı bir seçenek silinemez; kayıtlarda kullanılıyor olabilir. Seçeneği arşivleyin.",
    BARCODE_KIND_INVALID: "Barkod biçimini listeden seçin.",
    CURRENCY_INVALID: "Para birimini listeden seçin.",
    TOO_MANY_FIELDS:
      "Bir kayıt türünde en çok 100 özel alan olabilir. Kullanılmayan alanları arşivleyin.",
    CHANGE_NOT_ALLOWED:
      "Kayıtlı bir alanın kodu, türü, kayıt türü, alt türü, ondalık basamağı ve para birimi değiştirilemez. Yeni bir alan ekleyin.",
    REMOVE_NOT_ALLOWED:
      "Yalnız arşivdeki ve sizin eklediğiniz alanlar kalıcı olarak silinebilir. Hazır alanları arşivleyin.",
    NOT_FOUND: "Alan bulunamadı; başka bir pencerede silinmiş olabilir.",
  },
  value: {
    REQUIRED: ({ label }) => `${label} boş bırakılamaz.`,
    WRONG_TYPE: ({ label }) => `${label} için geçerli bir değer girin.`,
    TOO_LONG: ({ label, limit }) =>
      `${label} en çok ${limit ?? ""} karakter olabilir.`,
    NOT_A_NUMBER: ({ label }) =>
      `${label} sayı olarak okunamadı. Örnek: 1.250,75`,
    TOO_SMALL: ({ label, limit }) => `${label} en az ${limit ?? ""} olabilir.`,
    TOO_LARGE: ({ label, limit }) => `${label} en çok ${limit ?? ""} olabilir.`,
    NOT_A_DATE: ({ label }) =>
      `${label} tarih olarak okunamadı. Örnek: 31.12.2026`,
    TOO_EARLY: ({ label, limit }) =>
      `${label} ${limit ?? ""} tarihinden önce olamaz.`,
    TOO_LATE: ({ label, limit }) =>
      `${label} ${limit ?? ""} tarihinden sonra olamaz.`,
    UNKNOWN_CHOICE: ({ label }) =>
      `${label} için listedeki seçeneklerden birini seçin.`,
    NOT_YES_NO: ({ label }) => `${label} için Evet ya da Hayır yazın.`,
    BARCODE_INVALID: ({ label, limit }) =>
      `${label} bu barkod biçimine uymuyor (${limit ?? ""}).`,
    BARCODE_CHECK_DIGIT: ({ label }) =>
      `${label}: kontrol hanesi tutmuyor. Barkodu yeniden okutun ya da rakamları denetleyin.`,
    TAKEN: ({ label }) =>
      `${label} başka bir kayıtta kullanılıyor; her kayıtta farklı olmalı.`,
  },
  editor: {
    title: "Özel alanlar",
    add: "Yeni alan",
    empty: "Henüz özel alan yok",
    emptyHint:
      "İşinize özgü bilgileri (renk kodu, ruhsat numarası, yazar) kayıt kartına alan olarak ekleyin. Alanlar listede sütun, çıktıda satır, Excel'de sütun olur.",
    emptyHintPlain:
      "İşinize özgü bilgileri (renk kodu, ruhsat numarası, yazar) kayıt kartına alan olarak ekleyin.",
    edit: "Düzenle",
    archive: "Arşivle",
    restore: "Geri al",
    moveUp: "Yukarı taşı",
    moveDown: "Aşağı taşı",
    archivedTitle: "Arşivdeki alanlar",
    packageBadge: "Hazır",
    requiredBadge: "Zorunlu",
    listBadge: "Listede",
    printBadge: "Çıktıda",
    exportBadge: "Dışa aktarımda",
    scopeAll: "Bütün kayıtlar",
    newTitle: "Yeni özel alan",
    editTitle: "Özel alanı düzenle",
    save: "Kaydet",
    cancel: "Vazgeç",
    close: "Kapat",
    label: "Alan adı",
    key: "Alan kodu",
    keyHint:
      "İçe ve dışa aktarımda kullanılır; alan kaydedildikten sonra değişmez.",
    type: "Alan türü",
    typeLocked: "Kayıtlı alanın türü değiştirilemez.",
    scope: "Hangi kayıtlarda",
    hint: "Açıklama",
    required: "Zorunlu",
    requiredBooleanHint: "Kayıt ancak bu kutu işaretliyken kaydedilir.",
    showInList: "Listede sütun olarak göster",
    showInPrint: "Çıktılarda ve etiketlerde göster",
    showInExport: "Excel ve CSV dışa aktarımına ekle",
    searchable: "Aramada bul",
    maxLength: "En çok karakter",
    multiline: "Çok satırlı",
    unique: "Her kayıtta farklı olmalı",
    decimals: "Ondalık basamak",
    min: "En küçük",
    max: "En büyük",
    unit: "Birim",
    minDate: "İlk tarih",
    maxDate: "Son tarih",
    choices: "Seçenekler",
    choiceLabel: "Seçenek adı",
    addChoice: "Seçenek ekle",
    removeChoice: "Seçeneği kaldır",
    archiveChoice: "Seçeneği arşivle",
    restoreChoice: "Seçeneği geri al",
    barcode: "Barkod biçimi",
    currency: "Para birimi",
    saveFailed: "Alan kaydedilemedi. Bilgileri denetleyip yeniden deneyin.",
  },
  form: {
    requiredLabel: "(zorunlu)",
    selectPlaceholder: "Seçin",
    none: "–",
    lira: "TL",
  },
  filters: {
    title: "Özel alan süzgeçleri",
    add: "Süzgeç ekle",
    remove: "Süzgeci kaldır",
    field: "Alan",
    operator: "Koşul",
    value: "Değer",
    from: "Başlangıç",
    to: "Bitiş",
  },
};

export type { CustomFieldTextOverrides, CustomFieldTexts, ValueMessageContext };
export { CUSTOM_FIELD_TEXTS };
