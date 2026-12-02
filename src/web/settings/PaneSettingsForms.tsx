import {
  type FormDefinition,
  SettingsForm,
} from '../components/SettingsForm.js';
import type { TreeView } from '../components/tree/treeView.js';
import { useT } from '../i18n/i18n.js';
import { usePersisted } from '../storage.js';
import { Kbd } from '../ui/Kbd.js';
import { PANE_SETTINGS } from './paneSettings.js';

type Translate = ReturnType<typeof useT>;

function treeSettingsForm(t: Translate): FormDefinition<TreeView> {
  return {
    title: t('settings.documents'),
    intro: t('paneSettings.tree.intro'),
    fields: [
      {
        key: 'sort',
        kind: 'select',
        label: t('paneSettings.tree.sort'),
        options: [
          { value: 'name', label: t('paneSettings.tree.sortName') },
          { value: 'modified', label: t('paneSettings.tree.sortModified') },
        ],
      },
      {
        key: 'modified',
        kind: 'toggle',
        label: t('paneSettings.tree.showModified'),
      },
      {
        key: 'author',
        kind: 'toggle',
        label: t('paneSettings.tree.showAuthor'),
      },
      {
        key: 'size',
        kind: 'toggle',
        label: t('paneSettings.tree.showSize'),
      },
      {
        key: 'openMode',
        kind: 'select',
        label: t('paneSettings.tree.openMode'),
        hint: t('paneSettings.tree.openModeHint'),
        options: [
          { value: 'tab', label: t('paneSettings.tree.openModeTab') },
          { value: 'replace', label: t('paneSettings.tree.openModeReplace') },
          { value: 'combined', label: t('paneSettings.tree.openModeCombined') },
        ],
      },
      {
        key: 'itemOpen',
        kind: 'select',
        label: t('paneSettings.tree.itemOpen'),
        hint: t('paneSettings.tree.itemOpenHint'),
        options: [
          { value: 'expand', label: t('paneSettings.tree.itemOpenExpand') },
          { value: 'latest', label: t('paneSettings.tree.itemOpenLatest') },
          { value: 'last', label: t('paneSettings.tree.itemOpenLast') },
        ],
      },
      {
        key: 'thumbnails',
        kind: 'toggle',
        label: t('paneSettings.tree.thumbnails'),
        hint: t('paneSettings.tree.thumbnailsHint'),
      },
      {
        key: 'rows',
        kind: 'select',
        label: t('paneSettings.tree.rows'),
        hint: t('paneSettings.tree.rowsHint'),
        options: [
          { value: 'list', label: t('paneSettings.tree.rowsList') },
          { value: 'thumbnails', label: t('paneSettings.tree.rowsThumbnails') },
        ],
      },
      {
        key: 'searchScope',
        kind: 'select',
        label: t('paneSettings.tree.searchScope'),
        hint: t('paneSettings.tree.searchScopeHint'),
        options: [
          { value: 'loaded', label: t('paneSettings.tree.searchScopeLoaded') },
          {
            value: 'project',
            label: t('paneSettings.tree.searchScopeProject'),
          },
        ],
      },
    ],
    reset: {
      label: t('paneSettings.tree.reset'),
      patch: {
        sort: 'name',
        modified: true,
        author: false,
        size: false,
        openMode: 'tab',
        itemOpen: 'expand',
        thumbnails: false,
        rows: 'list',
        searchScope: 'loaded',
      },
    },
  };
}

function treeShortcuts(t: Translate): readonly [string, string][] {
  return [
    [
      t('paneSettings.tree.keySelectRange'),
      t('paneSettings.tree.actionSelectVersions'),
    ],
    ['Space', t('paneSettings.tree.actionSelectVersion')],
    ['Enter', t('paneSettings.tree.actionOpenFocused')],
    [t('paneSettings.tree.keyArrows'), t('paneSettings.tree.actionMove')],
    ['/', t('paneSettings.tree.actionFocusFilter')],
    [
      t('paneSettings.tree.keyEnterFilter'),
      t('paneSettings.tree.actionSearchProject'),
    ],
    [t('paneSettings.tree.keyTypeName'), t('paneSettings.tree.actionJump')],
    ['Shift+F10', t('paneSettings.tree.actionRowMenu')],
  ];
}

export function TreeSettingsForm({ heading = true }: { heading?: boolean }) {
  const t = useT();
  const [view, setView] = usePersisted(PANE_SETTINGS.tree.view);
  const form = treeSettingsForm(t);
  return (
    <>
      <SettingsForm
        form={heading ? form : { ...form, title: undefined }}
        value={view}
        onChange={(patch) => setView((current) => ({ ...current, ...patch }))}
      />
      <section className="settings__section" aria-label={t('help.shortcuts')}>
        <h3 className="settings__heading">{t('help.shortcuts')}</h3>
        <ul className="settings__readout">
          {treeShortcuts(t).map(([keys, action]) => (
            <li key={keys} className="settings__readout-row">
              <span>{action}</span>
              <Kbd className="settings__readout-name">{keys}</Kbd>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
