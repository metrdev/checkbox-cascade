import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { ROLLOVER_COMMAND_NAME } from "../src/commands";

describe("command metadata", () => {
  it("does not duplicate the plugin prefix added by Obsidian", () => {
    assert.equal(ROLLOVER_COMMAND_NAME, "Move open sibling tasks to next daily note");
  });
});
