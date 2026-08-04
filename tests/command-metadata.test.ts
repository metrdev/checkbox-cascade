import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import {
  CURRENT_TASK_ROLLOVER_COMMAND_ID,
  CURRENT_TASK_ROLLOVER_COMMAND_NAME,
  ROLLOVER_COMMAND_NAME,
} from "../src/commands";

describe("command metadata", () => {
  it("does not duplicate the plugin prefix added by Obsidian", () => {
    assert.equal(ROLLOVER_COMMAND_NAME, "Move open sibling tasks to next daily note");
    assert.equal(CURRENT_TASK_ROLLOVER_COMMAND_NAME, "Move current task to next daily note");
  });

  it("gives the current-task command a stable unique id", () => {
    assert.equal(CURRENT_TASK_ROLLOVER_COMMAND_ID, "rollover-current-task-to-next-daily-note");
  });
});
