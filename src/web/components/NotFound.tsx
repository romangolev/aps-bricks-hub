import { useNavigate } from '@tanstack/react-router';
import { useT } from '../i18n/i18n.js';
import { StateBlock } from './StateBlock.js';
import { composeTitle, useDocumentTitle } from './useDocumentTitle.js';

export function NotFound() {
  const navigate = useNavigate();
  const t = useT();
  useDocumentTitle(composeTitle(t('notFound.documentTitle')));

  return (
    <section className="not-found" aria-labelledby="not-found-title">
      <StateBlock
        variant="empty"
        icon="search"
        title={t('notFound.title')}
        titleAs="h1"
        titleId="not-found-title"
        message={t('notFound.message')}
        action={{
          label: t('notFound.back'),
          primary: true,
          onClick: () => void navigate({ to: '/' }),
        }}
      />
    </section>
  );
}
