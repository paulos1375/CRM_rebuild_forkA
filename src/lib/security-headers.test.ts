import { describe, expect, it } from "vitest";
import { securityHeaders } from "./security-headers";

const header = (key: string) => securityHeaders.find((h) => h.key.toLowerCase() === key.toLowerCase())?.value;

describe("securityHeaders", () => {
  it("forbids showing the app inside another page, in old and new browsers", () => {
    expect(header("X-Frame-Options")).toBe("DENY");
    expect(header("Content-Security-Policy")).toContain("frame-ancestors 'none'");
  });
  it("stops browsers from guessing a file type", () => {
    expect(header("X-Content-Type-Options")).toBe("nosniff");
  });
  it("shares only the origin with other sites, and nothing on a downgrade", () => {
    expect(header("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
  });
  it("switches off browser features the app never uses", () => {
    const policy = header("Permissions-Policy") ?? "";
    for (const feature of ["camera", "microphone", "geolocation", "payment"]) expect(policy).toContain(`${feature}=()`);
  });
  it("sets each header once, and no weakening values", () => {
    const keys = securityHeaders.map((h) => h.key.toLowerCase());
    expect(new Set(keys).size).toBe(keys.length);
    expect(header("Content-Security-Policy")).not.toMatch(/unsafe-|\*/);
  });
});
