import { describe, it, expect } from "vitest";
import { join, resolve } from "node:path";
import { isInsideDir } from "../../scripts/path-inside.js";

const media = resolve("/srv/app/node_modules/blockly/media");

describe("isInsideDir (dev server /media containment)", () => {
  it("accepts files inside the directory, including nested ones and names that start with two dots", () => {
    expect(isInsideDir(media, media + "/click.mp3")).toBe(true);
    expect(isInsideDir(media, join(media, "sub", "a.png"))).toBe(true);
    expect(isInsideDir(media, join(media, "..hidden"))).toBe(true);
  });
  it("rejects a sibling directory whose name starts with the same text (the startsWith bug)", () => {
    expect("/srv/app/node_modules/blockly/media-evil/x.png".startsWith(media)).toBe(true); // what the old check accepted
    expect(isInsideDir(media, media + "-evil/x.png")).toBe(false);
  });
  it("rejects parent traversal, however it is spelled, once the path is joined", () => {
    expect(isInsideDir(media, join(media, "../package.json"))).toBe(false);
    expect(isInsideDir(media, join(media, "..", "..", "..", "package.json"))).toBe(false);
    expect(isInsideDir(media, media + "/../package.json")).toBe(false);
  });
  it("rejects the directory itself and its parent", () => {
    expect(isInsideDir(media, media)).toBe(false);
    expect(isInsideDir(media, media + "/")).toBe(false);
    expect(isInsideDir(media, resolve(media, ".."))).toBe(false);
  });
  it("rejects an unrelated absolute path", () => {
    expect(isInsideDir(media, "/etc/passwd")).toBe(false);
  });
});
