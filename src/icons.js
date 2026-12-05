// Rounded, heavy stamps with filled details that read at button size.
const ICONS = {
  sausage: '<path fill="var(--hot, #f06a2b)" d="M4 18a4.6 4.6 0 0 1 .6-6.5l7.1-5.9a4.6 4.6 0 0 1 5.9 7.1l-7.1 5.9A4.6 4.6 0 0 1 4 18Z"/><path d="m4 18-1.5 2m15.2-13.7 2-1.2m.4 6.9c2-.9.3-2.3 1.8-3.1"/><path stroke="var(--recess, #211713)" d="m7 14.3 2.4 2.9m.6-5.4 2.4 2.9m.6-5.4 2.4 2.9"/>',
  daily: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7.5 3v4m9-4v4M3 10h18"/><path stroke="none" fill="var(--accent, currentColor)" d="M12.4 11.4c.2 2.6 3 3.2 3 5.2a3.4 3.4 0 1 1-6.8 0c0-1.2.7-2.3 1.7-3 .1.8.5 1.2.8 1.4.9-1 1.3-2.2 1.3-3.6Z"/>',
  grill: '<path d="M10 4h4m-2 0v2M3 12a9.2 6 0 0 1 18 0H3Zm1 0a8 6 0 0 0 16 0m-11 5.5L7 22m8-4.5 2 4.5m-9-2h8"/><path stroke="var(--hot, currentColor)" d="M8 9.5c.8-.6 1.6-.9 2.4-1"/>',
  hint: '<path fill="currentColor" stroke="none" d="M13.1 2c.4 3.5 2.1 4.6 3 7 .9-.5 1.3-1.3 1.4-2.4C20 9.4 21 12 20.3 15.4A8.5 8.5 0 0 1 3.5 14c0-3.1 1.8-5.5 4.2-7.3-.1 1.5.3 2.5 1.1 3.2 2.2-2.1 3.5-4.8 4.3-7.9Z"/><path fill="var(--recess, #211713)" stroke="none" d="M12.6 12.6c.6 2 2.8 3 2.8 5a3.4 3.4 0 0 1-6.8 0c0-1.3.8-2.4 1.7-3.3 0 1 .4 1.4.7 1.6.8-.8 1.3-1.9 1.6-3.3Z"/>',
  help: '<rect x="3" y="3" width="18" height="18" rx="6"/><path d="M9.3 9a2.8 2.8 0 0 1 5.4 1c0 1.8-2.7 2-2.7 3.8"/><circle cx="12" cy="17" r="1.1" fill="currentColor" stroke="none"/>',
  theme: '<path d="M10 15a4.5 4.5 0 1 1 5-5M10 2v1m-6 1 1 1M2 10h1m1 6 1-1M16 4l-1 1"/><path stroke="var(--accent, currentColor)" d="M16 11v11m-4.8-8.3 9.6 5.6m0-5.6-9.6 5.6"/>',
  soundOn: '<path fill="currentColor" stroke="none" d="M11.5 3.8 6 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h3l5.5 4.2A1 1 0 0 0 13 19.4V4.6a1 1 0 0 0-1.5-.8Z"/><path d="M16 9a4.3 4.3 0 0 1 0 6m2.6-9a8.5 8.5 0 0 1 0 12"/>',
  soundOff: '<path fill="currentColor" stroke="none" d="M11.5 3.8 6 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h3l5.5 4.2A1 1 0 0 0 13 19.4V4.6a1 1 0 0 0-1.5-.8Z"/><path d="m16 9 5.5 6m0-6L16 15"/>',
  rotate: '<path d="M3 14a9 9 0 0 1 16-6l1.5 2.5m0-5v5h-5"/><path stroke="var(--accent, currentColor)" d="m12 10 8 6-8 5-8-5 8-6Z"/>',
  undo: '<path stroke-width="2.4" d="m8 5-5 5 5 5m-5-5h11a5 5 0 0 1 0 10h-3"/>',
  reset: '<path stroke-width="2.4" d="M3.5 5v5h5m-5 0a8.5 8.5 0 1 1 1.8 8"/>',
  next: '<path stroke-width="2.4" d="M3.5 12h15m-6-6 6 6-6 6m8.5-12v12"/>',
  share: '<path d="M5 12v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7M12 15V3m-4 4 4-4 4 4"/>',
  close: '<path stroke-width="2.5" d="m6 6 12 12m0-12L6 18"/>',
  arrowUp: '<path stroke-width="3" d="m5.5 14.5 6.5-6 6.5 6"/>',
  arrowDown: '<path stroke-width="3" d="m5.5 9.5 6.5 6 6.5-6"/>',
  arrowLeft: '<path stroke-width="3" d="m14.5 5.5-6 6.5 6 6.5"/>',
  arrowRight: '<path stroke-width="3" d="m9.5 5.5 6 6.5-6 6.5"/>',
  trophy: '<path d="M7 4h10v5a5 5 0 0 1-10 0V4Zm0 2H3v2a4 4 0 0 0 4 4m10-6h4v2a4 4 0 0 1-4 4m-5 2v4m-4 2h8"/><path fill="var(--hot, currentColor)" stroke="none" d="m12 5.5 1 2 2.2.3-1.6 1.6.4 2.1-2-1-2 1 .4-2.1L8.8 7.8l2.2-.3Z"/>',
};

export function icon(name) {
  if (!Object.hasOwn(ICONS, name)) return '';
  return `<svg class="hud-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`;
}

export function hydrateIcons(root = document) {
  for (const el of root.querySelectorAll('[data-icon]')) {
    const markup = icon(el.dataset.icon);
    if (markup) el.innerHTML = markup;
  }
}
