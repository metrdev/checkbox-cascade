import { Notice, Plugin } from "obsidian";
import { EditorView, type ViewUpdate } from "@codemirror/view";
import { didStandardCheckboxStateChange, planCascade } from "./cascade";
import { CheckboxCascadeSettingTab } from "./settings-tab";
import { DEFAULT_SETTINGS, normalizeSettingsData, type CheckboxCascadeSettings } from "./settings";

export default class CheckboxCascadePlugin extends Plugin {
  settings: CheckboxCascadeSettings = DEFAULT_SETTINGS;
  private applyingCascade = false;

  async onload(): Promise<void> {
    await this.loadSettings();

    this.addSettingTab(new CheckboxCascadeSettingTab(this.app, this));
    this.registerEditorExtension(EditorView.updateListener.of((update) => this.handleEditorUpdate(update)));
  }

  async loadSettings(): Promise<void> {
    this.settings = normalizeSettingsData(await this.loadData());
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }

  private handleEditorUpdate(update: ViewUpdate): void {
    if (!this.settings.cascadeParentToChildren || this.applyingCascade || !update.docChanged) {
      return;
    }

    for (const lineIndex of changedLineIndexes(update)) {
      const beforeLine = lineText(update.startState.doc, lineIndex);
      const afterLine = lineText(update.state.doc, lineIndex);
      if (!didStandardCheckboxStateChange(beforeLine, afterLine)) {
        continue;
      }

      const plan = planCascade(update.state.doc.toString().split("\n"), lineIndex, {
        affectCustomCheckboxStates: this.settings.affectCustomCheckboxStates,
      });

      if (plan === null) {
        continue;
      }

      this.applyingCascade = true;
      try {
        update.view.dispatch({
          changes: plan.replacements.map((replacement) => {
            const line = update.state.doc.line(replacement.line + 1);
            return {
              from: line.from + replacement.fromCh,
              to: line.from + replacement.toCh,
              insert: replacement.text,
            };
          }),
        });
      } finally {
        this.applyingCascade = false;
      }

      if (this.settings.showDebugNotices) {
        new Notice(`Checkbox Cascade updated ${plan.replacements.length} child checkbox${plan.replacements.length === 1 ? "" : "es"}.`);
      }
      return;
    }
  }
}

function changedLineIndexes(update: ViewUpdate): number[] {
  const lineIndexes = new Set<number>();

  update.changes.iterChangedRanges((_fromA, _toA, fromB, toB) => {
    const startPosition = clampDocumentPosition(update, fromB);
    const endPosition = clampDocumentPosition(update, Math.max(fromB, toB - 1));
    const startLine = update.state.doc.lineAt(startPosition).number - 1;
    const endLine = update.state.doc.lineAt(endPosition).number - 1;

    for (let lineIndex = startLine; lineIndex <= endLine; lineIndex += 1) {
      lineIndexes.add(lineIndex);
    }
  });

  return Array.from(lineIndexes).sort((left, right) => left - right);
}

function clampDocumentPosition(update: ViewUpdate, position: number): number {
  return Math.max(0, Math.min(position, update.state.doc.length));
}

function lineText(doc: ViewUpdate["state"]["doc"], lineIndex: number): string | null {
  if (lineIndex < 0 || lineIndex >= doc.lines) {
    return null;
  }

  return doc.line(lineIndex + 1).text;
}
