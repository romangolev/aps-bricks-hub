import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { MAX_COMBINED_MODELS } from '../../shared/combined.js';
import { fetchChildren } from '../api/client.js';
import { childrenQueryOptions } from '../api/hooks.js';
import { type ModelContext, versionTag } from '../api/modelContext.js';
import { Icon } from '../components/icons.js';
import { Menu, type MenuEntry } from '../components/Menu.js';
import type { ItemRef } from '../components/tree/treeState.js';
import type { ModelOpeners } from '../components/tree/useModelOpeners.js';
import { pickLatest } from '../components/tree/versionPick.js';
import { writeClipboard } from '../extensions/clipboard.js';
import { DetachedUIStrings } from '../i18n/CatalogUIStrings.js';
import { translateNow, useT } from '../i18n/i18n.js';
import {
  MAX_SET_MEMBERS,
  MODEL_SETS,
  type ModelSetData,
  type ModelSetMember,
  useModelSets,
} from '../store/modelSets.js';
import {
  type ResolvedSet,
  resolveModelSet,
  setLink,
} from '../store/openModelSet.js';
import { MAX_NAME_LENGTH } from '../store/savedStore.js';
import { notify } from '../tasks/notifications.js';
import { startTask } from '../tasks/taskStore.js';
import { Button } from '../ui/Button.js';
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogHeader,
  DialogTitle,
} from '../ui/Dialog.js';
import { FieldLabel } from '../ui/Field.js';
import { Input } from '../ui/Input.js';
import { openableUrn } from '../viewer/openLimits.js';

export interface ModelSetDraft {
  urn: string;
  context: ModelContext;
  ref?: ItemRef | null;
}

export interface ModelSetItem {
  id: string;
  name: string;
  version: number;
  updatedAt: number;
  data: ModelSetData;
}

const readVersions = (projectId: string, itemId: string) =>
  fetchChildren({ kind: 'item', id: itemId, projectId });

function memberOf(draft: ModelSetDraft): ModelSetMember {
  const member: ModelSetMember = { urn: draft.urn, follow: 'pinned' };
  const { file, v, trail, crumbs } = draft.context;
  if (file) member.file = file;
  if (v) member.v = v;
  if (trail && trail.length > 0) member.trail = [...trail];
  if (crumbs && crumbs.length > 0) member.crumbs = [...crumbs];
  if (draft.ref) {
    member.projectId = draft.ref.projectId;
    member.itemId = draft.ref.itemId;
  }
  return member;
}

function membersFor(drafts: readonly ModelSetDraft[]): ModelSetMember[] {
  return drafts.slice(0, MAX_SET_MEMBERS).map(memberOf);
}

function SaveSetDialog({
  drafts,
  onDone,
}: {
  drafts: readonly ModelSetDraft[];
  onDone: () => void;
}) {
  const t = translateNow;
  const [name, setName] = useState('');

  const save = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const saved = MODEL_SETS.save(trimmed, { members: membersFor(drafts) });
    notify(
      saved
        ? t('modelSets.saved', { name: trimmed })
        : t('modelSets.saveFailed'),
      { tone: saved ? 'success' : 'error' },
    );
    onDone();
  };

  return (
    <Dialog size="sm" onClose={onDone}>
      <DialogHeader>
        <DialogTitle>{t('modelSets.saveTitle')}</DialogTitle>
        <DialogClose>
          <Icon name="close" size={16} />
        </DialogClose>
      </DialogHeader>
      <DialogBody>
        <FieldLabel layout="inline" variant="quiet">
          <span>{t('modelSets.nameLabel')}</span>
          <Input
            type="text"
            aria-label={t('modelSets.nameLabel')}
            placeholder={t('modelSets.namePlaceholder')}
            maxLength={MAX_NAME_LENGTH}
            value={name}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') save();
            }}
          />
        </FieldLabel>
        <p className="settings__hint">
          {t('modelSets.inSet', {
            count: Math.min(drafts.length, MAX_SET_MEMBERS),
          })}
        </p>
        <div className="bsh-presets">
          <Button onClick={onDone}>{t('common.cancel')}</Button>
          <Button disabled={!name.trim()} onClick={save}>
            {t('modelSets.saveTitle')}
          </Button>
        </div>
      </DialogBody>
    </Dialog>
  );
}

export function saveModelSetPrompt(models: readonly ModelSetDraft[]): void {
  if (models.length === 0) return;
  const drafts = models.map((model) => ({ ...model }));
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  let closed = false;
  const done = () => {
    if (closed) return;
    closed = true;
    root.unmount();
    host.remove();
  };
  flushSync(() =>
    root.render(
      <DetachedUIStrings>
        <SaveSetDialog drafts={drafts} onDone={done} />
      </DetachedUIStrings>,
    ),
  );
}

function RenameField({
  set,
  onDone,
}: {
  set: ModelSetItem;
  onDone: () => void;
}) {
  const t = useT();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.select();
  }, []);

  return (
    <Input
      ref={inputRef}
      type="text"
      aria-label={t('modelSets.renameAria', { name: set.name })}
      maxLength={MAX_NAME_LENGTH}
      defaultValue={set.name}
      onBlur={(event) => {
        if (!MODEL_SETS.rename(set.id, event.target.value)) {
          notify(t('modelSets.renameFailed'), { tone: 'error' });
        }
        onDone();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur();
        if (event.key === 'Escape') onDone();
      }}
    />
  );
}

export function ModelSets({ openers }: { openers: ModelOpeners }) {
  const t = useT();
  const sets = useModelSets();
  const [editing, setEditing] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [resolved, setResolved] = useState<Record<string, ResolvedSet>>({});

  const client = useQueryClient();
  const lookups = useRef(
    new Map<string, { key: string; set: Promise<ResolvedSet | null> }>(),
  );

  useEffect(() => {
    let cancelled = false;
    const known = lookups.current;
    const live = new Set(sets.map((set) => set.id));
    for (const id of known.keys()) if (!live.has(id)) known.delete(id);
    if (sets.length === 0) {
      setResolved({});
      return;
    }
    const cachedVersions = (projectId: string, itemId: string) =>
      client.fetchQuery(
        childrenQueryOptions({ kind: 'item', id: itemId, projectId }),
      );
    void Promise.all(
      sets.map(async (set) => {
        const key = `${set.version}:${set.updatedAt}`;
        let entry = known.get(set.id);
        if (entry?.key !== key) {
          entry = {
            key,
            set: resolveModelSet(set.data, cachedVersions).catch(() => null),
          };
          known.set(set.id, entry);
        }
        const out = await entry.set;
        return out ? ([set.id, out] as const) : null;
      }),
    ).then((entries) => {
      if (cancelled) return;
      const next: Record<string, ResolvedSet> = {};
      for (const entry of entries) {
        if (entry) next[entry[0]] = entry[1];
      }
      setResolved(next);
    });
    return () => {
      cancelled = true;
    };
  }, [sets, client]);

  const resolvedOf = async (set: ModelSetItem): Promise<ResolvedSet> =>
    resolved[set.id] ?? resolveModelSet(set.data, readVersions);

  const openSet = async (set: ModelSetItem, together: boolean) => {
    const task = startTask({ label: t('modelSets.opening') });
    try {
      const out = await resolveModelSet(set.data, readVersions);
      if (out.models.length === 0) {
        task.fail(t('modelSets.noModels'));
        return;
      }
      const preview = openers.preview(
        out.models,
        together ? 'together' : 'tabs',
        { partial: true },
      );
      if (preview.blocked) {
        task.fail(preview.notice ?? t('modelSets.openFailed'));
        return;
      }
      if (out.failed.length > 0) {
        task.warn(
          t('modelSets.latestUnreadable', { names: out.failed.join(', ') }),
        );
      } else {
        task.finish(t('modelSets.opened', { count: preview.admitted }));
      }
      if (out.stale.length > 0) {
        notify(t('modelSets.staleHint', { count: out.stale.length }));
      }
      const options = { partial: true };
      if (together) openers.openTogether(out.models, options);
      else openers.openTabs(out.models, options);
    } catch (error) {
      task.fail(error);
    }
  };

  const copyLink = async (set: ModelSetItem) => {
    const out = await resolvedOf(set);
    const href = setLink(out.models);
    if (!href) {
      notify(t('modelSets.linkFailed'), { tone: 'error' });
      return;
    }
    if (await writeClipboard(href)) {
      notify(t('modelSets.linkCopied'), { detail: href });
    } else {
      notify(t('modelSets.copyFailed'), { tone: 'error', detail: href });
    }
  };

  const updateToLatest = async (set: ModelSetItem) => {
    const members = await Promise.all(
      set.data.members.map(async (member) => {
        if (!member.projectId || !member.itemId) return member;
        try {
          const versions = await readVersions(member.projectId, member.itemId);
          const latest = pickLatest(
            versions.filter((node) => openableUrn(node) !== null),
          );
          if (!latest?.urn) return member;
          const next: ModelSetMember = { ...member, urn: latest.urn };
          const tag = versionTag(latest.name);
          if (tag) next.v = tag;
          else delete next.v;
          return next;
        } catch {
          return member;
        }
      }),
    );
    const saved = MODEL_SETS.save(set.name, { ...set.data, members }, set.id);
    notify(
      saved
        ? t('modelSets.updated', { name: set.name })
        : t('modelSets.updateFailed'),
      { tone: saved ? 'success' : 'error' },
    );
  };

  const entries = (set: ModelSetItem, index: number): MenuEntry[] => {
    const count = set.data.members.length;
    const together = openers.preview(
      set.data.members.map((member) => ({ urn: member.urn, context: {} })),
      'together',
    );
    const tooManyCombined = count > MAX_COMBINED_MODELS;
    return [
      {
        id: 'open-tabs',
        label: t('modelSets.openAsTabs'),
        onSelect: () => void openSet(set, false),
      },
      {
        id: 'open-together',
        label: t('modelSets.openTogether'),
        disabled: together.blocked,
        description: together.blocked
          ? t('modelSets.combinedLimit', { count: MAX_COMBINED_MODELS })
          : undefined,
        onSelect: () => void openSet(set, true),
      },
      {
        id: 'copy-link',
        label: t('modelSets.copyLink'),
        disabled: tooManyCombined,
        description: tooManyCombined
          ? t('modelSets.linkLimit', { count: MAX_COMBINED_MODELS })
          : undefined,
        onSelect: () => void copyLink(set),
      },
      { kind: 'separator', id: 'set-edit' },
      {
        id: 'rename',
        label: t('common.rename'),
        onSelect: () => setEditing(set.id),
      },
      {
        id: 'move-up',
        label: t('common.moveUp'),
        disabled: index === 0,
        onSelect: () => MODEL_SETS.move(set.id, -1),
      },
      {
        id: 'move-down',
        label: t('common.moveDown'),
        disabled: index === sets.length - 1,
        onSelect: () => MODEL_SETS.move(set.id, 1),
      },
      {
        id: 'delete',
        label: t('common.delete'),
        onSelect: () => setConfirming(set.id),
      },
    ];
  };

  return (
    <section aria-label={t('modelSets.title')} className="docs-home__section">
      <h3 className="docs-home__heading">{t('modelSets.title')}</h3>
      {sets.length > 0 ? (
        <ul className="docs-home__list">
          {sets.map((set, index) => {
            const stale = resolved[set.id]?.stale.length ?? 0;
            return (
              <li key={set.id} className="docs-home__item">
                <div className="docs-home__row">
                  <button
                    type="button"
                    className="docs-home__set"
                    aria-label={t('modelSets.openAria', { name: set.name })}
                    onClick={() => void openSet(set, false)}
                  >
                    <span className="docs-home__set-name">{set.name}</span>
                    <span className="docs-home__set-meta">
                      {t('modelSets.models', {
                        count: set.data.members.length,
                      })}
                    </span>
                  </button>
                  <Menu
                    label={t('modelSets.actions', { name: set.name })}
                    title={t('modelSets.actions', { name: set.name })}
                    trigger={<Icon name="more" size={14} />}
                    triggerClassName="doc-tree__view"
                    items={() => entries(set, index)}
                  />
                </div>
                {editing === set.id ? (
                  <RenameField set={set} onDone={() => setEditing(null)} />
                ) : null}
                {stale > 0 ? (
                  <p className="docs-home__note">
                    {t('modelSets.stale', { count: stale })}
                    <Button onClick={() => void updateToLatest(set)}>
                      {t('modelSets.updateToLatest')}
                    </Button>
                  </p>
                ) : null}
                {confirming === set.id ? (
                  <p className="docs-home__note">
                    {t('modelSets.deleteConfirm', { name: set.name })}
                    <Button
                      aria-label={t('common.confirmDelete')}
                      onClick={() => {
                        MODEL_SETS.remove(set.id);
                        setConfirming(null);
                      }}
                    >
                      {t('common.delete')}
                    </Button>
                    <Button
                      aria-label={t('common.cancelDelete')}
                      onClick={() => setConfirming(null)}
                    >
                      {t('common.cancel')}
                    </Button>
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="docs-home__empty">{t('modelSets.empty')}</p>
      )}
    </section>
  );
}
