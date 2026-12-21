export const startOffline = (nav = navigator) => nav.serviceWorker?.register('/sw.js').catch((error) => console.warn('Offline copy unavailable:', error));
