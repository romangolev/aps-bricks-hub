import { useContext, useEffect, useRef, useState } from 'react';
import { type ViewLink, viewFileJson, withViewParam } from '../api/viewLink.js';
import { Icon } from '../components/icons.js';
import { Menu, type MenuEntry } from '../components/Menu.js';
import { writeClipboard } from '../extensions/clipboard.js';
import { saveBlob } from '../extensions/download.js';
import type { MessageId } from '../i18n/en.js';
import { translateNow, useT } from '../i18n/i18n.js';
import { type LayoutApi, LayoutContext } from '../layout/layoutContext.js';
import { PANE_SETTINGS } from '../settings/paneSettings.js';
import { usePersisted } from '../storage.js';
import { useSavedKindItems } from '../store/savedKinds.js';
import { Button } from '../ui/Button.js';
import { Checkbox } from '../ui/Checkbox.js';
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogHeader,
  DialogTitle,
} from '../ui/Dialog.js';
import { FieldLabel } from '../ui/Field.js';
import { Input } from '../ui/Input.js';
import { Select, SelectOption } from '../ui/Select.js';
import { Textarea } from '../ui/Textarea.js';
import {
  blobToDataUrl,
  collectReport,
  openReportWindow,
  printReport,
  REPORT_DEFAULTS,
  REPORT_NOTES_MAX,
  REPORT_SECTIONS,
  REPORT_TITLE_MAX,
  type ReportOptions,
  type ReportSections,
  reportHtml,
  sanitizeReportOptions,
} from './report.js';
import { REPORT_TEMPLATES } from './reportTemplates.js';
import { SHARE_INCLUDE } from './shareInclude.js';
import {
  linkDegradedText,
  linkTrimmedText,
  SHARE_INCLUDE_ALL,
  type ShareInclude,
  sharedView,
} from './shareLink.js';
import {
  type Caption,
  type Size,
  SNAPSHOT,
  SnapshotError,
  snapshotSize,
  takeSnapshot,
} from './snapshot.js';
import type { ViewerAdapter } from './ViewerAdapter.js';
import {
  goToViewpoint,
  nextViewpointName,
  saveViewpoint,
  useViewpoints,
  VIEWPOINT_MESSAGES,
} from './viewpoints.js';

export const MAX_LISTED_VIEWPOINTS = 10;

const REPORT_SECTION_LABELS = [
  ['snapshot', 'share.section.snapshot'],
  ['summary', 'share.section.summary'],
  ['dashboard', 'share.section.dashboard'],
] as const satisfies readonly (readonly [keyof ReportSections, MessageId])[];

export function snapshotName(exportName?: string): string {
  const base = (exportName ?? '').replace(/(-properties)?\.xlsx$/, '');
  return `${base && base !== 'model' ? base : 'model'}-snapshot.png`;
}

function viewFileName(exportName?: string): string {
  const base = (exportName ?? '').replace(/(-properties)?\.xlsx$/, '');
  return `${base && base !== 'model' ? base : 'model'}-view.json`;
}

export interface ShareMenuProps {
  fileName?: string;
  adapter: ViewerAdapter;
  modelIds: readonly string[];
  baseHref?: string;
  combined: boolean;
  frameSize?: () => Size | null;
  caption?: Caption;
  onManageViewpoints?: () => void;
  onPresent?: () => void;
  onResult: (text: string, error: boolean) => void;
}

interface ShareHref {
  href: string;
  degraded: boolean;
  trimmed: boolean;
}

interface ReportDialogProps {
  initial: ReportOptions;
  onPrint: (options: ReportOptions) => void;
  onClose: () => void;
}

function ReportDialog({ initial, onPrint, onClose }: ReportDialogProps) {
  const t = useT();
  const [options, setOptions] = useState(initial);
  const [templateId, setTemplateId] = useState('');
  const [templateName, setTemplateName] = useState('');
  const templates = useSavedKindItems(REPORT_TEMPLATES);
  const titleRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    titleRef.current?.focus();
  }, []);
  const patch = (next: Partial<ReportOptions>) =>
    setOptions((current) => ({ ...current, ...next }));
  const patchSection = (key: keyof ReportSections, value: boolean) =>
    setOptions((current) => ({
      ...current,
      sections: { ...current.sections, [key]: value },
    }));
  const applyTemplate = (id: string) => {
    setTemplateId(id);
    const item = templates.find((entry) => entry.id === id);
    if (!item) return;
    const clean = sanitizeReportOptions(item.data) ?? item.data;
    setOptions({ ...clean, title: options.title || clean.title });
  };
  const saveTemplate = () => {
    const saved = REPORT_TEMPLATES.save(templateName.trim(), options);
    if (!saved) return;
    setTemplateId(saved.id);
    setTemplateName('');
  };
  return (
    <Dialog size="sm" aria-label={t('share.report.options')} onClose={onClose}>
      <DialogHeader>
        <DialogTitle>{t('share.report.print')}</DialogTitle>
        <DialogClose>
          <Icon name="close" size={16} />
        </DialogClose>
      </DialogHeader>
      <DialogBody className="settings">
        <div className="settings__section">
          <h3 className="settings__heading">{t('share.report.template')}</h3>
          <FieldLabel layout="row">
            <span>{t('share.report.template')}</span>
            <Select
              value={templateId}
              aria-label={t('share.report.template')}
              onValueChange={(next) => applyTemplate(next)}
            >
              <SelectOption value="">
                {t('share.report.templateNone')}
              </SelectOption>
              {templates.map((item) => (
                <SelectOption key={item.id} value={item.id}>
                  {item.name}
                </SelectOption>
              ))}
            </Select>
          </FieldLabel>
          <FieldLabel layout="row">
            <span>{t('share.report.templateName')}</span>
            <Input
              type="text"
              value={templateName}
              onChange={(event) => setTemplateName(event.target.value)}
            />
          </FieldLabel>
          <div className="settings__actions">
            <Button
              disabled={templateName.trim() === ''}
              onClick={saveTemplate}
            >
              {t('share.report.saveTemplate')}
            </Button>
          </div>
        </div>
        <FieldLabel layout="row">
          <span>{t('share.report.title')}</span>
          <Input
            ref={titleRef}
            type="text"
            value={options.title}
            maxLength={REPORT_TITLE_MAX}
            onChange={(event) => patch({ title: event.target.value })}
          />
        </FieldLabel>
        <FieldLabel layout="row">
          <span>{t('share.report.notes')}</span>
          <Textarea
            rows={3}
            value={options.notes}
            maxLength={REPORT_NOTES_MAX}
            onChange={(event) => patch({ notes: event.target.value })}
          />
        </FieldLabel>
        <div className="settings__section">
          <h3 className="settings__heading">{t('share.report.sections')}</h3>
          {REPORT_SECTION_LABELS.map(([key, label]) => (
            <FieldLabel layout="row" key={key}>
              <span>{t(label)}</span>
              <Checkbox
                checked={options.sections[key]}
                aria-label={t(label)}
                onChange={(event) => patchSection(key, event.target.checked)}
              />
            </FieldLabel>
          ))}
        </div>
        <FieldLabel layout="row">
          <span>{t('share.report.orientation')}</span>
          <Select
            value={options.orientation}
            aria-label={t('share.report.orientation')}
            onValueChange={(next) =>
              patch({
                orientation: next === 'landscape' ? 'landscape' : 'portrait',
              })
            }
          >
            <SelectOption value="portrait">
              {t('share.report.portrait')}
            </SelectOption>
            <SelectOption value="landscape">
              {t('share.report.landscape')}
            </SelectOption>
          </Select>
        </FieldLabel>
        <div className="settings__actions">
          <Button onClick={onClose}>{t('share.report.cancel')}</Button>
          <Button onClick={() => onPrint(options)}>
            {t('share.report.printAction')}
          </Button>
        </div>
      </DialogBody>
    </Dialog>
  );
}

export function shareHref(
  adapter: ViewerAdapter,
  modelIds: readonly string[],
  baseHref: string,
  withView: boolean,
  layout: Pick<LayoutApi, 'openPanes' | 'isCollapsed'> | null = null,
  include: ShareInclude = SHARE_INCLUDE_ALL,
): ShareHref {
  const shared = withView
    ? sharedView(adapter, modelIds, layout, include)
    : null;
  if (!shared) {
    return {
      href: withViewParam(baseHref, null),
      degraded: false,
      trimmed: false,
    };
  }
  return {
    href: withViewParam(baseHref, shared.view),
    degraded: shared.degraded,
    trimmed: shared.trimmed,
  };
}

export function ShareMenu({
  adapter,
  modelIds,
  baseHref,
  combined,
  onResult,
  fileName,
  frameSize,
  caption: captionProp,
  onManageViewpoints,
  onPresent,
}: ShareMenuProps) {
  const t = useT();
  const caption = captionProp ?? { name: t('share.modelFallback') };
  const viewpoints = useViewpoints();
  const layout = useContext(LayoutContext);
  const [include, setInclude] = usePersisted(SHARE_INCLUDE);
  const [report, setReport] = useState<ReportOptions | null>(null);
  const takeImage = async (): Promise<Blob> => {
    const frame = frameSize?.() ?? null;
    const settings = SNAPSHOT.read();
    if (settings.resolution !== '1x') {
      if (!frame || frame.width <= 0 || frame.height <= 0) {
        throw new SnapshotError(translateNow('share.frameUnknown'));
      }
      snapshotSize(frame, settings);
    }
    return takeSnapshot({ adapter, frame, settings, caption });
  };
  const snapshot = async (mode: 'copy' | 'save') => {
    try {
      const image = await takeImage();
      if (mode === 'copy') {
        await navigator.clipboard.write([
          new ClipboardItem({ 'image/png': image }),
        ]);
        onResult(t('share.imageCopied'), false);
      } else {
        saveBlob(image, snapshotName(fileName));
        onResult(t('share.imageSaved'), false);
      }
    } catch (err) {
      onResult(
        err instanceof SnapshotError ? err.message : t('share.imageFailed'),
        true,
      );
    }
  };
  const printModelReport = async (options: ReportOptions) => {
    const win = openReportWindow();
    if (!win) {
      onResult(t('share.reportBlocked'), true);
      return;
    }
    setReport(null);
    try {
      const image = options.sections.snapshot
        ? await blobToDataUrl(await takeImage())
        : null;
      const dashboard = PANE_SETTINGS.dashboard.view.read();
      const content = await collectReport(adapter, {
        title: options.title.trim() || caption.name,
        ...(caption.version ? { version: caption.version } : {}),
        ...(image ? { image } : {}),
        names: PANE_SETTINGS.summary.properties.read(),
        chartProperties: dashboard.properties,
        maxCategories: dashboard.maxCategories,
        view: PANE_SETTINGS.summary.view.read(),
        sections: options.sections,
        ...(options.notes.trim() ? { notes: options.notes.trim() } : {}),
        orientation: options.orientation,
      });
      printReport(reportHtml(content), () => win);
      onResult(t('share.reportReady'), false);
    } catch (err) {
      win.close();
      onResult(
        err instanceof SnapshotError ? err.message : t('share.reportFailed'),
        true,
      );
    }
  };
  const openReportOptions = () => {
    setReport({
      ...REPORT_DEFAULTS,
      title: caption.name,
      sections: { ...REPORT_SECTIONS },
    });
  };
  const saveViewFile = (link: ViewLink) => {
    const text = viewFileJson(link, modelIds);
    saveBlob(
      new Blob([text], { type: 'application/json' }),
      viewFileName(fileName),
    );
    onResult(t('share.viewSaved'), false);
  };
  const copy = async (withView: boolean) => {
    const { href, degraded, trimmed } = shareHref(
      adapter,
      modelIds,
      baseHref ?? window.location.href,
      withView,
      layout ?? null,
      include,
    );
    if (await writeClipboard(href)) {
      onResult(
        degraded
          ? linkDegradedText()
          : trimmed
            ? linkTrimmedText()
            : t('share.linkCopied'),
        false,
      );
    } else {
      onResult(t('share.copyFailed'), true);
    }
  };
  const saveView = () => {
    const result = saveViewpoint(nextViewpointName(), adapter.getState());
    if (result === 'ok') onResult(t('share.viewpointSaved'), false);
    else onResult(VIEWPOINT_MESSAGES[result], true);
  };
  const goTo = async (id: string) => {
    const outcome = await goToViewpoint(adapter, id);
    onResult(outcome.text, outcome.result !== 'ok');
  };
  const items = (): MenuEntry[] => {
    const shared = sharedView(adapter, modelIds, layout ?? null, include);
    return [
      {
        id: 'copy-view',
        label: t('share.menu.copyViewLink'),
        onSelect: () => void copy(true),
      },
      ...(shared?.degraded
        ? [
            {
              id: 'save-view-json',
              label: t('share.menu.saveViewData'),
              onSelect: () => saveViewFile(shared.link),
            },
          ]
        : []),
      {
        id: 'copy-models',
        label: combined
          ? t('share.menu.copyModelsLink')
          : t('share.menu.copyModelLink'),
        onSelect: () => void copy(false),
      },
      { kind: 'separator', id: 'include-separator' },
      ...(
        [
          ['selection', 'share.menu.includeSelection'],
          ['panes', 'share.menu.includePanes'],
          ['nodes', 'share.menu.includeNodes'],
        ] as const
      ).map(([key, label]) => ({
        id: `include-${key}`,
        label: t(label),
        checked: include[key],
        onSelect: () => setInclude({ ...include, [key]: !include[key] }),
      })),
      { kind: 'separator', id: 'image-separator' },
      {
        id: 'copy-image',
        label: t('share.menu.copyImage'),
        onSelect: () => void snapshot('copy'),
      },
      {
        id: 'save-image',
        label: t('share.menu.saveImage'),
        onSelect: () => void snapshot('save'),
      },
      {
        id: 'print-report',
        label: t('share.menu.printReport'),
        onSelect: openReportOptions,
      },
      { kind: 'separator', id: 'viewpoint-separator' },
      {
        id: 'save-viewpoint',
        label: t('share.menu.saveViewpoint'),
        onSelect: saveView,
      },
      ...viewpoints.slice(0, MAX_LISTED_VIEWPOINTS).map((point) => ({
        id: `go-${point.id}`,
        label: t('share.menu.goTo', { name: point.name }),
        onSelect: () => void goTo(point.id),
      })),
      ...(onManageViewpoints
        ? [
            {
              id: 'manage-viewpoints',
              label: t('share.menu.manageViewpoints'),
              onSelect: onManageViewpoints,
            },
          ]
        : []),
      ...(onPresent
        ? [
            { kind: 'separator' as const, id: 'present-separator' },
            {
              id: 'present',
              label: t('share.menu.present'),
              onSelect: onPresent,
            },
          ]
        : []),
    ];
  };
  return (
    <div className="abh-viewer-share">
      <Menu
        label={t('share.menu.label')}
        title={t('share.menu.title')}
        hint={t('share.accessHint')}
        triggerClassName="abh-viewer-models__trigger"
        trigger={<span>{t('share.menu.label')}</span>}
        items={items}
      />
      {report ? (
        <ReportDialog
          initial={report}
          onPrint={(options) => void printModelReport(options)}
          onClose={() => setReport(null)}
        />
      ) : null}
    </div>
  );
}
