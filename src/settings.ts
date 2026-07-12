export interface CheckboxCascadeSettings {
  cascadeParentToChildren: boolean;
  affectCustomCheckboxStates: boolean;
  showDebugNotices: boolean;
}

export const DEFAULT_SETTINGS: CheckboxCascadeSettings = {
  cascadeParentToChildren: true,
  affectCustomCheckboxStates: false,
  showDebugNotices: false,
};

export function normalizeSettingsData(loaded: unknown): CheckboxCascadeSettings {
  const raw = isRecord(loaded) ? loaded : {};

  return {
    cascadeParentToChildren: typeof raw.cascadeParentToChildren === "boolean"
      ? raw.cascadeParentToChildren
      : DEFAULT_SETTINGS.cascadeParentToChildren,
    affectCustomCheckboxStates: typeof raw.affectCustomCheckboxStates === "boolean"
      ? raw.affectCustomCheckboxStates
      : DEFAULT_SETTINGS.affectCustomCheckboxStates,
    showDebugNotices: typeof raw.showDebugNotices === "boolean"
      ? raw.showDebugNotices
      : DEFAULT_SETTINGS.showDebugNotices,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
