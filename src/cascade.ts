export interface CascadeOptions {
  affectCustomCheckboxStates: boolean;
}

export interface TaskLine {
  indent: string;
  state: string;
  markerFromCh: number;
  markerToCh: number;
  isStandardState: boolean;
}

export interface TextReplacement {
  line: number;
  fromCh: number;
  toCh: number;
  text: string;
}

export interface CascadePlan {
  parentLine: number;
  targetState: " " | "x";
  replacements: TextReplacement[];
}

const taskLinePattern = /^(\s*)[-*+]\s+\[([^\]])\](?=\s|$)/;
const listItemPattern = /^(\s*)[-*+]\s+/;

export function parseTaskLine(line: string): TaskLine | null {
  const match = taskLinePattern.exec(line);
  if (!match) {
    return null;
  }

  const state = match[2];
  const markerFromCh = match[0].lastIndexOf("[") + 1;
  return {
    indent: match[1],
    state,
    markerFromCh,
    markerToCh: markerFromCh + state.length,
    isStandardState: isStandardCheckboxState(state),
  };
}

export function didStandardCheckboxStateChange(beforeLine: string | null, afterLine: string | null): boolean {
  if (beforeLine === null || afterLine === null) {
    return false;
  }

  const before = parseTaskLine(beforeLine);
  const after = parseTaskLine(afterLine);
  return before !== null
    && after !== null
    && before.isStandardState
    && after.isStandardState
    && sameTaskExceptCheckboxState(beforeLine, before, afterLine, after)
    && normalizeStandardState(before.state) !== normalizeStandardState(after.state);
}

export function planCascade(lines: string[], parentLine: number, options: CascadeOptions): CascadePlan | null {
  const parent = parseTaskLine(lines[parentLine] ?? "");
  if (parent === null || !parent.isStandardState) {
    return null;
  }

  const targetState = normalizeStandardState(parent.state);
  const replacements: TextReplacement[] = [];

  for (let lineIndex = parentLine + 1; lineIndex < lines.length; lineIndex += 1) {
    const line = lines[lineIndex];
    if (line.trim().length === 0) {
      break;
    }

    const listItem = parseListItem(line);
    if (listItem !== null && listItem.indent.length <= parent.indent.length) {
      break;
    }

    if (listItem === null && leadingWhitespace(line).length <= parent.indent.length) {
      break;
    }

    const task = parseTaskLine(line);
    if (task === null || task.indent.length <= parent.indent.length) {
      continue;
    }

    if (!options.affectCustomCheckboxStates && !task.isStandardState) {
      continue;
    }

    if (task.state !== targetState) {
      replacements.push({
        line: lineIndex,
        fromCh: task.markerFromCh,
        toCh: task.markerToCh,
        text: targetState,
      });
    }
  }

  return replacements.length > 0
    ? { parentLine, targetState, replacements }
    : null;
}

export function applyCascadePlan(lines: string[], plan: CascadePlan): string[] {
  const result = [...lines];
  for (const replacement of plan.replacements) {
    const line = result[replacement.line];
    result[replacement.line] = `${line.slice(0, replacement.fromCh)}${replacement.text}${line.slice(replacement.toCh)}`;
  }
  return result;
}

function parseListItem(line: string): { indent: string } | null {
  const match = listItemPattern.exec(line);
  return match ? { indent: match[1] } : null;
}

function leadingWhitespace(line: string): string {
  const match = /^(\s*)/.exec(line);
  return match ? match[1] : "";
}

function isStandardCheckboxState(state: string): boolean {
  return state === " " || state === "x" || state === "X";
}

function normalizeStandardState(state: string): " " | "x" {
  return state === " " ? " " : "x";
}

function sameTaskExceptCheckboxState(
  beforeLine: string,
  before: TaskLine,
  afterLine: string,
  after: TaskLine,
): boolean {
  return `${beforeLine.slice(0, before.markerFromCh)}${beforeLine.slice(before.markerToCh)}`
    === `${afterLine.slice(0, after.markerFromCh)}${afterLine.slice(after.markerToCh)}`;
}
