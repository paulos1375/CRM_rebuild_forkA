import { describe, expect, it } from "vitest";
import { websiteHref } from "./website";

describe("websiteHref", () => {
  it("keeps an http or https address as typed", () => {
    expect(websiteHref("https://acme.nl")).toBe("https://acme.nl");
    expect(websiteHref(" HTTP://acme.nl/about ")).toBe("HTTP://acme.nl/about");
  });
  it("adds https to a bare domain", () => {
    expect(websiteHref("acme.nl")).toBe("https://acme.nl");
    expect(websiteHref("www.acme.nl/team")).toBe("https://www.acme.nl/team");
    expect(websiteHref("localhost:3000")).toBe("https://localhost:3000");
  });
  it("does not link other schemes or empty and spaced values", () => {
    expect(websiteHref("javascript:alert(1)")).toBeNull();
    expect(websiteHref("data:text/html,x")).toBeNull();
    expect(websiteHref("mailto:a@b.nl")).toBeNull();
    expect(websiteHref("")).toBeNull();
    expect(websiteHref(null)).toBeNull();
    expect(websiteHref("our website")).toBeNull();
  });
});
