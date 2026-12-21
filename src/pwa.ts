/**
 * PWA Actualité (phase 4) : enregistrement du service worker,
 * warm-up des données pour le hors ligne complet, invite d'installation
 * et signalement des mises à jour. La progression (IndexedDB) n'est
 * jamais touchée par une mise à jour du service worker.
 */

export interface PwaHooks {
  onUpdateAvailable: (apply: () => void) => void;
  onInstallAvailable: (install: () => Promise<boolean>) => void;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function isStandalone(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches
    || (navigator as { standalone?: boolean }).standalone === true;
}

export function registerPwa(hooks: PwaHooks): void {
  if (!import.meta.env.PROD) return;

  // Invite d'installation : capturée, proposée discrètement par l'app.
  let deferred: BeforeInstallPromptEvent | null = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as BeforeInstallPromptEvent;
    if (!isStandalone() && localStorage.getItem('actualite_install_dismissed') !== '1') {
      hooks.onInstallAvailable(async () => {
        if (!deferred) return false;
        await deferred.prompt();
        const choice = await deferred.userChoice;
        deferred = null;
        return choice.outcome === 'accepted';
      });
    }
  });

  if (!('serviceWorker' in navigator)) return;
  const start = () => {
    navigator.serviceWorker.register('/sw.js').then((reg) => {
      const warm = () => {
        const target = reg.active || navigator.serviceWorker.controller;
        target?.postMessage({ type: 'WARM_DATA' });
      };
      if (reg.active) warm();
      navigator.serviceWorker.addEventListener('controllerchange', warm);

      const notifyUpdate = (worker: ServiceWorker) => {
        hooks.onUpdateAvailable(() => {
          worker.postMessage({ type: 'SKIP_WAITING' });
          navigator.serviceWorker.addEventListener('controllerchange', () => {
            window.location.reload();
          }, { once: true });
        });
      };
      if (reg.waiting && navigator.serviceWorker.controller) notifyUpdate(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const worker = reg.installing;
        if (!worker) return;
        worker.addEventListener('statechange', () => {
          if (worker.state === 'installed' && navigator.serviceWorker.controller) {
            notifyUpdate(worker);
          }
        });
      });
      // Vérification de mise à jour à chaque retour dans l'app.
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') void reg.update().catch(() => {});
      });
    }).catch(() => { /* l'app reste utilisable sans service worker */ });
  };
  // L'effet React peut s'exécuter après l'événement load (ressources
  // locales très rapides) : ne pas dépendre uniquement de load.
  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start);
}
