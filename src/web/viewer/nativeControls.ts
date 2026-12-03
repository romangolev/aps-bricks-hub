import { translateNow } from '../i18n/i18n.js';

export const NATIVE_CONTROLS = [
  {
    id: 'toolbar-orbitTools',
    get label() {
      return translateNow('viewer.control.orbitTools');
    },
  },
  {
    id: 'toolbar-panTool',
    get label() {
      return translateNow('viewer.control.panTool');
    },
  },
  {
    id: 'toolbar-zoomTool',
    get label() {
      return translateNow('viewer.control.zoomTool');
    },
  },
  {
    id: 'toolbar-cameraSubmenuTool',
    get label() {
      return translateNow('viewer.control.cameraSubmenuTool');
    },
  },
  {
    id: 'toolbar-bimWalkTool',
    get label() {
      return translateNow('viewer.control.bimWalkTool');
    },
  },
  {
    id: 'toolbar-sectionTool',
    get label() {
      return translateNow('viewer.control.sectionTool');
    },
  },
  {
    id: 'toolbar-measurementSubmenuTool',
    get label() {
      return translateNow('viewer.control.measurementSubmenuTool');
    },
  },
  {
    id: 'toolbar-explodeTool',
    get label() {
      return translateNow('viewer.control.explodeTool');
    },
  },
  {
    id: 'toolbar-modelStructureTool',
    get label() {
      return translateNow('viewer.control.modelStructureTool');
    },
  },
  {
    id: 'toolbar-propertiesTool',
    get label() {
      return translateNow('viewer.control.propertiesTool');
    },
  },
  {
    id: 'toolbar-settingsTool',
    get label() {
      return translateNow('viewer.control.settingsTool');
    },
  },
  {
    id: 'toolbar-fullscreenTool',
    get label() {
      return translateNow('viewer.control.fullscreenTool');
    },
  },
] as const;

export const TOOLBAR_GROUPS = [
  'navTools',
  'modelTools',
  'settingsTools',
] as const;

export type NativeControlId = (typeof NATIVE_CONTROLS)[number]['id'];
