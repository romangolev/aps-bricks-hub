import { useEffect, useId, useRef, useState } from 'react';
import { Icon } from '../components/icons.js';
import { useT } from '../i18n/i18n.js';
import { Button } from '../ui/Button.js';
import { IconButton } from '../ui/IconButton.js';
import { List, ListItem } from '../ui/List.js';
import { Popover, PopoverPopup, PopoverTrigger } from '../ui/Popover.js';
import { Progress } from '../ui/Progress.js';
import { Spinner } from '../ui/Spinner.js';
import { NotificationHost } from './NotificationHost.js';
import {
  type NotificationStore,
  notifications as notificationsStore,
} from './notifications.js';
import type { Task, TaskStore } from './taskStore.js';
import { useTasks } from './useTasks.js';

const STATE_KEY = {
  running: 'tasks.state.running',
  done: 'tasks.state.done',
  warning: 'tasks.state.warning',
  failed: 'tasks.state.failed',
  cancelled: 'tasks.state.cancelled',
} as const;

function TaskRow({
  task,
  onCancel,
  onRetry,
  onDismiss,
}: {
  task: Task;
  onCancel: () => void;
  onRetry: () => void;
  onDismiss: () => void;
}) {
  const t = useT();
  const percent =
    task.progress === null ? null : Math.round(task.progress * 100);
  return (
    <ListItem className="task-row" data-state={task.state}>
      <div className="task-row__text">
        <span className="task-row__label" title={task.label}>
          {task.label}
        </span>
        <span className="task-row__detail">
          {task.detail
            ? t('tasks.stateDetail', {
                state: t(STATE_KEY[task.state]),
                detail: task.detail,
              })
            : t(STATE_KEY[task.state])}
        </span>
        {task.state === 'running' ? (
          <Progress
            label={t('tasks.progress', { label: task.label })}
            value={percent}
          />
        ) : null}
      </div>
      {task.state === 'running' && task.cancellable ? (
        <Button size="small" onClick={onCancel}>
          {t('tasks.cancel')}
        </Button>
      ) : null}
      {task.state === 'failed' && task.retryable ? (
        <Button size="small" onClick={onRetry}>
          {t('tasks.retry')}
        </Button>
      ) : null}
      {task.state !== 'running' ? (
        <IconButton
          className="task-row__dismiss"
          label={t('tasks.dismissNamed', { label: task.label })}
          onClick={onDismiss}
        >
          <Icon name="close" size={14} />
        </IconButton>
      ) : null}
    </ListItem>
  );
}

export function TaskCenter({
  store,
  notifications: notificationStore = notificationsStore,
}: {
  store?: TaskStore;
  notifications?: NotificationStore;
}) {
  const t = useT();
  const center = useTasks(store);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const failed = center.tasks.some((task) => task.state === 'failed');
  const warned = center.tasks.some((task) => task.state === 'warning');

  useEffect(() => {
    if (center.tasks.length > 0) return;
    setOpen(false);
    if (!open || document.activeElement !== document.body) return;
    rootRef.current?.focus();
  }, [center.tasks.length, open]);

  useEffect(() => {
    if (center.announcement) notificationStore.announce(center.announcement);
  }, [center.announcement, notificationStore]);

  const finished = center.tasks.filter((task) => task.state !== 'running');
  const shown = [...center.tasks].reverse();

  return (
    <div className="task-center" ref={rootRef} tabIndex={-1}>
      <NotificationHost store={notificationStore} />
      <Popover open={open} onOpenChange={(next) => setOpen(next)}>
        {center.tasks.length > 0 ? (
          <PopoverTrigger
            render={
              <IconButton
                className="task-center__trigger"
                label={
                  center.running > 0
                    ? t('tasks.triggerRunning', { count: center.running })
                    : t('tasks.title')
                }
                data-failed={failed}
                data-warning={warned && !failed}
              />
            }
          >
            {center.running > 0 ? (
              <Spinner size={18} />
            ) : (
              <Icon name={failed || warned ? 'alert' : 'check'} size={18} />
            )}
            {center.running > 0 ? (
              <span className="task-center__count" aria-hidden="true">
                {center.running}
              </span>
            ) : null}
          </PopoverTrigger>
        ) : null}
        <PopoverPopup className="task-center__popover">
          <section id={listId} aria-label={t('tasks.title')}>
            <List className="task-center__list">
              {shown.map((task) => (
                <TaskRow
                  key={task.id}
                  task={task}
                  onCancel={() => center.cancel(task.id)}
                  onRetry={() => center.retry(task.id)}
                  onDismiss={() => center.dismiss(task.id)}
                />
              ))}
            </List>
            {finished.length > 0 ? (
              <Button size="small" onClick={center.clearFinished}>
                {t('tasks.clearFinished')}
              </Button>
            ) : null}
          </section>
        </PopoverPopup>
      </Popover>
    </div>
  );
}
