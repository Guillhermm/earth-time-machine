// Vercel Web Analytics counts page views without cookies. The script exists only on the deployed site, so a local copy skips it.
export const LOCAL = ['localhost', '127.0.0.1', '[::1]'];

export const startAnalytics = (doc = document, host = location.hostname) => {
  if (LOCAL.includes(host) || doc.querySelector('script[data-analytics]')) return false;
  const script = doc.createElement('script');
  script.src = '/_vercel/insights/script.js';
  script.defer = true;
  script.dataset.analytics = '';
  doc.head.append(script);
  return true;
};
