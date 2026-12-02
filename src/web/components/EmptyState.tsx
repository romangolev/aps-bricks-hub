import { useT } from '../i18n/i18n.js';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyMedia,
  EmptyTitle,
} from '../ui/Empty.js';
import { Icon } from './icons.js';

export function EmptyState() {
  const t = useT();
  return (
    <Empty className="empty-state" role="region" aria-labelledby="empty-title">
      <EmptyMedia className="icon-tile">
        <Icon name="layers" size={20} />
      </EmptyMedia>
      <EmptyContent>
        <EmptyTitle id="empty-title" render={(props) => <h1 {...props} />}>
          {t('empty.title')}
        </EmptyTitle>
        <EmptyDescription>{t('empty.message')}</EmptyDescription>
      </EmptyContent>
    </Empty>
  );
}
