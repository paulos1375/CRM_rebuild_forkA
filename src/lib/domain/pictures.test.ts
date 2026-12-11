import { describe, expect, it } from "vitest";
import { checkPicture, initialsOf, MAX_PICTURE_BYTES, pictureUrl, sniffPictureKind } from "./pictures";

const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10]);
const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
const webp = Uint8Array.from([...Buffer.from("RIFF"), 1, 2, 3, 4, ...Buffer.from("WEBPVP8 ")]);

describe("sniffPictureKind (spec/14 rule 2)", () => {
  it("knows a JPEG, a PNG and a WebP by their first bytes", () => {
    expect(sniffPictureKind(jpeg)).toBe("jpeg");
    expect(sniffPictureKind(png)).toBe("png");
    expect(sniffPictureKind(webp)).toBe("webp");
  });
  it("refuses everything else: SVG, GIF, text, a RIFF file that is not WebP, truncated files", () => {
    expect(sniffPictureKind(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'></svg>"))).toBeNull();
    expect(sniffPictureKind(Buffer.from("GIF89a......"))).toBeNull();
    expect(sniffPictureKind(Buffer.from("hello world, not a picture"))).toBeNull();
    expect(sniffPictureKind(Uint8Array.from([...Buffer.from("RIFF"), 1, 2, 3, 4, ...Buffer.from("WAVEfmt ")]))).toBeNull();
    expect(sniffPictureKind(png.slice(0, 5))).toBeNull();
    expect(sniffPictureKind(new Uint8Array())).toBeNull();
  });
});

describe("checkPicture", () => {
  it("accepts the three kinds", () => {
    expect(checkPicture(jpeg)).toEqual({ ok: true, kind: "jpeg" });
    expect(checkPicture(png)).toEqual({ ok: true, kind: "png" });
    expect(checkPicture(webp)).toEqual({ ok: true, kind: "webp" });
  });
  it("refuses an empty file, one over 2 MB and an unknown kind, in that order", () => {
    expect(checkPicture(new Uint8Array())).toEqual({ ok: false, code: "empty" });
    const big = new Uint8Array(MAX_PICTURE_BYTES + 1);
    big.set(jpeg);
    expect(checkPicture(big)).toEqual({ ok: false, code: "too_large" });
    expect(checkPicture(Buffer.from("not a picture"))).toEqual({ ok: false, code: "unsupported" });
  });
  it("accepts a file of exactly 2 MB", () => {
    const exact = new Uint8Array(MAX_PICTURE_BYTES);
    exact.set(jpeg);
    expect(checkPicture(exact).ok).toBe(true);
  });
});

describe("initialsOf (spec/14 rule 4)", () => {
  it("takes the first letter of the first and the last word, in capitals", () => {
    expect(initialsOf("Paul ten Haaf")).toBe("PH");
    expect(initialsOf("frank de vries")).toBe("FV");
    expect(initialsOf("  Maaike   Bos ")).toBe("MB");
  });
  it("is one letter for a single word, and copes with accents and empty names", () => {
    expect(initialsOf("Madonna")).toBe("M");
    expect(initialsOf("émile zola")).toBe("ÉZ");
    expect(initialsOf("   ")).toBe("?");
  });
});

describe("pictureUrl", () => {
  it("puts the key in the address, so a new picture is a new address", () => {
    expect(pictureUrl(7, "7/abc.webp")).toBe("/employees/7/picture?v=7%2Fabc.webp");
    expect(pictureUrl(7, "7/abc.webp")).not.toBe(pictureUrl(7, "7/def.webp"));
  });
});
