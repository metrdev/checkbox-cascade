import { MarkdownView, moment, Notice, Plugin, type Editor, type TFile } from "obsidian";
import { EditorView, type ViewUpdate } from "@codemirror/view";
import {
  appHasDailyNotesPluginLoaded,
  createDailyNote,
  getAllDailyNotes,
  getDailyNote,
  getDateFromFile,
} from "obsidian-daily-notes-interface";
import { planCascade } from "./cascade";
import {
  CURRENT_TASK_ROLLOVER_COMMAND_ID,
  CURRENT_TASK_ROLLOVER_COMMAND_NAME,
  ROLLOVER_COMMAND_ID,
  ROLLOVER_COMMAND_NAME,
} from "./commands";
import { changedStandardCheckboxLineIndexes } from "./editor-change";
import {
  commitRollover,
  rolloverCurrentOpenTask,
  rolloverOpenSiblingTasks,
  type RolloverFailureReason,
  type RolloverResult,
} from "./rollover";
import { CheckboxCascadeSettingTab } from "./settings-tab";
import { DEFAULT_SETTINGS, normalizeSettingsData, type CheckboxCascadeSettings } from "./settings";

export default class CheckboxCascadePlugin extends Plugin {
  settings: CheckboxCascadeSettings = DEFAULT_SETTINGS;
  private applyingCascade = false;

  async onload(): Promise<void> {
    await this.loadSettings();

    this.addSettingTab(new CheckboxCascadeSettingTab(this.app, this));
    this.registerEditorExtension(EditorView.updateListener.of((update) => this.handleEditorUpdate(update)));
    this.registerRolloverCommand(
      ROLLOVER_COMMAND_ID,
      ROLLOVER_COMMAND_NAME,
      rolloverOpenSiblingTasks,
    );
    this.registerRolloverCommand(
      CURRENT_TASK_ROLLOVER_COMMAND_ID,
      CURRENT_TASK_ROLLOVER_COMMAND_NAME,
      rolloverCurrentOpenTask,
    );
  }

  private registerRolloverCommand(
    id: string,
    name: string,
    planRollover: RolloverPlanner,
  ): void {
    this.addCommand({
      id,
      name,
      callback: async () => {
        const view = this.app.workspace.getActiveViewOfType(MarkdownView);
        if (view === null || view.file === null) {
          new Notice("Checkbox cascade: open a daily note first.");
          return;
        }
        if (view.getMode() !== "source") {
          new Notice("Checkbox cascade: switch the daily note to editing view first.");
          return;
        }
        await this.rolloverToNextDailyNote(view.editor, view.file, planRollover);
      },
    });
  }

  async loadSettings(): Promise<void> {
    this.settings = normalizeSettingsData(await this.loadData());
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }

  private async rolloverToNextDailyNote(
    editor: Editor,
    sourceFile: TFile,
    planRollover: RolloverPlanner,
  ): Promise<void> {
    try {
      if (!appHasDailyNotesPluginLoaded()) {
        new Notice("Checkbox cascade: enable daily notes first.");
        return;
      }

      const sourceDate = getDateFromFile(sourceFile, "day") as DailyNoteMoment | null;
      const dailyNotes = getAllDailyNotes();
      const registeredSource = sourceDate === null
        ? null
        : getDailyNote(sourceDate, dailyNotes) as TFile | null;
      if (sourceDate === null || registeredSource?.path !== sourceFile.path) {
        new Notice("Checkbox cascade: the active file is not a daily note.");
        return;
      }

      const preflight = planRollover(
        editor.getValue(),
        "",
        editor.getCursor().line,
      );
      if (!preflight.ok) {
        showRolloverFailure(preflight.reason);
        return;
      }

      const targetDate: DailyNoteMoment = sourceDate.clone().add(1, "day");
      const existingTarget = getDailyNote(targetDate, dailyNotes) as TFile | null;
      const targetFile = existingTarget ?? await createDailyNote(targetDate);
      if (targetFile === undefined) {
        new Notice("Checkbox cascade: could not create the next daily note.");
        return;
      }
      if (targetFile.path === sourceFile.path) {
        new Notice("Checkbox cascade: Daily notes format resolves both dates to the same file.");
        return;
      }

      const sourceText = editor.getValue();
      const targetText = await this.app.vault.read(targetFile);
      const result = planRollover(
        sourceText,
        targetText,
        editor.getCursor().line,
      );
      if (!result.ok) {
        showRolloverFailure(result.reason);
        return;
      }

      let targetWriteApplied = false;
      await commitRollover(result, targetText, {
        writeTarget: async (text) => {
          const expectedText = targetWriteApplied ? result.targetText : targetText;
          await this.app.vault.process(targetFile, (currentText) => {
            if (currentText !== expectedText) {
              throw new Error("Target daily note changed during task rollover.");
            }
            return text;
          });
          targetWriteApplied = !targetWriteApplied;
        },
        writeSource: async (text) => {
          if (editor.getValue() !== sourceText) {
            throw new Error("Source daily note changed during task rollover.");
          }
          return replaceEditorDocument(editor, text);
        },
      });
      new Notice(
        `Checkbox Cascade moved ${result.movedTaskCount} task${result.movedTaskCount === 1 ? "" : "s"} to ${targetFile.basename}.`,
      );
    } catch (error) {
      console.error("Checkbox Cascade failed to move tasks to the next daily note.", error);
      new Notice("Checkbox cascade: task rollover failed; no source tasks were intentionally removed.");
    }
  }

  private handleEditorUpdate(update: ViewUpdate): void {
    if (!this.settings.cascadeParentToChildren || this.applyingCascade || !update.docChanged) {
      return;
    }

    for (const lineIndex of changedStandardCheckboxLineIndexes(
      update.startState.doc,
      update.state.doc,
      update.changes,
    )) {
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

type DailyNoteMoment = ReturnType<typeof moment>;
type RolloverPlanner = (
  sourceText: string,
  targetText: string,
  cursorLine: number,
) => RolloverResult;

function showRolloverFailure(reason: RolloverFailureReason): void {
  if (reason === "cursor-not-task") {
    new Notice("Select a task before running this command.");
  } else if (reason === "current-task-not-open") {
    new Notice("Checkbox cascade: the current task is not open.");
  } else {
    new Notice("Checkbox cascade: no open sibling tasks found at this level.");
  }
}

function replaceEditorDocument(editor: Editor, text: string): Promise<void> {
  const lastLine = editor.lastLine();
  editor.replaceRange(
    text,
    { line: 0, ch: 0 },
    { line: lastLine, ch: editor.getLine(lastLine).length },
  );
  return Promise.resolve();
}
