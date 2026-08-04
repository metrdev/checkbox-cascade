export type RolloverFailureReason =
  | "cursor-not-task"
  | "current-task-not-open"
  | "no-open-tasks";

export type RolloverResult =
  | {
    ok: true;
    sourceText: string;
    targetText: string;
    movedTaskCount: number;
  }
  | {
    ok: false;
    reason: RolloverFailureReason;
  };

export interface RolloverWriters {
  writeSource(text: string): Promise<void>;
  writeTarget(text: string): Promise<void>;
}

export function rolloverOpenSiblingTasks(
  sourceText: string,
  targetText: string,
  cursorLine: number,
): RolloverResult {
  const sourceLines = sourceText.split("\n");
  const cursorTask = parseListItem(sourceLines[cursorLine] ?? "");
  if (cursorTask === null || cursorTask.state === null) {
    return { ok: false, reason: "cursor-not-task" };
  }

  const ancestors = findAncestors(sourceLines, cursorLine, cursorTask.indentWidth);
  const parentLine = ancestors.at(-1);
  const scope = parentLine === undefined
    ? findRootListBlock(sourceLines, cursorLine)
    : {
      from: parentLine + 1,
      to: findSubtreeEnd(
        sourceLines,
        parentLine,
        sourceLines.length,
        mustListItem(sourceLines[parentLine]).indentWidth,
      ),
    };

  const blocks: LineRange[] = [];
  for (let lineIndex = scope.from; lineIndex < scope.to; lineIndex += 1) {
    const item = parseListItem(sourceLines[lineIndex]);
    if (item?.indentWidth !== cursorTask.indentWidth || item.state !== " ") {
      continue;
    }

    const to = findSubtreeEnd(
      sourceLines,
      lineIndex,
      scope.to,
      cursorTask.indentWidth,
    );
    blocks.push({ from: lineIndex, to });
    lineIndex = to - 1;
  }

  if (blocks.length === 0) {
    return { ok: false, reason: "no-open-tasks" };
  }

  return buildRolloverResult(
    sourceLines,
    targetText,
    ancestors,
    blocks,
  );
}

export function rolloverCurrentOpenTask(
  sourceText: string,
  targetText: string,
  cursorLine: number,
): RolloverResult {
  const sourceLines = sourceText.split("\n");
  const cursorTask = parseListItem(sourceLines[cursorLine] ?? "");
  if (cursorTask === null || cursorTask.state === null) {
    return { ok: false, reason: "cursor-not-task" };
  }
  if (cursorTask.state !== " ") {
    return { ok: false, reason: "current-task-not-open" };
  }

  const ancestors = findAncestors(sourceLines, cursorLine, cursorTask.indentWidth);
  const block = {
    from: cursorLine,
    to: findSubtreeEnd(
      sourceLines,
      cursorLine,
      sourceLines.length,
      cursorTask.indentWidth,
    ),
  };

  return buildRolloverResult(sourceLines, targetText, ancestors, [block]);
}

export async function commitRollover(
  result: Extract<RolloverResult, { ok: true }>,
  originalTargetText: string,
  writers: RolloverWriters,
): Promise<void> {
  await writers.writeTarget(result.targetText);
  try {
    await writers.writeSource(result.sourceText);
  } catch (sourceError) {
    try {
      await writers.writeTarget(originalTargetText);
    } catch (rollbackError) {
      throw new AggregateError(
        [sourceError, rollbackError],
        "Source update and target rollback both failed.",
      );
    }
    throw sourceError;
  }
}

interface ParsedListItem {
  indent: string;
  indentWidth: number;
  signature: string;
  state: string | null;
}

interface LineRange {
  from: number;
  to: number;
}

function buildRolloverResult(
  sourceLines: string[],
  targetText: string,
  ancestors: number[],
  blocks: LineRange[],
): Extract<RolloverResult, { ok: true }> {
  const movedBlocks = blocks.map((block) => sourceLines.slice(block.from, block.to));
  const sourceResult = sourceLines.filter((_line, lineIndex) => (
    !blocks.some((block) => lineIndex >= block.from && lineIndex < block.to)
  ));

  return {
    ok: true,
    sourceText: sourceResult.join("\n"),
    targetText: insertIntoTarget(targetText, sourceLines, ancestors, movedBlocks),
    movedTaskCount: blocks.length,
  };
}

const listItemPattern = /^(\s*)[-*+]\s+(?:\[([^\]])\](?:\s+|$))?(.*)$/;

function parseListItem(line: string): ParsedListItem | null {
  const match = listItemPattern.exec(line);
  if (match === null) {
    return null;
  }

  const state = match[2] ?? null;
  return {
    indent: match[1],
    indentWidth: indentationWidth(match[1]),
    signature: state === null
      ? `item:${match[3].trimEnd()}`
      : `task:${match[3].trimEnd()}`,
    state,
  };
}

function indentationWidth(indent: string): number {
  let width = 0;
  for (const character of indent) {
    width = character === "\t" ? width + (4 - (width % 4)) : width + 1;
  }
  return width;
}

function findAncestors(lines: string[], lineIndex: number, indentWidth: number): number[] {
  const ancestors: number[] = [];
  let currentIndent = indentWidth;

  for (let index = lineIndex - 1; index >= 0; index -= 1) {
    if (lines[index].trim().length === 0) {
      continue;
    }

    const item = parseListItem(lines[index]);
    if (item !== null && item.indentWidth < currentIndent) {
      ancestors.unshift(index);
      currentIndent = item.indentWidth;
    } else if (item === null && indentationWidth(leadingWhitespace(lines[index])) < currentIndent) {
      break;
    }
  }

  return ancestors;
}

function findRootListBlock(lines: string[], cursorLine: number): LineRange {
  let from = cursorLine;
  let to = cursorLine + 1;

  while (from > 0 && belongsToListBlock(lines[from - 1])) {
    from -= 1;
  }
  while (to < lines.length && belongsToListBlock(lines[to])) {
    to += 1;
  }

  return { from, to };
}

function belongsToListBlock(line: string): boolean {
  return line.trim().length > 0 && (parseListItem(line) !== null || leadingWhitespace(line).length > 0);
}

function findSubtreeEnd(
  lines: string[],
  startLine: number,
  limit: number,
  indentWidth: number,
): number {
  for (let index = startLine + 1; index < limit; index += 1) {
    const line = lines[index];
    if (line.trim().length === 0) {
      const nextContentLine = findNextContentLine(lines, index + 1, limit);
      if (nextContentLine === limit) {
        return index;
      }

      const nextItem = parseListItem(lines[nextContentLine]);
      const nextIndent = nextItem?.indentWidth
        ?? indentationWidth(leadingWhitespace(lines[nextContentLine]));
      if (nextIndent <= indentWidth) {
        return index;
      }
      continue;
    }

    const item = parseListItem(line);
    if (item !== null && item.indentWidth <= indentWidth) {
      return index;
    }
    if (item === null && indentationWidth(leadingWhitespace(line)) <= indentWidth) {
      return index;
    }
  }

  return limit;
}

function insertIntoTarget(
  targetText: string,
  sourceLines: string[],
  ancestorLines: number[],
  movedBlocks: string[][],
): string {
  if (ancestorLines.length === 0) {
    return appendSection(targetText, movedBlocks.flat());
  }

  const ancestorItems = ancestorLines.map((line) => mustListItem(sourceLines[line]));
  const targetLines = targetText.split("\n");
  const targetParentLine = findMatchingParent(targetLines, ancestorItems.map((item) => item.signature));

  if (targetParentLine === null) {
    return appendSection(
      targetText,
      [
        ...ancestorLines.map((line) => sourceLines[line]),
        ...movedBlocks.flat(),
      ],
    );
  }

  const sourceParent = ancestorItems.at(-1)!;
  const targetParent = mustListItem(targetLines[targetParentLine]);
  const rebasedBlocks = movedBlocks.map((block) => rebaseIndentation(
    block,
    sourceParent.indent,
    targetParent.indent,
  ));
  const insertionLine = findSubtreeEnd(
    targetLines,
    targetParentLine,
    targetLines.length,
    targetParent.indentWidth,
  );
  targetLines.splice(insertionLine, 0, ...rebasedBlocks.flat());
  return targetLines.join("\n");
}

function findMatchingParent(lines: string[], signatures: string[]): number | null {
  const stack: Array<{ indentWidth: number; signature: string }> = [];

  for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
    const line = lines[lineIndex];
    if (line.trim().length === 0) {
      continue;
    }

    const item = parseListItem(line);
    if (item === null) {
      if (leadingWhitespace(line).length === 0) {
        stack.length = 0;
      }
      continue;
    }

    while (stack.length > 0 && stack.at(-1)!.indentWidth >= item.indentWidth) {
      stack.pop();
    }

    const path = [...stack.map((entry) => entry.signature), item.signature];
    if (sameStrings(path, signatures)) {
      return lineIndex;
    }

    stack.push({ indentWidth: item.indentWidth, signature: item.signature });
  }

  return null;
}

function rebaseIndentation(lines: string[], sourceIndent: string, targetIndent: string): string[] {
  if (sourceIndent === targetIndent) {
    return lines;
  }

  return lines.map((line) => line.startsWith(sourceIndent)
    ? `${targetIndent}${line.slice(sourceIndent.length)}`
    : line);
}

function appendSection(targetText: string, lines: string[]): string {
  const content = lines.join("\n");
  if (targetText.length === 0) {
    return content;
  }

  const hadTrailingNewline = targetText.endsWith("\n");
  const separator = targetText.endsWith("\n\n") ? "" : hadTrailingNewline ? "\n" : "\n\n";
  return `${targetText}${separator}${content}${hadTrailingNewline ? "\n" : ""}`;
}

function sameStrings(left: string[], right: string[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

function leadingWhitespace(line: string): string {
  return /^(\s*)/.exec(line)?.[1] ?? "";
}

function findNextContentLine(lines: string[], from: number, limit: number): number {
  let lineIndex = from;
  while (lineIndex < limit && lines[lineIndex].trim().length === 0) {
    lineIndex += 1;
  }
  return lineIndex;
}

function mustListItem(line: string): ParsedListItem {
  const item = parseListItem(line);
  if (item === null) {
    throw new Error("Expected a list item.");
  }
  return item;
}
