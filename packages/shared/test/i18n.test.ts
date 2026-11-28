import { describe, expect, it } from "vitest";

import { hasTranslation, languageInfo, LANGUAGE_CODES, MESSAGE_KEYS, translate } from "../src/i18n";

describe("i18n", () => {
  it("translates and fills placeholders, falling back to English", () => {
    expect(translate("es", "speak.readyToPay", { merchant: "Dev3pack", amount: "0.02 SOL" })).toBe("Listo para pagar 0.02 SOL a Dev3pack");
    expect(translate("fr", "nav.vault")).toBe("Coffre");
    expect(translate("xx", "nav.vault")).toBe("Vault");
    expect(translate(null, "welcome.start")).toBe("Get started");
  });

  it("covers every key in every language (only the English-replies note is optional)", () => {
    for (const lang of LANGUAGE_CODES) {
      const missing = MESSAGE_KEYS.filter((k) => !hasTranslation(lang, k) && k !== "lang.spokenEnglish");
      expect(missing, lang).toEqual([]);
    }
  });

  it("keeps the same placeholders as English", () => {
    for (const lang of LANGUAGE_CODES) {
      for (const k of MESSAGE_KEYS) {
        const want = (translate("en", k).match(/\{\w+\}/g) ?? []).sort();
        const got = (translate(lang, k).match(/\{\w+\}/g) ?? []).sort();
        expect(got, `${lang} ${k}`).toEqual(want);
      }
    }
  });

  it("maps languages to ElevenLabs codes and spoken support", () => {
    expect(languageInfo("yo")).toMatchObject({ sttCode: "yor", spoken: false });
    expect(languageInfo("es")).toMatchObject({ sttCode: "es", spoken: true });
    expect(languageInfo("nope").code).toBe("en");
  });
});
