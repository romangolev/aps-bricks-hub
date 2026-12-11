import type { ReactNode, Ref } from 'react';
import { PRODUCT_NAME, PRODUCT_SHORT_NAME } from '../../shared/brand.js';
import { useSession, useSignIn } from '../api/hooks.js';
import { useT } from '../i18n/i18n.js';
import { useModal } from '../modal/index.js';
import { TaskCenter } from '../tasks/TaskCenter.js';
import { ThemeToggle } from '../theme/ThemeToggle.js';
import { Button } from '../ui/Button.js';
import { IconButton } from '../ui/IconButton.js';
import { HelpMenu } from './HelpMenu.js';
import { Icon } from './icons.js';
import type { MenuEntry } from './Menu.js';
import { UserMenu } from './UserMenu.js';

export interface TopBarProps {
  treeOpen?: boolean;
  onToggleTree?: () => void;
  toggleRef?: Ref<HTMLButtonElement>;
  actions?: ReactNode;
  context?: ReactNode;
  helpExtra?: () => MenuEntry[];
}

export function TopBar({
  treeOpen = false,
  onToggleTree,
  toggleRef,
  actions,
  context,
  helpExtra,
}: TopBarProps) {
  const session = useSession();
  const signIn = useSignIn();
  const user = session.data ?? null;
  const modal = useModal();
  const t = useT();

  return (
    <header className="topbar">
      <div className="topbar__inner">
        {user && onToggleTree ? (
          <IconButton
            ref={toggleRef}
            tooltip
            label={treeOpen ? t('topbar.collapseTree') : t('topbar.expandTree')}
            aria-expanded={treeOpen}
            aria-controls="document-panel"
            onClick={onToggleTree}
          >
            <Icon name="panel" size={18} />
          </IconButton>
        ) : null}
        <a className="brand" href="/">
          <span className="brand__mark">
            <img
              src="/brand/logo-64.png"
              srcSet="/brand/logo-64.png 1x, /brand/logo-128.png 2x"
              alt=""
              width={22}
              height={22}
            />
          </span>
          <span className="brand__name">
            {PRODUCT_SHORT_NAME}
            <span className="brand__suffix">
              {PRODUCT_NAME.slice(PRODUCT_SHORT_NAME.length)}
            </span>
          </span>
        </a>
        {context}
        <div className="topbar__spacer" />
        {session.isError ? (
          <span className="topbar__status" role="alert">
            {t('topbar.sessionUnavailable')}
          </span>
        ) : null}
        {user ? actions : null}
        {user ? <TaskCenter /> : null}
        {user ? <HelpMenu extra={helpExtra} /> : null}
        {user ? (
          <IconButton
            label={t('topbar.settings')}
            tooltip
            onClick={() => modal.open('settings')}
          >
            <Icon name="settings" size={18} />
          </IconButton>
        ) : null}
        <ThemeToggle />
        {user ? (
          <UserMenu user={user} />
        ) : session.isPending ? null : (
          <Button
            variant="primary"
            onClick={() => signIn.mutate()}
            disabled={signIn.isPending}
          >
            {t('topbar.signIn')}
          </Button>
        )}
      </div>
    </header>
  );
}
