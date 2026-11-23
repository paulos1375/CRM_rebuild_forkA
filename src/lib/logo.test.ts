import { describe, expect, it } from "vitest";
import { logoDomain, logoInitial, logoPath, logoServiceUrl, parseLogoSize } from "./logo";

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

describe("logoPath", () => {
  it("is the address on the app, by domain and size", () => {
    expect(logoPath("acme.nl", 48)).toBe("/logo/acme.nl?size=48");
  });
});

describe("parseLogoSize", () => {
  it("accepts only the two sizes the app uses", () => {
    expect(parseLogoSize("48")).toBe(48);
    expect(parseLogoSize("80")).toBe(80);
    for (const bad of [null, "", "0", "49", "5000", "48px", "abc"]) expect(parseLogoSize(bad)).toBeNull();
  });
});

describe("logoServiceUrl", () => {
  it("builds the service address for a domain, asking for a 404 when there is no logo", () => {
    const url = new URL(logoServiceUrl("https://img.logo.dev", "acme.nl", "pk_test", 48));
    expect(url.origin).toBe("https://img.logo.dev");
    expect(url.pathname).toBe("/acme.nl");
    expect(url.searchParams.get("token")).toBe("pk_test");
    expect(url.searchParams.get("size")).toBe("48");
    expect(url.searchParams.get("format")).toBe("png");
    expect(url.searchParams.get("fallback")).toBe("404");
  });
  it("encodes the token and ignores a trailing slash on the base", () => {
    const url = new URL(logoServiceUrl("https://img.logo.dev/", "acme.nl", "a b&c", 80));
    expect(url.pathname).toBe("/acme.nl");
    expect(url.searchParams.get("token")).toBe("a b&c");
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
