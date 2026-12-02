import type { PickedModel } from '../../components/tree/treeState.js';
import { runIfcBatch } from '../../extensions/ifcBatch.js';
import { formatFixed } from '../../i18n/format.js';
import { translateNow } from '../../i18n/i18n.js';
import { readSettings } from '../../settings/settings.js';
import { startTask } from '../../tasks/taskStore.js';
import { IFC_SETTINGS } from './ifcSettings.js';

export const MAX_BATCH = 20;
export const CONFIRM_BATCH_ABOVE = 10;

let running = false;

function projectOf(models: readonly PickedModel[]): string | undefined {
  const names = new Set(models.map((model) => model.project));
  const [name] = names;
  return names.size === 1 ? name : undefined;
}

function summarize(done: number, total: number, failures: string): string {
  return translateNow('ifcBatch.summary', { done, total, failures });
}

export function exportPickedAsIfcBatch(
  models: readonly PickedModel[],
): boolean {
  if (models.length === 0) return false;
  if (running) {
    startTask({ label: translateNow('ifcBatch.taskLabel'), notify: true }).warn(
      translateNow('ifcBatch.alreadyRunning'),
    );
    return false;
  }
  if (models.length > MAX_BATCH) {
    startTask({ label: translateNow('ifcBatch.taskLabel'), notify: true }).warn(
      translateNow('ifcBatch.tooMany', { count: MAX_BATCH }),
    );
    return false;
  }
  if (
    models.length > CONFIRM_BATCH_ABOVE &&
    !window.confirm(translateNow('ifcBatch.confirm', { count: models.length }))
  ) {
    return false;
  }
  running = true;
  const controller = new AbortController();
  const total = models.length;
  const task = startTask({
    label: translateNow('ifcBatch.taskLabel'),
    notify: true,
    cancel: () => controller.abort(),
    retry: () => exportPickedAsIfcBatch(models),
  });
  runIfcBatch(
    models.map(({ urn, context }) => ({
      urn,
      file: context.file ?? '',
      version: context.v ?? '',
    })),
    {
      settings: IFC_SETTINGS.sanitize(IFC_SETTINGS.read()),
      project: projectOf(models),
      signal: controller.signal,
      onProgress: ({ index, name, phase, step }) =>
        task.progress(
          (index + step / 3) / total,
          translateNow('ifcBatch.progress', {
            index: index + 1,
            total,
            name,
            phase,
          }),
        ),
    },
  )
    .then((result) => {
      running = false;
      const failures = result.failed
        .map((failure) => `${failure.name} (${failure.reason})`)
        .join('; ');
      if (result.cancelled) {
        task.cancel();
        startTask({ label: translateNow('ifcBatch.cancelledLabel') }).warn(
          result.done.length
            ? translateNow('ifcBatch.downloaded', {
                done: result.done.length,
                total,
              })
            : translateNow('ifcBatch.nothingExported'),
        );
      } else if (result.done.length === 0) {
        task.fail(translateNow('ifcBatch.noFileExported', { failures }));
      } else if (result.failed.length > 0) {
        task.warn(summarize(result.done.length, total, failures));
      } else {
        const megabytes = formatFixed(
          result.bytes / 1024 / 1024,
          1,
          readSettings().language,
        );
        task.finish(
          translateNow('ifcBatch.finished', {
            count: result.done.length,
            mb: megabytes,
          }),
        );
      }
    })
    .catch((error: unknown) => {
      running = false;
      task.fail(error);
    });
  return true;
}
