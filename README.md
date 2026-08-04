# Checkbox Cascade

Checkbox Cascade is an Obsidian community plugin that automatically applies a parent Markdown task checkbox state to nested child task checkboxes in the same list.

It also provides a command for moving unfinished tasks from one daily note to the next.

The plugin works in normal Markdown notes and is compatible with desktop and mobile Obsidian.

## Example

Before clicking `Parent`:

```md
- [ ] Parent
  - [ ] Child 1
  - [x] Child 2
    - [ ] Child 2.1
```

After clicking `Parent` to checked:

```md
- [x] Parent
  - [x] Child 1
  - [x] Child 2
    - [x] Child 2.1
```

Clicking the parent back to unchecked changes nested standard child checkboxes back to `[ ]`.

## Move Tasks To The Next Daily Note

The plugin provides two commands:

- `Checkbox Cascade: Move open sibling tasks to next daily note` moves every unchecked `[ ]` sibling at the cursor's level.
- `Checkbox Cascade: Move current task to next daily note` moves only the unchecked `[ ]` task under the cursor.

Run either command while the cursor is on a task in a daily note.

The command:

- Selects tasks according to the command while leaving all non-selected siblings in place.
- Moves each matching task with its complete nested subtree. Completed and custom-state descendants move unchanged.
- Rejects a checked or custom-state root task for the current-task command.
- Uses the date of the active daily note and moves tasks to the next calendar day.
- Respects the Daily Notes folder, date format, and template. If the next note does not exist, the command creates it from the configured template.
- Inserts tasks under the same ancestor task chain in the target. Missing ancestors are created automatically, and ancestor checkbox states are ignored when matching.

The Daily Notes core plugin, or compatible daily configuration from Periodic Notes, must be enabled. The active file must be recognized as a daily note.

## Settings

- `Cascade parent to children`: enables or disables automatic cascade. Default: enabled.
- `Affect custom checkbox states`: when disabled, only `[ ]`, `[x]`, and `[X]` children are changed. Custom states such as `[-]`, `[/]`, `[?]`, `[!]`, and `[>]` are preserved. Default: disabled.
- `Show debug notices`: shows a small notice after a cascade operation. Default: disabled.

## File Changes And Safety

Checkbox Cascade automatically modifies the active Markdown note when you toggle a parent task checkbox. It only changes checkbox marker characters in nested child task lines and does not scan or rewrite the whole vault.

The daily rollover command is only run explicitly. It writes the target daily note before removing tasks from the active note. If removing source tasks fails, it attempts to restore the target note to its original content.

Make sure this automatic Markdown editing behavior matches your workflow before enabling the plugin in important notes.

## Privacy

The plugin does not use telemetry, external network requests, or remote services. Settings are stored locally in Obsidian plugin data. When the rollover command runs, it reads Daily Notes settings and local daily-note metadata to locate the next file.

## License

MIT
