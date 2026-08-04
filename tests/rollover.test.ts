import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import {
  commitRollover,
  rolloverCurrentOpenTask,
  rolloverOpenSiblingTasks,
} from "../src/rollover";

describe("daily task rollover", () => {
  it("moves every open sibling with its complete subtree", () => {
    const source = [
      "- [ ] Tasks for the day #work",
      "  - [x] Completed task",
      "    - [x] Completed child",
      "  - [ ] Open A",
      "    - [x] Completed child that must move",
      "    - [ ] Open child that must move",
      "  - [ ] Open B",
      "  - [x] Completed sibling that stays",
    ].join("\n");
    const target = [
      "- [ ] Tasks for the day #work",
      "  - [ ] Existing tomorrow task",
    ].join("\n");

    const result = rolloverOpenSiblingTasks(source, target, 3);

    assert.deepEqual(result, {
      ok: true,
      sourceText: [
        "- [ ] Tasks for the day #work",
        "  - [x] Completed task",
        "    - [x] Completed child",
        "  - [x] Completed sibling that stays",
      ].join("\n"),
      targetText: [
        "- [ ] Tasks for the day #work",
        "  - [ ] Existing tomorrow task",
        "  - [ ] Open A",
        "    - [x] Completed child that must move",
        "    - [ ] Open child that must move",
        "  - [ ] Open B",
      ].join("\n"),
      movedTaskCount: 2,
    });
  });

  it("uses the cursor level even when the cursor task is completed", () => {
    const source = [
      "- [ ] Parent",
      "  - [x] Cursor is here",
      "  - [ ] Move me",
    ].join("\n");

    const result = rolloverOpenSiblingTasks(source, "- [ ] Parent", 1);

    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.sourceText, "- [ ] Parent\n  - [x] Cursor is here");
      assert.equal(result.targetText, "- [ ] Parent\n  - [ ] Move me");
    }
  });

  it("does not move tasks from another parent or list block", () => {
    const source = [
      "- [ ] Parent A",
      "  - [ ] Move A",
      "- [ ] Parent B",
      "  - [ ] Keep B",
      "",
      "## Other section",
      "",
      "  - [ ] Keep separate block",
    ].join("\n");

    const result = rolloverOpenSiblingTasks(source, "- [ ] Parent A", 1);

    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.sourceText, [
        "- [ ] Parent A",
        "- [ ] Parent B",
        "  - [ ] Keep B",
        "",
        "## Other section",
        "",
        "  - [ ] Keep separate block",
      ].join("\n"));
      assert.equal(result.targetText, "- [ ] Parent A\n  - [ ] Move A");
    }
  });

  it("creates a missing ancestor chain in the target", () => {
    const source = [
      "- [ ] Work",
      "  - [ ] Project",
      "    - [ ] Move me",
      "      - [x] Completed child",
    ].join("\n");

    const result = rolloverOpenSiblingTasks(source, "# Tomorrow\n", 2);

    assert.deepEqual(result, {
      ok: true,
      sourceText: "- [ ] Work\n  - [ ] Project",
      targetText: [
        "# Tomorrow",
        "",
        "- [ ] Work",
        "  - [ ] Project",
        "    - [ ] Move me",
        "      - [x] Completed child",
        "",
      ].join("\n"),
      movedTaskCount: 1,
    });
  });

  it("matches ancestor tasks regardless of their checkbox state", () => {
    const source = "- [ ] Parent\n  - [ ] Move me";
    const target = "- [x] Parent\n  - [ ] Existing";

    const result = rolloverOpenSiblingTasks(source, target, 1);

    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.targetText, "- [x] Parent\n  - [ ] Existing\n  - [ ] Move me");
    }
  });

  it("moves custom and completed descendants but not custom-state siblings", () => {
    const source = [
      "- [ ] Parent",
      "  - [-] In progress sibling stays",
      "  - [ ] Open sibling moves",
      "    - [-] In progress child moves",
      "    - [x] Completed child moves",
    ].join("\n");

    const result = rolloverOpenSiblingTasks(source, "- [ ] Parent", 2);

    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.sourceText, "- [ ] Parent\n  - [-] In progress sibling stays");
      assert.equal(result.targetText, [
        "- [ ] Parent",
        "  - [ ] Open sibling moves",
        "    - [-] In progress child moves",
        "    - [x] Completed child moves",
      ].join("\n"));
    }
  });

  it("keeps a loose-list blank line and following nested tasks in the moved subtree", () => {
    const source = [
      "- [ ] Parent",
      "  - [ ] Move me",
      "    - [x] First child",
      "",
      "    - [ ] Child after a blank line",
      "  - [x] Completed sibling stays",
    ].join("\n");

    const result = rolloverOpenSiblingTasks(source, "- [ ] Parent", 1);

    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.sourceText, "- [ ] Parent\n  - [x] Completed sibling stays");
      assert.equal(result.targetText, [
        "- [ ] Parent",
        "  - [ ] Move me",
        "    - [x] First child",
        "",
        "    - [ ] Child after a blank line",
      ].join("\n"));
    }
  });

  it("returns a reason when the cursor is not on a task or nothing can move", () => {
    assert.deepEqual(
      rolloverOpenSiblingTasks("# Heading\nText", "", 1),
      { ok: false, reason: "cursor-not-task" },
    );
    assert.deepEqual(
      rolloverOpenSiblingTasks("- [ ] Parent\n  - [x] Done", "", 1),
      { ok: false, reason: "no-open-tasks" },
    );
  });

  it("writes the target before removing source tasks", async () => {
    const calls: string[] = [];
    const result = rolloverOpenSiblingTasks(
      "- [ ] Parent\n  - [ ] Move",
      "- [ ] Parent",
      1,
    );
    assert.equal(result.ok, true);
    if (!result.ok) {
      return;
    }

    await commitRollover(result, "- [ ] Parent", {
      writeTarget: async () => { calls.push("target"); },
      writeSource: async () => { calls.push("source"); },
    });

    assert.deepEqual(calls, ["target", "source"]);
  });

  it("restores the target when removing source tasks fails", async () => {
    const targetWrites: string[] = [];
    const result = rolloverOpenSiblingTasks(
      "- [ ] Parent\n  - [ ] Move",
      "- [ ] Parent",
      1,
    );
    assert.equal(result.ok, true);
    if (!result.ok) {
      return;
    }

    await assert.rejects(commitRollover(result, "- [ ] Parent", {
      writeTarget: async (text) => { targetWrites.push(text); },
      writeSource: async () => { throw new Error("source failed"); },
    }), /source failed/);

    assert.deepEqual(targetWrites, [result.targetText, "- [ ] Parent"]);
  });
});

describe("current task rollover", () => {
  it("moves only the open task under the cursor with its complete subtree", () => {
    const source = [
      "- [ ] Parent",
      "  - [ ] Keep before",
      "  - [ ] Move current",
      "    - [x] Completed child",
      "    - [-] Custom-state child",
      "    - ordinary child item",
      "  - [ ] Keep after",
    ].join("\n");
    const target = "- [ ] Parent\n  - [ ] Existing";

    const result = rolloverCurrentOpenTask(source, target, 2);

    assert.deepEqual(result, {
      ok: true,
      sourceText: [
        "- [ ] Parent",
        "  - [ ] Keep before",
        "  - [ ] Keep after",
      ].join("\n"),
      targetText: [
        "- [ ] Parent",
        "  - [ ] Existing",
        "  - [ ] Move current",
        "    - [x] Completed child",
        "    - [-] Custom-state child",
        "    - ordinary child item",
      ].join("\n"),
      movedTaskCount: 1,
    });
  });

  it("creates the missing ancestor chain for a nested current task", () => {
    const source = [
      "- [ ] Work",
      "  - [x] Completed project parent",
      "    - [ ] Move current",
    ].join("\n");

    const result = rolloverCurrentOpenTask(source, "# Tomorrow", 2);

    assert.deepEqual(result, {
      ok: true,
      sourceText: "- [ ] Work\n  - [x] Completed project parent",
      targetText: [
        "# Tomorrow",
        "",
        "- [ ] Work",
        "  - [x] Completed project parent",
        "    - [ ] Move current",
      ].join("\n"),
      movedTaskCount: 1,
    });
  });

  it("moves a root task to the end of the target note", () => {
    const source = "- [ ] Move root\n  - [x] Child\n- [ ] Keep root";

    const result = rolloverCurrentOpenTask(source, "# Tomorrow", 0);

    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.sourceText, "- [ ] Keep root");
      assert.equal(result.targetText, "# Tomorrow\n\n- [ ] Move root\n  - [x] Child");
    }
  });

  it("rejects completed and custom-state current tasks", () => {
    assert.deepEqual(
      rolloverCurrentOpenTask("- [x] Completed", "", 0),
      { ok: false, reason: "current-task-not-open" },
    );
    assert.deepEqual(
      rolloverCurrentOpenTask("- [-] In progress", "", 0),
      { ok: false, reason: "current-task-not-open" },
    );
  });

  it("rejects a cursor line that is not a task", () => {
    assert.deepEqual(
      rolloverCurrentOpenTask("- ordinary item", "", 0),
      { ok: false, reason: "cursor-not-task" },
    );
  });

  it("preserves loose-list blank lines inside the current task subtree", () => {
    const source = [
      "- [ ] Parent",
      "  - [ ] Move current",
      "    - [x] First child",
      "",
      "    - [ ] Child after blank",
      "  - [ ] Keep sibling",
    ].join("\n");

    const result = rolloverCurrentOpenTask(source, "- [ ] Parent", 1);

    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.sourceText, "- [ ] Parent\n  - [ ] Keep sibling");
      assert.equal(result.targetText, [
        "- [ ] Parent",
        "  - [ ] Move current",
        "    - [x] First child",
        "",
        "    - [ ] Child after blank",
      ].join("\n"));
    }
  });
});
