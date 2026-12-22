import { FONT_FAMILY_BOLD } from 'const';

export const loadShowData = () =>
  import('./ShowData').then(({ ShowData }) => ({ default: ShowData }));
export const loadTimeline = () =>
  import('./Timeline').then(({ Timeline }) => ({ default: Timeline }));

let started = false;

export function schedulePagePreload() {
  if (started) return;

  function preload() {
    started = true;
    // Keep speculative failures separate from React.lazy's own promises.
    void Promise.allSettled([
      loadShowData(),
      loadTimeline(),
      document.fonts?.load(`16px "${FONT_FAMILY_BOLD}"`),
    ]);
  }

  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(preload);
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(preload, 1000);
  return () => window.clearTimeout(id);
}
