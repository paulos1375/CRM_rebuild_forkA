import { describe, expect, it } from "vitest";
import { logoDomain, logoInitial, logoUrl } from "./logo";

describe("logoDomain", () => {
  it("takes the host of a website as typed", () => {
    expect(logoDomain("acme.nl")).toBe("acme.nl");
    expect(logoDomain("https://www.Acme.nl/about?x=1#top")).toBe("acme.nl");
    expect(logoDomain("  http://acme.nl:8080/path  ")).toBe("acme.nl");
  });
  it("drops www and login details, and lowercases", () => {
    expect(logoDomain("WWW.ACME.NL")).toBe("acme.nl");
    expect(logoDomain("https://user:pw@acme.nl")).toBe("acme.nl");
  });
  it("keeps real subdomains", () => {
    expect(logoDomain("https://shop.acme.nl")).toBe("shop.acme.nl");
  });
  it("is null when there is no usable host", () => {
    expect(logoDomain(null)).toBeNull();
    expect(logoDomain("")).toBeNull();
    expect(logoDomain("   ")).toBeNull();
    expect(logoDomain("localhost")).toBeNull();
    expect(logoDomain("not a website")).toBeNull();
    expect(logoDomain("javascript:alert(1)")).toBeNull();
    expect(logoDomain("mailto:a@acme.nl")).toBeNull();
    expect(logoDomain("http://")).toBeNull();
    expect(logoDomain("192.168.0.1")).toBeNull();
  });
  it("refuses hosts with characters that do not belong in a domain", () => {
    expect(logoDomain("https://acme.nl/<script>")).toBe("acme.nl");
    expect(logoDomain("ac me.nl")).toBeNull();
    expect(logoDomain("acme..nl")).toBeNull();
    expect(logoDomain("-acme.nl")).toBeNull();
  });
});

describe("logoUrl", () => {
  it("builds the Logo.dev address for a domain, asking for a 404 when there is no logo", () => {
    const url = new URL(logoUrl("acme.nl", "pk_test", 48));
    expect(url.origin).toBe("https://img.logo.dev");
    expect(url.pathname).toBe("/acme.nl");
    expect(url.searchParams.get("token")).toBe("pk_test");
    expect(url.searchParams.get("size")).toBe("48");
    expect(url.searchParams.get("format")).toBe("png");
    expect(url.searchParams.get("fallback")).toBe("404");
  });
  it("encodes the token", () => {
    expect(new URL(logoUrl("acme.nl", "a b&c", 24)).searchParams.get("token")).toBe("a b&c");
  });
});

describe("logoInitial", () => {
  it("is the first letter of the name, uppercased", () => {
    expect(logoInitial("acme")).toBe("A");
    expect(logoInitial("  nordlicht Energie")).toBe("N");
  });
  it("handles accents, digits and empty names", () => {
    expect(logoInitial("Éclair")).toBe("É");
    expect(logoInitial("3M")).toBe("3");
    expect(logoInitial("")).toBe("?");
    expect(logoInitial("   ")).toBe("?");
  });
});
