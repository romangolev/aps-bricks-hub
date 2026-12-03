import { useT } from '../../i18n/i18n.js';
import { MAX_SET_MEMBERS } from '../../store/modelSets.js';
import { Button } from '../../ui/Button.js';
import type { OpenMode, OpenPreview } from '../../viewer/openModels.js';
import type { AddTarget } from './DocumentTree.js';
import type { PickedModel } from './treeState.js';

export type PreviewOpen = (
  models: readonly PickedModel[],
  mode: OpenMode,
) => OpenPreview;

function pickLabel(model: PickedModel): string {
  return model.context.file ?? model.urn;
}

export function PickBar({
  picked,
  pickPreview,
  addTarget,
  onOpenTabs,
  onOpenTogether,
  onSaveSet,
  onExportIfc,
  onClear,
}: {
  picked: PickedModel[];
  pickPreview: PreviewOpen;
  addTarget: AddTarget | null;
  onOpenTabs?: (models: PickedModel[]) => void;
  onOpenTogether: (models: PickedModel[]) => void;
  onSaveSet: () => void;
  onExportIfc?: (models: PickedModel[]) => boolean | undefined;
  onClear: () => void;
}) {
  const t = useT();
  const tabs = pickPreview(picked, 'tabs');
  const together = pickPreview(picked, 'together');
  const message = tabs.blocked
    ? tabs.notice
    : together.blocked
      ? together.notice
      : null;
  const addable = addTarget
    ? picked.filter((model) => addTarget.canAdd(model.urn))
    : [];
  return (
    <section
      className="doc-tree__picks"
      data-empty={picked.length === 0}
      aria-label={t('docTree.selectedVersions')}
    >
      <span className="doc-tree__picks-count" aria-live="polite">
        {picked.length === 0
          ? t('docTree.pickHint')
          : t('docTree.selectedCount', { count: picked.length })}
      </span>
      {picked.length > 0 ? (
        <>
          {onOpenTabs ? (
            <Button
              className="doc-tree__pick-action"
              disabled={tabs.blocked}
              title={picked.map(pickLabel).join('\n')}
              onClick={() => onOpenTabs(picked)}
            >
              {t('docTree.openCountInViewer', { count: picked.length })}
            </Button>
          ) : null}
          <Button
            className="doc-tree__pick-action"
            disabled={picked.length < 2 || together.blocked}
            title={picked.map(pickLabel).join('\n')}
            onClick={() => onOpenTogether(picked)}
          >
            {t('docTree.openTogether')}
          </Button>
          <Button
            className="doc-tree__pick-action"
            disabled={picked.length > MAX_SET_MEMBERS}
            title={
              picked.length > MAX_SET_MEMBERS
                ? t('docTree.setLimit', { count: MAX_SET_MEMBERS })
                : picked.map(pickLabel).join('\n')
            }
            onClick={onSaveSet}
          >
            {t('docTree.saveAsSet')}
          </Button>
          {onExportIfc ? (
            <Button
              className="doc-tree__pick-action"
              title={picked.map(pickLabel).join('\n')}
              onClick={() => onExportIfc(picked)}
            >
              {t('ifcBatch.export')}
            </Button>
          ) : null}
          {addTarget ? (
            <Button
              className="doc-tree__pick-action"
              disabled={addable.length === 0}
              onClick={() => {
                addTarget.onAdd(addable);
                onClear();
              }}
            >
              {t('docTree.addToTarget', { target: addTarget.label })}
            </Button>
          ) : null}
          <Button className="doc-tree__pick-action" onClick={onClear}>
            {t('ui.clear')}
          </Button>
          {message ? (
            <span className="doc-tree__picks-limit" role="alert">
              {message}
            </span>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
