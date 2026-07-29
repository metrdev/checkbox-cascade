import type { ChangeSet, Text } from "@codemirror/state";
import { didStandardCheckboxStateChange, parseTaskLine } from "./cascade";

export function changedStandardCheckboxLineIndexes(
  beforeDoc: Text,
  afterDoc: Text,
  changes: ChangeSet,
): number[] {
  const lineIndexes = new Set<number>();

  changes.iterChangedRanges((fromA, toA, fromB, toB) => {
    if (toA - fromA !== 1 || toB - fromB !== 1) {
      return;
    }

    const beforeLine = beforeDoc.lineAt(fromA);
    const afterLine = afterDoc.lineAt(fromB);
    const beforeTask = parseTaskLine(beforeLine.text);
    const afterTask = parseTaskLine(afterLine.text);

    if (
      beforeTask === null
      || afterTask === null
      || fromA !== beforeLine.from + beforeTask.markerFromCh
      || toA !== beforeLine.from + beforeTask.markerToCh
      || fromB !== afterLine.from + afterTask.markerFromCh
      || toB !== afterLine.from + afterTask.markerToCh
      || !didStandardCheckboxStateChange(beforeLine.text, afterLine.text)
    ) {
      return;
    }

    lineIndexes.add(afterLine.number - 1);
  });

  return Array.from(lineIndexes).sort((left, right) => left - right);
}
