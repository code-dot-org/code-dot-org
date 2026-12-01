const STUDIO_BASE_PATH = '/frontend-studio/';

async function registerServiceWorker(): Promise<void> {
  if (
    !('serviceWorker' in navigator) ||
    !import.meta.env.PROD ||
    !window.location.pathname.startsWith(STUDIO_BASE_PATH)
  ) {
    return;
  }

  try {
    await navigator.serviceWorker.register(`${STUDIO_BASE_PATH}sw.js`, {
      scope: STUDIO_BASE_PATH,
      updateViaCache: 'none',
    });
  } catch (error) {
    console.warn('Studio offline support could not start.', error);
  }
}

export function registerStudioServiceWorkerOnLoad(): void {
  if (document.readyState === 'complete') {
    void registerServiceWorker();
  } else {
    window.addEventListener('load', () => void registerServiceWorker(), {
      once: true,
    });
  }
}
