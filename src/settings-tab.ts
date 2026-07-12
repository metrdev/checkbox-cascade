import { App, PluginSettingTab, Setting } from "obsidian";
import type CheckboxCascadePlugin from "./main";

export class CheckboxCascadeSettingTab extends PluginSettingTab {
  constructor(app: App, private readonly plugin: CheckboxCascadePlugin) {
    super(app, plugin);
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    new Setting(containerEl)
      .setName("Behavior")
      .setHeading();

    new Setting(containerEl)
      .setName("Cascade parent to children")
      .setDesc("When enabled, toggling a parent task checkbox updates nested child task checkboxes in the same list.")
      .addToggle((toggle) => {
        toggle
          .setValue(this.plugin.settings.cascadeParentToChildren)
          .onChange(async (value) => {
            this.plugin.settings.cascadeParentToChildren = value;
            await this.plugin.saveSettings();
          });
      });

    new Setting(containerEl)
      .setName("Affect custom checkbox states")
      .setDesc("When disabled, custom states like [-], [/], [?], [!], and [>] are preserved.")
      .addToggle((toggle) => {
        toggle
          .setValue(this.plugin.settings.affectCustomCheckboxStates)
          .onChange(async (value) => {
            this.plugin.settings.affectCustomCheckboxStates = value;
            await this.plugin.saveSettings();
          });
      });

    new Setting(containerEl)
      .setName("Show debug notices")
      .setDesc("Show a notice after checkbox cascade changes child task checkboxes.")
      .addToggle((toggle) => {
        toggle
          .setValue(this.plugin.settings.showDebugNotices)
          .onChange(async (value) => {
            this.plugin.settings.showDebugNotices = value;
            await this.plugin.saveSettings();
          });
      });
  }
}
