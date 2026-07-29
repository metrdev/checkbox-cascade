import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { ChangeSet, Text } from "@codemirror/state";
import { changedStandardCheckboxLineIndexes } from "../src/editor-change";

describe("editor checkbox change detection", () => {
  it("detects a direct checkbox marker toggle", () => {
    const before = text("- [ ] Parent\n  - [ ] Child");
    const changes = ChangeSet.of({ from: 3, to: 4, insert: "x" }, before.length);
    const after = changes.apply(before);

    assert.deepEqual(changedStandardCheckboxLineIndexes(before, after, changes), [0]);
  });

  it("ignores moving a checked child above its unchecked parent", () => {
    const before = text("- [ ] Parent\n  - [x] Completed child\n  - [x] Other child");
    const afterText = "  - [x] Completed child\n- [ ] Parent\n  - [x] Other child";
    const changes = ChangeSet.of(
      { from: 0, to: before.length, insert: afterText },
      before.length,
    );
    const after = changes.apply(before);

    assert.deepEqual(changedStandardCheckboxLineIndexes(before, after, changes), []);
  });

  it("ignores moving, indenting, and outdenting task lines", () => {
    const cases = [
      ["- [x] Done\n- [ ] Open", "- [ ] Open\n- [x] Done"],
      ["- [ ] Parent\n- [x] Task", "- [ ] Parent\n  - [x] Task"],
      ["- [ ] Parent\n  - [x] Task", "- [ ] Parent\n- [x] Task"],
      ["- [x] Same\n- [ ] Same\n  - [x] Child", "- [ ] Same\n  - [x] Child\n- [x] Same"],
    ] as const;

    for (const [beforeText, afterText] of cases) {
      const before = text(beforeText);
      const changes = ChangeSet.of(
        { from: 0, to: before.length, insert: afterText },
        before.length,
      );
      const after = changes.apply(before);

      assert.deepEqual(changedStandardCheckboxLineIndexes(before, after, changes), []);
    }
  });
});

function text(value: string): Text {
  return Text.of(value.split("\n"));
}
