import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import {
  applyCascadePlan,
  didStandardCheckboxStateChange,
  parseTaskLine,
  planCascade,
} from "../src/cascade";

describe("task line parsing", () => {
  it("parses standard task lines without changing text", () => {
    const task = parseTaskLine("  - [x] Text with #tag and [[Link]]");

    assert.equal(task?.indent, "  ");
    assert.equal(task?.state, "x");
    assert.equal(task?.markerFromCh, 5);
    assert.equal(task?.isStandardState, true);
  });

  it("detects only standard checkbox state changes", () => {
    assert.equal(didStandardCheckboxStateChange("- [ ] A", "- [x] A"), true);
    assert.equal(didStandardCheckboxStateChange("- [x] A", "- [ ] A"), true);
    assert.equal(didStandardCheckboxStateChange("- [ ] A", "- [ ] Renamed"), false);
    assert.equal(didStandardCheckboxStateChange("- [-] A", "- [x] A"), false);
  });

  it("does not treat a checked child moved above its parent as a toggle", () => {
    assert.equal(
      didStandardCheckboxStateChange("- [ ] Parent", "  - [x] Completed child"),
      false,
    );
    assert.equal(
      didStandardCheckboxStateChange("  - [x] Completed child", "- [ ] Parent"),
      false,
    );
  });
});

describe("cascade planning", () => {
  it("checks multiple nested levels", () => {
    const lines = [
      "- [x] A",
      "  - [ ] B",
      "    - [ ] C",
    ];

    const plan = planCascade(lines, 0, { affectCustomCheckboxStates: false });

    assert.deepEqual(applyCascadePlan(lines, mustPlan(plan)), [
      "- [x] A",
      "  - [x] B",
      "    - [x] C",
    ]);
  });

  it("unchecks nested children", () => {
    const lines = [
      "- [ ] A",
      "  - [x] B",
      "    - [x] C",
    ];

    const plan = planCascade(lines, 0, { affectCustomCheckboxStates: false });

    assert.deepEqual(applyCascadePlan(lines, mustPlan(plan)), [
      "- [ ] A",
      "  - [ ] B",
      "    - [ ] C",
    ]);
  });

  it("does not affect a sibling list item or its children", () => {
    const lines = [
      "- [x] A",
      "  - [ ] A1",
      "- [ ] B",
      "  - [ ] B1",
    ];

    const plan = planCascade(lines, 0, { affectCustomCheckboxStates: false });

    assert.deepEqual(applyCascadePlan(lines, mustPlan(plan)), [
      "- [x] A",
      "  - [x] A1",
      "- [ ] B",
      "  - [ ] B1",
    ]);
  });

  it("leaves ordinary bullets unchanged", () => {
    const lines = [
      "- [x] A",
      "  - text",
      "  - [ ] A1 with [[Link]] #tag",
    ];

    const plan = planCascade(lines, 0, { affectCustomCheckboxStates: false });

    assert.deepEqual(applyCascadePlan(lines, mustPlan(plan)), [
      "- [x] A",
      "  - text",
      "  - [x] A1 with [[Link]] #tag",
    ]);
  });

  it("preserves custom checkbox states by default", () => {
    const lines = [
      "- [x] A",
      "  - [-] In progress",
      "  - [/] Partial",
      "  - [ ] Standard",
    ];

    const plan = planCascade(lines, 0, { affectCustomCheckboxStates: false });

    assert.deepEqual(applyCascadePlan(lines, mustPlan(plan)), [
      "- [x] A",
      "  - [-] In progress",
      "  - [/] Partial",
      "  - [x] Standard",
    ]);
  });

  it("can overwrite custom checkbox states when enabled", () => {
    const lines = [
      "- [ ] A",
      "  - [-] In progress",
      "  - [/] Partial",
      "  - [x] Standard",
    ];

    const plan = planCascade(lines, 0, { affectCustomCheckboxStates: true });

    assert.deepEqual(applyCascadePlan(lines, mustPlan(plan)), [
      "- [ ] A",
      "  - [ ] In progress",
      "  - [ ] Partial",
      "  - [ ] Standard",
    ]);
  });

  it("compares mixed tabs and spaces by actual indent length", () => {
    const lines = [
      "- [x] A",
      "\t- [ ] tab child",
      "  - [ ] space child",
    ];

    const plan = planCascade(lines, 0, { affectCustomCheckboxStates: false });

    assert.deepEqual(applyCascadePlan(lines, mustPlan(plan)), [
      "- [x] A",
      "\t- [x] tab child",
      "  - [x] space child",
    ]);
  });

  it("stops at a blank line", () => {
    const lines = [
      "- [x] A",
      "  - [ ] A1",
      "",
      "  - [ ] Not same block",
    ];

    const plan = planCascade(lines, 0, { affectCustomCheckboxStates: false });

    assert.deepEqual(applyCascadePlan(lines, mustPlan(plan)), [
      "- [x] A",
      "  - [x] A1",
      "",
      "  - [ ] Not same block",
    ]);
  });
});

function mustPlan<T>(value: T | null): T {
  if (value === null) {
    assert.fail("Expected cascade plan.");
  }
  return value;
}
