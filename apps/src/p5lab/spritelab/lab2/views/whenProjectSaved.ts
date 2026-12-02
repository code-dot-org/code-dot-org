import ProjectManager from '@cdo/apps/lab2/projects/ProjectManager';

/**
 * Resolves once the project manager reports that the server holds the
 * project's latest sources, or after `timeoutMs` if that does not happen,
 * as when a save fails. Resolves at once without a manager.
 */
export default function whenProjectSaved(
  manager: ProjectManager | null | undefined,
  timeoutMs: number
): Promise<void> {
  return new Promise(resolve => {
    if (!manager) {
      resolve();
      return;
    }
    const settled = manager.getSettledSources();
    if (settled && !settled.waiting) {
      resolve();
      return;
    }
    const timer = window.setTimeout(resolve, timeoutMs);
    manager.addSourcesSettledListener(latest => {
      if (!latest.waiting) {
        window.clearTimeout(timer);
        resolve();
      }
    });
  });
}
