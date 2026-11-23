import { describe, expect, it } from "vitest";
import { fetchLogo } from "./logo-fetch";

const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

function answer(status: number, body: Uint8Array | string = "", type = "image/png"): typeof fetch {
  return (async () => new Response(body as BodyInit, { status, headers: { "content-type": type } })) as typeof fetch;
}

describe("fetchLogo", () => {
  it("returns the image of a logo", async () => {
    const result = await fetchLogo("https://img.logo.dev/acme.nl", answer(200, PNG));
    expect(result.kind).toBe("logo");
    if (result.kind === "logo") expect(Array.from(result.bytes)).toEqual(Array.from(PNG));
  });
  it("treats 404 as no logo, not as an error", async () => {
    expect(await fetchLogo("https://img.logo.dev/acme.nl", answer(404))).toEqual({ kind: "none" });
  });
  it("fails on a rejected key, a rate limit or a server error, so they are not cached", async () => {
    for (const status of [401, 403, 429, 500, 503]) {
      await expect(fetchLogo("https://img.logo.dev/acme.nl", answer(status))).rejects.toThrow(String(status));
    }
  });
  it("fails when the answer is not a PNG", async () => {
    await expect(fetchLogo("u", answer(200, PNG, "text/html"))).rejects.toThrow();
    await expect(fetchLogo("u", answer(200, "<html>", "image/png"))).rejects.toThrow();
  });
  it("fails on an empty or very large image", async () => {
    await expect(fetchLogo("u", answer(200, new Uint8Array(0)))).rejects.toThrow();
    const big = new Uint8Array(300_000);
    big.set(PNG);
    await expect(fetchLogo("u", answer(200, big))).rejects.toThrow();
  });
  it("fails when the service cannot be reached", async () => {
    const down = (async () => { throw new TypeError("fetch failed"); }) as typeof fetch;
    await expect(fetchLogo("u", down)).rejects.toThrow("fetch failed");
  });
});
