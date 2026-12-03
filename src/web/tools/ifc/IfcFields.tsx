import { useId, useState } from 'react';
import { ItemList, ItemRow } from '../../components/ItemList.js';
import { SettingsField } from '../../components/SettingsForm.js';
import type { MessageId } from '../../i18n/en.js';
import { useT } from '../../i18n/i18n.js';
import { ALLOWED_CLASSES, PROXY_CLASS } from '../../ifc/classTable.js';
import { usePersisted } from '../../storage.js';
import { Button } from '../../ui/Button.js';
import { Input } from '../../ui/Input.js';
import { Select, SelectOption } from '../../ui/Select.js';
import { IFC_SETTINGS, type IfcToolSettings } from './ifcSettings.js';

type TextKey =
  | 'projectName'
  | 'siteName'
  | 'buildingName'
  | 'author'
  | 'organisation'
  | 'levelProperty'
  | 'fallbackStorey';

interface TextFieldProps {
  label: string;
  value: string;
  onCommit: (value: string) => void;
}

function TextField({ label, value, onCommit }: TextFieldProps) {
  return (
    <SettingsField label={label}>
      {(id) => (
        <>
          <Input
            id={id}
            type="text"
            value={value}
            onChange={(event) => onCommit(event.target.value)}
          />
        </>
      )}
    </SettingsField>
  );
}

interface ListFieldProps {
  label: string;
  values: string[];
  onCommit: (values: string[]) => void;
}

function ListField({ label, values, onCommit }: ListFieldProps) {
  const [text, setText] = useState(values.join(', '));
  return (
    <SettingsField label={label}>
      {(id) => (
        <>
          <Input
            id={id}
            type="text"
            value={text}
            onChange={(event) => setText(event.target.value)}
            onBlur={() => {
              const next = text
                .split(',')
                .map((item) => item.trim())
                .filter(Boolean);
              onCommit(next);
              setText(next.join(', '));
            }}
          />
        </>
      )}
    </SettingsField>
  );
}

function OverrideEditor({
  overrides,
  onChange,
}: {
  overrides: Record<string, string>;
  onChange: (next: Record<string, string>) => void;
}) {
  const t = useT();
  const headingId = useId();
  const [category, setCategory] = useState('');
  const [ifcClass, setIfcClass] = useState(PROXY_CLASS);
  const add = () => {
    const name = category.trim();
    if (!name) return;
    onChange({ ...overrides, [name]: ifcClass });
    setCategory('');
  };
  return (
    <section className="settings__section" aria-labelledby={headingId}>
      <h3 id={headingId} className="settings__heading">
        {t('tools.ifc.overrides')}
      </h3>
      <p className="settings__hint">{t('tools.ifc.overridesHint')}</p>
      {Object.keys(overrides).length > 0 ? (
        <ItemList>
          {Object.entries(overrides).map(([name, target]) => (
            <ItemRow key={name}>
              <span>{name}</span>
              <span>{target}</span>
              <Button
                size="small"
                aria-label={t('tools.ifc.removeNamed', { name })}
                onClick={() => {
                  const { [name]: _removed, ...rest } = overrides;
                  onChange(rest);
                }}
              >
                {t('tools.ifc.remove')}
              </Button>
            </ItemRow>
          ))}
        </ItemList>
      ) : null}
      <SettingsField label={t('tools.ifc.category')}>
        {(id) => (
          <>
            <Input
              id={id}
              type="text"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            />
          </>
        )}
      </SettingsField>
      <SettingsField label={t('tools.ifc.class')}>
        {(id) => (
          <>
            <Select
              id={id}
              value={ifcClass}
              onValueChange={(next) => setIfcClass(next)}
            >
              {ALLOWED_CLASSES.map((name) => (
                <SelectOption key={name} value={name}>
                  {name}
                </SelectOption>
              ))}
            </Select>
          </>
        )}
      </SettingsField>
      <div className="settings__actions">
        <Button onClick={add}>{t('tools.ifc.addOverride')}</Button>
      </div>
    </section>
  );
}

const TEXT_FIELDS = [
  { key: 'projectName', label: 'tools.ifc.projectName' },
  { key: 'siteName', label: 'tools.ifc.siteName' },
  { key: 'buildingName', label: 'tools.ifc.buildingName' },
  { key: 'author', label: 'tools.ifc.author' },
  { key: 'organisation', label: 'tools.ifc.organisation' },
  { key: 'levelProperty', label: 'tools.ifc.levelProperty' },
  { key: 'fallbackStorey', label: 'tools.ifc.fallbackStorey' },
] as const satisfies readonly { key: TextKey; label: MessageId }[];

export function IfcFields() {
  const t = useT();
  const [ifc, setIfc] = usePersisted(IFC_SETTINGS);
  const update = (patch: Partial<IfcToolSettings>) =>
    setIfc((current) => ({ ...current, ...patch }));
  return (
    <>
      <section className="settings__section" aria-labelledby="settings-ifc">
        <h3 id="settings-ifc" className="settings__heading">
          {t('tools.ifc.fileHeading')}
        </h3>
        {TEXT_FIELDS.map(({ key, label }) => (
          <TextField
            key={key}
            label={t(label)}
            value={ifc[key]}
            onCommit={(value) => update({ [key]: value })}
          />
        ))}
        <SettingsField label={t('tools.ifc.lengthUnit')}>
          {(id) => (
            <>
              <Select
                id={id}
                value={ifc.lengthUnit}
                onValueChange={(next) =>
                  update({
                    lengthUnit: next === 'mm' ? 'mm' : 'm',
                  })
                }
              >
                <SelectOption value="m">{t('tools.ifc.metres')}</SelectOption>
                <SelectOption value="mm">
                  {t('tools.ifc.millimetres')}
                </SelectOption>
              </Select>
            </>
          )}
        </SettingsField>
        <ListField
          label={t('tools.ifc.includeGroups')}
          values={ifc.psetInclude}
          onCommit={(values) => update({ psetInclude: values })}
        />
        <ListField
          label={t('tools.ifc.excludeGroups')}
          values={ifc.psetExclude}
          onCommit={(values) => update({ psetExclude: values })}
        />
      </section>
      <OverrideEditor
        overrides={ifc.classOverrides}
        onChange={(next) => update({ classOverrides: next })}
      />
    </>
  );
}
