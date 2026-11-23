import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { isId } from "./ids";

describe("isId", () => {
  it("accepts a whole number of 1 or more", () => {
    expect(isId(1)).toBe(true);
    expect(isId(42)).toBe(true);
    expect(isId(Number.MAX_SAFE_INTEGER)).toBe(true);
  });
  it("refuses anything else, because a server action can be called with any value", () => {
    for (const bad of [0, -1, 1.5, NaN, Infinity, -Infinity, Number.MAX_SAFE_INTEGER + 1, "1", "1; drop table", "", null, undefined, {}, [], [1], true, BigInt(1)]) {
      expect(isId(bad)).toBe(false);
    }
  });
});

// Server actions are public endpoints and TypeScript types do not exist at runtime. This reads
// the source of every server action file and fails when an exported action takes an id
// parameter and does not check it with isId(). A new action cannot forget the guard.
function actionFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return actionFiles(path);
    return path.endsWith(".ts") && readFileSync(path, "utf8").startsWith('"use server"') ? [path] : [];
  });
}

describe("server actions check their ids", () => {
  const files = actionFiles(join(process.cwd(), "src/app"));

  it("finds the action files", () => {
    expect(files.length).toBeGreaterThanOrEqual(10);
  });

  for (const file of files) {
    const source = readFileSync(file, "utf8");
    const parts = source.split(/^export async function /m).slice(1);
    for (const part of parts) {
      const name = part.slice(0, part.indexOf("("));
      const signature = part.slice(part.indexOf("(") + 1, part.indexOf(")"));
      const idParams = signature
        .split(",")
        .map((p) => p.split(":")[0].trim())
        .filter((p) => /id$/i.test(p));
      for (const param of idParams) {
        it(`${file.split("src/app/")[1]}: ${name} checks ${param}`, () => {
          expect(part).toMatch(new RegExp(`isId\\(\\s*${param}\\s*\\)`));
        });
      }
    }
  }
});
