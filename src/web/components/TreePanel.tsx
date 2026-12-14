import { useParams, useSearch } from '@tanstack/react-router';
import { useEffect, useId, useRef, useState } from 'react';
import { DEMO_TRAIL } from '../../shared/demo.js';
import { useSession } from '../api/hooks.js';
import { useModelContext } from '../api/useModelContext.js';
import { useOpenModels } from '../api/useOpenModels.js';
import { useT } from '../i18n/i18n.js';
import { QuickSettings, useQuickSettings } from '../panels/QuickSettings.js';
import { ifcBatchMode, useIfcBatchMode } from '../tools/ifc/ifcBatchMode.js';
import { exportPickedAsIfcBatch } from '../tools/ifc/ifcBatchTask.js';
import { DocumentsHome } from './tree/DocumentsHome.js';
import { DocumentTree } from './tree/DocumentTree.js';
import { DOC_ROOT, type TreeRoot, treeRootOf } from './tree/docRoot.js';
import { HubProjectSwitcher } from './tree/HubProjectSwitcher.js';
import { RecentStrip } from './tree/RecentStrip.js';
import { useModelOpeners } from './tree/useModelOpeners.js';
import '../panels/panels.css';

export interface TreePanelProps {
  onNavigate?: () => void;
}

export function useRevealTrail(
  trail: readonly string[] | undefined,
  demo: boolean,
): readonly string[] | undefined {
  const sawTrail = useRef(false);
  if (trail) sawTrail.current = true;
  return trail ?? (demo && !sawTrail.current ? DEMO_TRAIL : undefined);
}

export function TreePanel({ onNavigate }: TreePanelProps) {
  const t = useT();
  const { urn } = useParams({ strict: false }) as { urn?: string };
  const search = useSearch({ strict: false }) as Record<string, unknown>;
  const { trail } = useModelContext(urn, search);
  const revealTrail = useRevealTrail(trail, useSession().data?.demo === true);
  const [root, setRoot] = useState<TreeRoot>(() =>
    treeRootOf(DOC_ROOT.read(), undefined, undefined),
  );
  const openers = useModelOpeners(onNavigate);
  const home = useOpenModels().active === null;
  const batchActive = useIfcBatchMode();
  const panelRef = useRef<HTMLElement>(null);
  const [controls, setControls] = useState<boolean>();
  const quick = useQuickSettings(panelRef, controls, setControls);
  const quickId = useId();
  useEffect(() => () => ifcBatchMode.set(false), []);

  return (
    <aside
      ref={panelRef}
      id="document-panel"
      className="tree-panel"
      aria-label={t('documents.panelTitle')}
    >
      <div className="tree-panel__head">
        <h2 className="tree-panel__title">{t('documents.panelTitle')}</h2>
      </div>
      <QuickSettings
        part="toggle"
        id={quickId}
        label={t('documents.controls')}
        open={quick.open}
        onToggle={quick.toggle}
      />
      <QuickSettings
        part="panel"
        id={quickId}
        label={t('documents.controls')}
        open={quick.open}
        onToggle={quick.toggle}
      >
        <div className="docs-toolbar">
          <HubProjectSwitcher onChange={setRoot} />
        </div>
        {home ? null : (
          <RecentStrip
            selectedUrn={urn}
            onOpen={openers.open}
            onOpenModal={openers.openModal}
            addTarget={openers.addTarget}
          />
        )}
      </QuickSettings>
      {home ? <DocumentsHome selectedUrn={urn} openers={openers} /> : null}
      <DocumentTree
        key={`${root.scope.kind}:${root.node.id}`}
        root={root}
        selectedUrn={urn}
        revealTrail={revealTrail}
        pickPreview={openers.preview}
        onOpenModel={openers.open}
        onOpenTabs={openers.openTabs}
        onOpenModal={openers.openModal}
        onOpenTogether={openers.openTogether}
        onExportIfc={exportPickedAsIfcBatch}
        ifcBatch={{ active: batchActive, stop: () => ifcBatchMode.set(false) }}
        addTarget={openers.addTarget}
      />
    </aside>
  );
}
