import { describe, expect, it } from "vitest";
import { AUDIT_SUBJECTS } from "@/types";
import { auditChange, auditValue, SUBJECT_ICON, SUBJECT_LABEL, subjectHref } from "./audit";

describe("subjectHref", () => {
  it.each([
    ["ci", "CI-0001", "/cis/CI-0001"],
    ["problem", "PRB-1 & 2", "/problems?id=PRB-1%20%26%202"],
    ["ciType", "server", "/ci-types"],
    ["workflow", "WF-1", "/workflows"],
    ["haNode", "N-1", "/health"],
  ] as const)("%s %s goes to %s", (subject, subjectId, href) => {
    expect(subjectHref({ subject, subjectId, action: "update" })).toBe(href);
  });

  it("has nowhere to go once the thing is deleted", () => {
    expect(subjectHref({ subject: "ci", subjectId: "CI-1", action: "delete" })).toBeNull();
  });
});

describe("labels and icons", () => {
  it("names every kind, and gives every kind but CIs an icon", () => {
    for (const k of AUDIT_SUBJECTS) {
      expect(SUBJECT_LABEL[k]).toBeTruthy();
      if (k !== "ci") expect(SUBJECT_ICON[k]).toBeTruthy();
    }
  });
});

describe("auditValue", () => {
  it.each([
    ["text", "text"],
    [[{ label: "IP" }, { label: "Rack" }], "IP, Rack"],
    [
      [
        { label: "IP", type: "text", required: true },
        { label: "Size", type: "select", required: false, options: ["S", "M"] },
      ],
      "IP (text, required), Size (select, S/M)",
    ],
    [["a", "b"], "a, b"],
    [3, "3"],
    [{ a: 1 }, '{"a":1}'],
    [undefined, ""],
  ])("auditValue(%j) is %j", (v, expected) => {
    expect(auditValue(v)).toBe(expected);
  });
});

describe("auditChange", () => {
  it("shows a change to an attribute's type or required flag", () => {
    const [a, b] = auditChange(
      [{ label: "IP", type: "text", required: false }],
      [{ label: "IP", type: "text", required: true }],
    );
    expect(a).toBe("IP (text)");
    expect(b).toBe("IP (text, required)");
  });

  it("falls back to the full values when the short texts read the same", () => {
    const [a, b] = auditChange([{ label: "IP", key: "ip" }], [{ label: "IP", key: "ipv4" }]);
    expect(a).not.toBe(b);
    expect(b).toContain("ipv4");
  });
});
