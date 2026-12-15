import { describe, expect, it } from "vitest";
import { isTauri } from "../src/lib/platform";

describe("platform", () => {
  it("is not Tauri under Node", () => {
    expect(isTauri()).toBe(false);
  });
});
