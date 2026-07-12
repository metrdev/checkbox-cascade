# Checkbox Cascade

Checkbox Cascade is an Obsidian community plugin that automatically applies a parent Markdown task checkbox state to nested child task checkboxes in the same list.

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

## Settings

- `Cascade parent to children`: enables or disables automatic cascade. Default: enabled.
- `Affect custom checkbox states`: when disabled, only `[ ]`, `[x]`, and `[X]` children are changed. Custom states such as `[-]`, `[/]`, `[?]`, `[!]`, and `[>]` are preserved. Default: disabled.
- `Show debug notices`: shows a small notice after a cascade operation. Default: disabled.

## File Changes And Safety

Checkbox Cascade automatically modifies the active Markdown note when you toggle a parent task checkbox. It only changes checkbox marker characters in nested child task lines and does not scan or rewrite the whole vault.

Make sure this automatic Markdown editing behavior matches your workflow before enabling the plugin in important notes.

## Privacy

The plugin does not use telemetry, external network requests, or remote services. Settings are stored locally in Obsidian plugin data.

## License

MIT
