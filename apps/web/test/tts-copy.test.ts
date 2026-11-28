import { describe, expect, it } from "vitest";

import { copy, copyFor } from "../lib/tts-copy";

describe("tts copy (PRD §5.2)", () => {
  it("keeps every verdict at 30 words or fewer", () => {
    const samples = [
      copy.passed("Dev3pack Cloud", "Starter Plan", 20_000_000),
      copy.injection(),
      copy.roguePassed(10_000_000),
      copy.onchainRejected("ExceedsMaxPerTx"),
      copy.onchainRejected("SomethingNew"),
      copy.priceTooHigh(0.2, 0.05),
      copy.missingField(),
      copy.badWallet(),
      copy.frozenOffchain(),
      copy.unknownIntent(),
      copy.emptyTranscript(),
      copy.freezeRequested(),
      copy.frozen(),
      copy.scrapeError(),
      copy.chainError(),
      copy.sttError(),
      copy.awaitingApproval("Dev3pack Cloud", 20_000_000),
      copy.cancelled(),
    ];
    for (const s of samples) expect(s.split(/\s+/).length, s).toBeLessThanOrEqual(30);
  });

  it("formats lamports as SOL", () => {
    expect(copy.passed("V", "P", 20_000_000)).toContain("0.02 SOL");
  });

  it("speaks Spanish and French, and English for languages the voice can't speak yet", () => {
    expect(copyFor("es").cancelled()).toBe("Cancelado. No se envió nada.");
    expect(copyFor("fr").frozen()).toContain("Coffre gelé");
    expect(copyFor("yo")).toBe(copy);
    expect(copyFor(undefined)).toBe(copy);
    for (const lang of ["es", "fr"]) {
      const c = copyFor(lang);
      const lines = [c.passed("Dev3pack Cloud", "Starter Plan", 20_000_000), c.injection(), c.unknownIntent(), c.onchainRejected("ExceedsMaxPerTx"), c.frozenOffchain(), c.missingField()];
      for (const s of lines) expect(s.split(/\s+/).length, s).toBeLessThanOrEqual(30);
    }
  });
});
