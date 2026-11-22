import { afterEach, describe, expect, it, vi } from "vitest";
import { logActionError } from "./log-error";

afterEach(() => vi.restoreAllMocks());

describe("logActionError", () => {
  it("logs the action name and the error message", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    logActionError("createCompany", new Error("duplicate key value"));
    expect(spy).toHaveBeenCalledWith("[action] createCompany failed: duplicate key value");
  });
  it("handles something that is not an Error", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    logActionError("linkContact", "boom");
    logActionError("linkContact", undefined);
    expect(spy).toHaveBeenNthCalledWith(1, "[action] linkContact failed: boom");
    expect(spy).toHaveBeenNthCalledWith(2, "[action] linkContact failed: unknown error");
  });
  it("never logs the stack or the input, only one line", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    logActionError("x", new Error("a\nb"));
    expect(String(spy.mock.calls[0][0])).not.toContain("\n");
  });
});
