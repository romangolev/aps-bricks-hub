import { useT } from '../../i18n/i18n.js';
import { Button } from '../../ui/Button.js';
import type { PickedModel } from './treeState.js';

export function IfcBatchBubble({
  picked,
  onExport,
  onCancel,
}: {
  picked: PickedModel[];
  onExport: (models: PickedModel[]) => void;
  onCancel: () => void;
}) {
  const t = useT();
  return (
    <section className="doc-tree__bubble" aria-label={t('ifcBatch.region')}>
      <p className="doc-tree__bubble-title">{t('ifcBatch.title')}</p>
      <p className="doc-tree__bubble-text">{t('ifcBatch.text')}</p>
      <div className="doc-tree__bubble-actions">
        <span className="doc-tree__picks-count" aria-live="polite">
          {picked.length === 0
            ? t('ifcBatch.none')
            : t('docTree.selectedCount', { count: picked.length })}
        </span>
        <Button
          variant="primary"
          disabled={picked.length === 0}
          onClick={() => onExport(picked)}
        >
          {t('ifcBatch.export')}
        </Button>
        <Button onClick={onCancel}>{t('ui.cancel')}</Button>
      </div>
    </section>
  );
}
