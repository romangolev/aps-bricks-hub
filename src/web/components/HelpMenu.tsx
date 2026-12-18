import { DOCS_URL } from '../../shared/brand.js';
import { useChangelog } from '../help/changelog.js';
import { useT } from '../i18n/i18n.js';
import { useModal } from '../modal/index.js';
import { APP_COMMIT, APP_VERSION } from '../version.js';
import { Icon } from './icons.js';
import { Menu, type MenuEntry } from './Menu.js';

export function HelpMenu({ extra = () => [] }: { extra?: () => MenuEntry[] }) {
  const modal = useModal();
  const t = useT();
  const changelog = useChangelog();
  return (
    <Menu
      label={t('topbar.help')}
      title={t('topbar.help')}
      trigger={<Icon name="help" size={18} />}
      align="end"
      items={() => [
        {
          id: 'help-shortcuts',
          label: t('help.shortcuts'),
          onSelect: () => modal.open('help.shortcuts'),
        },
        {
          id: 'help-setup',
          label: t('setup.open'),
          onSelect: () => modal.open('setup.guide'),
        },
        {
          id: 'help-docs',
          label: t('help.docs'),
          description: t('help.opensInNewTab'),
          onSelect: () => {
            window.open(DOCS_URL, '_blank', 'noopener');
          },
        },
        ...extra(),
        { kind: 'separator', id: 'help-version-separator' },
        {
          id: 'help-version',
          label: t('help.version', {
            version: APP_VERSION,
            commit: APP_COMMIT,
          }),
          disabled: true,
          onSelect: () => {},
        },
        ...(changelog
          ? [
              {
                id: 'help-whats-new',
                label: t('whatsNew.title'),
                onSelect: () => modal.open('help.whatsNew'),
              },
            ]
          : []),
      ]}
    />
  );
}
