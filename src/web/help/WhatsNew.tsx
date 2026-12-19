import { REPO_URL } from '../../shared/brand.js';
import { localeOf } from '../i18n/format.js';
import { translateNow, useLanguage, useT } from '../i18n/i18n.js';
import type { ModalDefinition } from '../modal/types.js';
import { useChangelog } from './changelog.js';

function Items({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <>
      <h4>{title}</h4>
      <ul lang="en">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </>
  );
}

export function WhatsNew() {
  const t = useT();
  const language = useLanguage();
  const changelog = useChangelog();
  if (!changelog) return null;
  const date = new Intl.DateTimeFormat(localeOf(language), {
    dateStyle: 'medium',
    timeZone: 'UTC',
  });
  return (
    <div className="whats-new">
      {changelog.releases.map((release) => (
        <section key={release.version} className="whats-new__release">
          <h3>
            {release.version}{' '}
            <span className="whats-new__date">
              {release.date ? date.format(new Date(release.date)) : null}
            </span>
          </h3>
          <Items title={t('whatsNew.features')} items={release.features} />
          <Items title={t('whatsNew.fixes')} items={release.fixes} />
        </section>
      ))}
      {changelog.more ? (
        <a
          className="no-hubs__link"
          href={`${REPO_URL}/releases`}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t('whatsNew.allReleases')}{' '}
          <span className="visually-hidden">{t('help.opensInNewTab')}</span>
        </a>
      ) : null}
    </div>
  );
}

export const WHATS_NEW_MODAL: ModalDefinition = {
  id: 'help.whatsNew',
  get title() {
    return translateNow('whatsNew.title');
  },
  size: 'md',
  Body: WhatsNew,
};
