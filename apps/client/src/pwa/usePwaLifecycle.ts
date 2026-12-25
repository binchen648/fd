import { useCallback, useEffect, useRef, useState } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt(): Promise<void>;
}

export type PwaUpdateCheckStatus =
  | 'idle'
  | 'checking'
  | 'up_to_date'
  | 'available'
  | 'error'
  | 'unsupported';

export interface PwaLifecycleState {
  canInstall: boolean;
  isStandalone: boolean;
  needRefresh: boolean;
  offlineReady: boolean;
  updateCheckStatus: PwaUpdateCheckStatus;
  promptInstall: () => Promise<void>;
  checkForUpdates: () => Promise<PwaUpdateCheckStatus>;
  applyUpdate: () => Promise<void>;
  dismissUpdate: () => void;
}

const TRANSIENT_STATUS_RESET_MS = 4000;
const INSTALLING_WAIT_TIMEOUT_MS = 6000;

function waitForInstallingWorker(worker: ServiceWorker): Promise<void> {
  if (worker.state === 'installed' || worker.state === 'activated' || worker.state === 'redundant') {
    return Promise.resolve();
  }
  return new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      worker.removeEventListener('statechange', onStateChange);
      resolve();
    };
    const onStateChange = () => {
      if (worker.state === 'installed' || worker.state === 'activated' || worker.state === 'redundant') {
        finish();
      }
    };
    const timer = window.setTimeout(finish, INSTALLING_WAIT_TIMEOUT_MS);
    worker.addEventListener('statechange', onStateChange);
  });
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  if (nav.standalone === true) return true;
  if (typeof window.matchMedia === 'function') {
    return window.matchMedia('(display-mode: standalone)').matches;
  }
  return false;
}

/**
 * Manages PWA install prompt (`beforeinstallprompt`) and safe Service Worker
 * updates (`registerType: 'prompt'`). Never forces a reload during live play.
 */
export function usePwaLifecycle(): PwaLifecycleState {
  const [isStandalone, setIsStandalone] = useState<boolean>(() => detectStandalone());
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [needRefresh, setNeedRefresh] = useState(false);
  const [offlineReady, setOfflineReady] = useState(false);
  const [updateCheckStatus, setUpdateCheckStatus] = useState<PwaUpdateCheckStatus>('idle');
  const updateSwRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const statusTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  const clearStatusTimer = useCallback(() => {
    if (statusTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(statusTimerRef.current);
      statusTimerRef.current = null;
    }
  }, []);

  const scheduleTransientStatus = useCallback(
    (status: Exclude<PwaUpdateCheckStatus, 'idle' | 'checking' | 'available'>) => {
      clearStatusTimer();
      setUpdateCheckStatus(status);
      if (typeof window !== 'undefined') {
        statusTimerRef.current = window.setTimeout(() => {
          statusTimerRef.current = null;
          if (mountedRef.current) {
            setUpdateCheckStatus((curr) => (curr === status ? 'idle' : curr));
          }
        }, TRANSIENT_STATUS_RESET_MS);
      }
    },
    [clearStatusTimer],
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearStatusTimer();
    };
  }, [clearStatusTimer]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      if (detectStandalone()) return;
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setDeferredPrompt(null);
      setIsStandalone(true);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onAppInstalled);

    let mediaQuery: MediaQueryList | null = null;
    const onDisplayModeChange = (event: MediaQueryListEvent) => {
      if (event.matches) {
        setIsStandalone(true);
        setDeferredPrompt(null);
      }
    };
    if (typeof window.matchMedia === 'function') {
      mediaQuery = window.matchMedia('(display-mode: standalone)');
      mediaQuery.addEventListener?.('change', onDisplayModeChange);
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
      mediaQuery?.removeEventListener?.('change', onDisplayModeChange);
    };
  }, []);

  useEffect(() => {
    if (!import.meta.env.PROD || typeof window === 'undefined' || !('serviceWorker' in navigator)) {
      return undefined;
    }
    let cancelled = false;
    void import('virtual:pwa-register')
      .then(({ registerSW }) => {
        if (cancelled) return;
        updateSwRef.current = registerSW({
          immediate: true,
          onRegisteredSW(_swUrl, registration) {
            if (!cancelled && registration) {
              registrationRef.current = registration;
            }
          },
          onNeedRefresh() {
            if (!cancelled) {
              clearStatusTimer();
              setNeedRefresh(true);
              setUpdateCheckStatus('available');
            }
          },
          onOfflineReady() {
            if (!cancelled) setOfflineReady(true);
          },
        });
      })
      .catch(() => {
        // Ignore SW registration failure in restricted environments
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const promptInstall = useCallback(async () => {
    if (!deferredPrompt) return;
    try {
      await deferredPrompt.prompt();
      await deferredPrompt.userChoice;
    } catch {
      // Ignore prompt errors; Chromium events are single-use
    } finally {
      setDeferredPrompt(null);
    }
  }, [deferredPrompt]);

  const checkForUpdates = useCallback(async (): Promise<PwaUpdateCheckStatus> => {
    if (needRefresh) {
      clearStatusTimer();
      setUpdateCheckStatus('available');
      return 'available';
    }
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
      scheduleTransientStatus('unsupported');
      return 'unsupported';
    }
    clearStatusTimer();
    setUpdateCheckStatus('checking');
    try {
      const registration =
        registrationRef.current ?? (await navigator.serviceWorker.getRegistration()) ?? null;
      if (!mountedRef.current) return 'idle';
      if (!registration) {
        scheduleTransientStatus('unsupported');
        return 'unsupported';
      }
      registrationRef.current = registration;
      await registration.update();
      if (!mountedRef.current) return 'idle';
      if (registration.installing) {
        await waitForInstallingWorker(registration.installing);
        if (!mountedRef.current) return 'idle';
      }
      if (registration.waiting) {
        clearStatusTimer();
        setNeedRefresh(true);
        setUpdateCheckStatus('available');
        return 'available';
      }
      scheduleTransientStatus('up_to_date');
      return 'up_to_date';
    } catch {
      if (!mountedRef.current) return 'idle';
      scheduleTransientStatus('error');
      return 'error';
    }
  }, [clearStatusTimer, needRefresh, scheduleTransientStatus]);

  const applyUpdate = useCallback(async () => {
    clearStatusTimer();
    setNeedRefresh(false);
    setUpdateCheckStatus('idle');
    const fn = updateSwRef.current;
    if (fn) {
      await fn(true);
      return;
    }
    const waiting = registrationRef.current?.waiting;
    if (waiting) {
      waiting.postMessage({ type: 'SKIP_WAITING' });
    }
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  }, [clearStatusTimer]);

  const dismissUpdate = useCallback(() => {
    clearStatusTimer();
    setNeedRefresh(false);
    setUpdateCheckStatus('idle');
  }, [clearStatusTimer]);

  return {
    canInstall: Boolean(deferredPrompt && !isStandalone),
    isStandalone,
    needRefresh,
    offlineReady,
    updateCheckStatus,
    promptInstall,
    checkForUpdates,
    applyUpdate,
    dismissUpdate,
  };
}
