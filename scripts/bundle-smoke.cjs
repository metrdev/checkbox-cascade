const assert = require("node:assert/strict");
const Module = require("node:module");
const path = require("node:path");

const bundlePath = path.resolve(process.argv[2] ?? path.join(__dirname, "..", "main.js"));
const commands = [];

class Plugin {
  constructor() {
    this.app = {};
  }

  async loadData() {
    return null;
  }

  addSettingTab() {}

  registerEditorExtension() {}

  addCommand(command) {
    commands.push(command);
    return command;
  }
}

class PluginSettingTab {
  constructor(app, plugin) {
    this.app = app;
    this.plugin = plugin;
    this.containerEl = { empty() {} };
  }
}

class Notice {}
class Setting {}
class TFile {}
class TFolder {}
class MarkdownView {}

const obsidianStub = {
  Notice,
  MarkdownView,
  Plugin,
  PluginSettingTab,
  Setting,
  TFile,
  TFolder,
  Vault: { recurseChildren() {} },
  moment: () => ({}),
  normalizePath: (value) => value,
};
const codeMirrorViewStub = {
  EditorView: {
    updateListener: {
      of: (listener) => ({ listener }),
    },
  },
};

const originalLoad = Module._load;
Module._load = function load(request, parent, isMain) {
  if (request === "obsidian") {
    return obsidianStub;
  }
  if (request === "@codemirror/view") {
    return codeMirrorViewStub;
  }
  return originalLoad.call(this, request, parent, isMain);
};

async function run() {
  try {
    const pluginModule = require(bundlePath);
    const PluginClass = pluginModule.default;
    const plugin = new PluginClass();
    await plugin.onload();

    const expectedCommandIds = [
      "rollover-open-tasks-to-next-daily-note",
      "rollover-current-task-to-next-daily-note",
    ];
    for (const commandId of expectedCommandIds) {
      const rollover = commands.find((command) => command.id === commandId);
      assert.ok(rollover, `${commandId} was not registered by plugin onload().`);
      assert.equal(
        typeof rollover.callback,
        "function",
        `${commandId} is hidden outside an active editor because it uses editorCallback.`,
      );
      process.stdout.write(`COMMAND ${rollover.name}\n`);
    }
    process.stdout.write(`PASS ${bundlePath}\n`);
  } finally {
    Module._load = originalLoad;
  }
}

run().catch((error) => {
  process.stderr.write(`${error.stack ?? error}\n`);
  process.exitCode = 1;
});
