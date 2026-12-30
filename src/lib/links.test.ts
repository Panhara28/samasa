import { describe, expect, it } from "vitest";
import { isInternalHref } from "./links";

describe("isInternalHref", () => {
  it.each(["/", "/cis/CI-0001", "/changes?id=CHG-1", "/guide#top"])("accepts %s", (href) => {
    expect(isInternalHref(href)).toBe(true);
  });
  it.each([
    "https://example.com",
    "//example.com/x",
    "/\\example.com",
    "javascript:alert(1)",
    "cis",
    "",
    " /cis",
    null,
    42,
  ])("refuses %s", (href) => {
    expect(isInternalHref(href)).toBe(false);
  });
});
