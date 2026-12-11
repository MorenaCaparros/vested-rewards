import { describe, expect, it } from "vitest";

import { secretIn } from "./secrets";

describe("secrets in the heir's notes", () => {
  it("lets ordinary notes through", () => {
    expect(secretIn("Tengo Bitcoin en una wallet de hardware que está en la caja de casa.")).toBeNull();
    expect(secretIn("Cuenta en un exchange a mi nombre; el contacto es Ana, mi hermana.")).toBeNull();
  });

  it("stops a recovery phrase, even numbered, in English or Spanish", () => {
    const phrase = "abandon ability able about above absent absorb abstract absurd abuse access accident";
    expect(secretIn(`mi frase: ${phrase}`)).toMatch(/frase/);
    expect(secretIn(phrase.split(" ").map((w, i) => `${i + 1}. ${w}`).join("\n"))).toMatch(/frase/);
    expect(secretIn("ábaco abdomen abeja abierto abogado abono aborto abrazo")).toMatch(/frase/);
  });

  it("stops keys and passwords", () => {
    expect(secretIn("a".repeat(64))).toMatch(/clave/);
    expect(secretIn("PIN: 4821")).toMatch(/contraseña/);
  });
});
