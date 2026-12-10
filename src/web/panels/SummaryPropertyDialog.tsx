import {
  type FormEvent,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { Icon } from '../components/icons.js';
import { StateBlock } from '../components/StateBlock.js';
import {
  additionProblem,
  applyAddition,
  columnTitle,
  DEFAULT_PRECISION,
  MAX_PRECISION,
  MAX_PROPERTY_NAME,
  MAX_TITLE_LENGTH,
  MAX_UNIT_LABEL,
  NUMERIC_AGGREGATES,
  SUMMARY_AGGREGATE_LABELS,
  SUMMARY_AGGREGATES,
  type SummaryAddition,
  type SummaryAggregate,
  type SummaryColumnSpec,
  type SummaryView,
  sanitizeSummaryAggregate,
  summaryColumn,
} from '../extensions/modelSummary.js';
import { groupCatalog } from '../viewer/propertyCatalog.js';
import type { ViewerAdapter } from '../viewer/ViewerAdapter.js';
import { usePropertyCatalog } from './usePropertyCatalog.js';
import './panels.css';
import { DetachedUIStrings } from '../i18n/CatalogUIStrings.js';
import { translateNow } from '../i18n/i18n.js';
import { Button, buttonClasses } from '../ui/Button.js';
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogHeader,
  DialogTitle,
} from '../ui/Dialog.js';
import { FieldLabel } from '../ui/Field.js';
import { Input } from '../ui/Input.js';
import { NumberField } from '../ui/NumberField.js';
import { Radio, RadioGroup } from '../ui/Radio.js';
import { Select, SelectOption } from '../ui/Select.js';

export interface SummaryPropertyOptions {
  adapter: ViewerAdapter | null;
  rows: readonly string[];
  columns: readonly SummaryColumnSpec[];
  role?: SummaryAddition['role'];
  initial?: { property: string; aggregate?: SummaryAggregate };
  editing?: SummaryAddition;
  onSubmit: (addition: SummaryAddition) => void;
}

const GROUP_CAP = 100;

function SummaryPropertyDialog({
  adapter,
  rows,
  columns,
  role: startRole = 'column',
  initial,
  editing,
  onSubmit,
  onDone,
}: SummaryPropertyOptions & { onDone: () => void }) {
  const t = translateNow;
  const searchRef = useRef<HTMLInputElement>(null);
  const uid = useId();
  const problemId = `${uid}-problem`;
  const start = editing?.role === 'column' ? editing.column : null;
  const [role, setRole] = useState<SummaryAddition['role']>(
    editing?.role ?? startRole,
  );
  const [property, setProperty] = useState(
    editing?.role === 'rows'
      ? editing.property
      : (start?.property ?? initial?.property ?? ''),
  );
  const [aggregate, setAggregate] = useState<SummaryAggregate>(
    start?.aggregate ?? initial?.aggregate ?? 'count',
  );
  const [title, setTitle] = useState(start?.title ?? '');
  const [precision, setPrecision] = useState(
    start?.precision ?? DEFAULT_PRECISION,
  );
  const [category, setCategory] = useState<string | null>(null);
  const [unitLabel, setUnitLabel] = useState(start?.unitLabel ?? '');
  const [query, setQuery] = useState('');
  const catalog = usePropertyCatalog(adapter);
  const groups = useMemo(
    () => groupCatalog(catalog.catalog, query),
    [catalog.catalog, query],
  );
  const matches = groups.reduce(
    (total, group) => total + group.properties.length,
    0,
  );
  const known =
    catalog.status === 'ready'
      ? new Set(catalog.catalog.map((info) => info.name))
      : null;
  const owner =
    category ??
    groups.find((group) =>
      group.properties.some((info) => info.name === property),
    )?.category;
  const typed = query.trim().slice(0, MAX_PROPERTY_NAME);
  const numeric = NUMERIC_AGGREGATES.includes(aggregate);
  const precisionDraft = useRef(precision);
  const buildAddition = (precisionValue: number): SummaryAddition =>
    role === 'rows'
      ? { role: 'rows', property: property.trim() }
      : {
          role: 'column',
          column: summaryColumn(property, aggregate, {
            title,
            precision: precisionValue,
            unitLabel,
          }),
        };
  const addition = buildAddition(precision);
  const problem = additionProblem(addition, rows, columns, editing);
  const generated = property.trim()
    ? columnTitle(summaryColumn(property, aggregate))
    : t('summaryProperty.columnTitle');

  useEffect(() => {
    searchRef.current?.focus();
  }, []);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (problem) return;
    onSubmit(buildAddition(precisionDraft.current));
    onDone();
  };

  return (
    <Dialog
      className="abh-add-property"
      onClose={onDone}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        onDone();
      }}
    >
      <form className="abh-add-property__form" noValidate onSubmit={submit}>
        <DialogHeader>
          <DialogTitle>
            {editing ? t('summaryProperty.edit') : t('summaryProperty.add')}
          </DialogTitle>
          <DialogClose>
            <Icon name="close" size={16} />
          </DialogClose>
        </DialogHeader>
        <DialogBody className="abh-add-property__body">
          <FieldLabel layout="inline" variant="quiet">
            <span>{t('summaryProperty.search')}</span>
            <Input
              ref={searchRef}
              type="search"
              placeholder={t('summaryProperty.namePlaceholder')}
              maxLength={MAX_PROPERTY_NAME}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </FieldLabel>
          {!adapter ? (
            <StateBlock
              variant="empty"
              compact
              title={t('summaryProperty.noModelTitle')}
              message={t('summaryProperty.noModelMessage')}
            />
          ) : null}
          {adapter && catalog.status === 'loading' ? (
            <>
              <StateBlock
                variant="loading"
                compact
                message={
                  catalog.progress
                    ? t('summaryProperty.discoveringProgress', {
                        loaded: catalog.progress.loaded,
                        total: catalog.progress.total,
                      })
                    : t('summaryProperty.discovering')
                }
                rows={2}
              />
              <Button onClick={catalog.cancel}>{t('common.cancel')}</Button>
            </>
          ) : null}
          {catalog.status === 'cancelled' || catalog.status === 'error' ? (
            <StateBlock
              variant={catalog.status === 'error' ? 'error' : 'empty'}
              compact
              message={t('summaryProperty.unavailable')}
              action={{
                label: t('summaryProperty.retry'),
                onClick: catalog.reload,
              }}
            />
          ) : null}
          {catalog.status === 'ready' ? (
            <p role="status" className="abh-picker__none">
              {t('summaryProperty.matches', { count: matches })}
            </p>
          ) : null}
          {typed && !known?.has(typed) ? (
            <Button
              onClick={() => {
                setProperty(typed);
                setCategory(null);
              }}
            >
              {t('summaryProperty.use', { name: typed })}
            </Button>
          ) : null}
          <div className="abh-picker__groups abh-add-property__results">
            {groups.map((group) => (
              <fieldset key={group.category} className="abh-picker__group">
                <legend>{group.category}</legend>
                {group.properties.slice(0, GROUP_CAP).map((info) => (
                  <FieldLabel
                    layout="inline"
                    key={`${info.category}\u0000${info.name}`}
                  >
                    <Radio
                      name={`${uid}-property`}
                      value={info.name}
                      checked={
                        property === info.name && info.category === owner
                      }
                      onChange={() => {
                        setProperty(info.name);
                        setCategory(info.category);
                      }}
                    />
                    {info.name}
                  </FieldLabel>
                ))}
                {group.properties.length > GROUP_CAP ? (
                  <p className="abh-picker__none">
                    {t('summaryProperty.more', {
                      count: group.properties.length - GROUP_CAP,
                    })}
                  </p>
                ) : null}
              </fieldset>
            ))}
          </div>
          {property.trim() ? (
            <p className="settings__hint">
              {t('summaryProperty.chosen')} <strong>{property.trim()}</strong>
              {known && !known.has(property.trim()) ? (
                <span className="abh-add-property__missing">
                  <Icon name="alert" size={12} />
                  <span>{t('summaryProperty.notInModel')}</span>
                </span>
              ) : null}
            </p>
          ) : null}
          <RadioGroup
            className="abh-add-property__roles"
            disabled={editing !== undefined}
            name={`${uid}-role`}
            value={role}
            onValueChange={(next) =>
              setRole(next === 'column' ? 'column' : 'rows')
            }
          >
            <legend>{t('summaryProperty.showAs')}</legend>
            <div className="abh-kinds">
              <label className={buttonClasses({})}>
                <Radio value="rows" />
                {t('summaryProperty.rows')}
              </label>
              <label className={buttonClasses({})}>
                <Radio value="column" />
                {t('summaryProperty.column')}
              </label>
            </div>
          </RadioGroup>
          {role === 'column' ? (
            <>
              <FieldLabel layout="row">
                {t('summaryProperty.aggregate')}
                <Select
                  value={aggregate}
                  onValueChange={(next) =>
                    setAggregate(sanitizeSummaryAggregate(next))
                  }
                >
                  {SUMMARY_AGGREGATES.map((name) => (
                    <SelectOption key={name} value={name}>
                      {SUMMARY_AGGREGATE_LABELS[name]}
                    </SelectOption>
                  ))}
                </Select>
              </FieldLabel>
              {numeric ? (
                <p className="settings__hint">
                  {t('summaryProperty.unitHint')}
                </p>
              ) : null}
              <FieldLabel layout="row">
                {t('summaryProperty.title')}
                <Input
                  type="text"
                  maxLength={MAX_TITLE_LENGTH}
                  placeholder={generated}
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                />
              </FieldLabel>
              {numeric ? (
                <>
                  <FieldLabel layout="row">
                    {t('summaryProperty.decimals')}
                    <NumberField
                      min={0}
                      max={MAX_PRECISION}
                      value={precision}
                      emptyValue={DEFAULT_PRECISION}
                      onDraftChange={(next) => {
                        precisionDraft.current = next ?? DEFAULT_PRECISION;
                      }}
                      onValueCommitted={(next) => {
                        precisionDraft.current = next;
                        setPrecision(next);
                      }}
                    />
                  </FieldLabel>
                  <FieldLabel layout="row">
                    {t('summaryProperty.unitLabel')}
                    <Input
                      type="text"
                      maxLength={MAX_UNIT_LABEL}
                      placeholder={t('summaryProperty.unitPlaceholder')}
                      value={unitLabel}
                      onChange={(event) => setUnitLabel(event.target.value)}
                    />
                  </FieldLabel>
                </>
              ) : null}
            </>
          ) : null}
          {problem ? (
            <p id={problemId} className="settings__hint" role="status">
              {problem}
            </p>
          ) : null}
          <div className="abh-presets">
            <Button onClick={onDone}>{t('common.cancel')}</Button>
            <Button
              type="submit"
              disabled={problem !== null}
              aria-describedby={problem ? problemId : undefined}
            >
              {editing ? t('summaryProperty.save') : t('summaryProperty.add')}
            </Button>
          </div>
        </DialogBody>
      </form>
    </Dialog>
  );
}

export function openSummaryProperty({
  properties,
  view,
  apply,
  ...options
}: Omit<SummaryPropertyOptions, 'rows' | 'columns' | 'onSubmit'> & {
  properties: readonly string[];
  view: SummaryView;
  apply: (next: { properties: string[]; view: SummaryView }) => void;
}): void {
  promptSummaryProperty({
    ...options,
    rows: properties,
    columns: view.columns,
    onSubmit: (addition) =>
      apply(applyAddition(properties, view, addition, options.editing)),
  });
}

export function promptSummaryProperty(options: SummaryPropertyOptions): void {
  const opener =
    document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  let closed = false;
  const done = () => {
    if (closed) return;
    closed = true;
    root.unmount();
    host.remove();
    if (opener?.isConnected) opener.focus();
  };
  flushSync(() =>
    root.render(
      <DetachedUIStrings>
        <SummaryPropertyDialog {...options} onDone={done} />
      </DetachedUIStrings>,
    ),
  );
}
