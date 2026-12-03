import type { ComponentType } from 'react';
import { translateNow } from '../i18n/i18n.js';
import type { PaneId } from '../layout/paneRegistry.js';
import { setPaneSettingsTarget } from '../layout/settingsTarget.js';
import { DASHBOARD_SETTINGS_ID } from '../panels/DashboardSettings.js';
import { MODELS_SETTINGS_ID } from '../panels/ModelsSettings.js';
import { SUMMARY_SETTINGS_ID } from '../panels/SummarySettings.js';
import { TreeSettingsForm } from './PaneSettingsForms.js';

export interface PaneSettingsSchema {
  label: string;
  description: string;
  windowTitle: string;
  modalId?: string;
  Body?: ComponentType;
  onOpen?: () => void;
}

export const PANE_SETTINGS_SCHEMA: Partial<Record<PaneId, PaneSettingsSchema>> =
  {
    tree: {
      get label() {
        return translateNow('paneSettings.documents');
      },
      get description() {
        return translateNow('paneSettings.documentsDescription');
      },
      get windowTitle() {
        return translateNow('paneSettings.documentsWindow');
      },
      Body: TreeSettingsForm,
    },
    summary: {
      get label() {
        return translateNow('paneSettings.summary');
      },
      get description() {
        return translateNow('paneSettings.summaryDescription');
      },
      get windowTitle() {
        return translateNow('paneSettings.summaryWindow');
      },
      modalId: SUMMARY_SETTINGS_ID,
      onOpen: () => setPaneSettingsTarget(null),
    },
    dashboard: {
      get label() {
        return translateNow('paneSettings.dashboard');
      },
      get description() {
        return translateNow('paneSettings.dashboardDescription');
      },
      get windowTitle() {
        return translateNow('paneSettings.dashboardWindow');
      },
      modalId: DASHBOARD_SETTINGS_ID,
      onOpen: () => setPaneSettingsTarget(null),
    },
    models: {
      get label() {
        return translateNow('paneSettings.models');
      },
      get description() {
        return translateNow('paneSettings.modelsDescription');
      },
      get windowTitle() {
        return translateNow('paneSettings.modelsWindow');
      },
      modalId: MODELS_SETTINGS_ID,
    },
  };

export const PANE_SETTINGS_ORDER: readonly PaneId[] = [
  'tree',
  'summary',
  'dashboard',
  'models',
];

export function paneSettingsSchema(kind: PaneId): PaneSettingsSchema | null {
  return PANE_SETTINGS_SCHEMA[kind] ?? null;
}
