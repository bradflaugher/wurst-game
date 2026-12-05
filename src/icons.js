// Fine-line stamps for the enamel controls and scorecards.
const ICONS = {
  sausage: '<path d="m4.7 15-2.1.2 1.3 2.3 1.6-1.2m13-8.9 1.3-1.9 1.5 2.2-2.2.9M5.1 16.3c1.2 2.3 4.2 3 6.4 1.7l5.6-3.6a4.5 4.5 0 0 0-4.8-7.6l-5.8 3.6a4.5 4.5 0 0 0-1.4 5.9Z"/><path d="m8.1 11.8 1.5 2.5m1.5-4.3 1.5 2.5m1.5-4.3 1.5 2.5"/>',
  daily: '<rect x="4" y="5.5" width="16" height="15" rx="1"/><path d="M8 3.5v4m8-4v4M4 10h16m-8 2.5 2.1 2.1-2.1 2.1-2.1-2.1Z"/>',
  levels: '<path d="M4.5 10h15l-1.2 3a6.8 6.8 0 0 1-12.6 0Zm5 7-3 3.5m8-3.5 3 3.5M8.5 6.8c1.8-1.2-1-2 .6-3.3m3 3.3c1.8-1.2-1-2 .6-3.3m3 3.3c1.8-1.2-1-2 .6-3.3"/>',
  hint: '<path d="M8.5 17h7m-6 3h5m-4.8-3.2c0-2.8-3-3.1-3-6.6a5.3 5.3 0 0 1 10.6 0c0 3.5-3 3.8-3 6.6M12 2v1m7.4 2.3 1-.9M3.6 4.4l1 .9"/>',
  help: '<circle cx="12" cy="12" r="8.7"/><path d="M9.5 9.3a2.5 2.5 0 0 1 5 .3c0 1.8-2.5 2-2.5 4"/><circle cx="12" cy="16.8" r=".8" fill="currentColor" stroke="none"/>',
  theme: '<path d="M4 16.5h16M8 20h8m-8-6a4 4 0 1 1 8 0M12 3v2m-5.8.5 1.2 1.6m10.4-1.6-1.2 1.6M3.5 11l1.7.5m13.6 0 1.7-.5"/>',
  soundOn: '<path d="m11 5-5 4H3.5v6H6l5 4V5Zm4.5 3.5a5 5 0 0 1 0 7m3-10a9 9 0 0 1 0 13"/>',
  soundOff: '<path d="m11 5-5 4H3.5v6H6l5 4V5Zm4.5 4 6 6m0-6-6 6"/>',
  rotate: '<path d="M19.2 8.7a8 8 0 1 0 .6 5.2M20 4v5h-5"/><path d="m12 8.5 3.5 3.5-3.5 3.5-3.5-3.5Z"/>',
  undo: '<path d="m9 13-4-4 4-4M5 9h9a5 5 0 0 1 0 10h-2"/>',
  reset: '<path d="M4 8a8.2 8.2 0 1 1-.2 7M4 3.5V8h4.5"/>',
  next: '<path d="M4.5 12h14m-5-5 5 5-5 5"/>',
  share: '<path d="M8 10.5 16 6m-8 7.5 8 4.5"/><circle cx="6" cy="12" r="2.4"/><circle cx="18" cy="5" r="2.4"/><circle cx="18" cy="19" r="2.4"/>',
  close: '<path d="m6.5 6.5 11 11m0-11-11 11"/>',
  arrowUp: '<path d="m6 14 6-6 6 6"/>',
  arrowDown: '<path d="m6 10 6 6 6-6"/>',
  arrowLeft: '<path d="m14 6-6 6 6 6"/>',
  arrowRight: '<path d="m10 6 6 6-6 6"/>',
  trophy: '<path d="M7.5 5h9v5.1a4.5 4.5 0 0 1-9 0V5Zm0 1.5H4v1.4a3 3 0 0 0 3.5 3m9-4.4H20v1.4a3 3 0 0 1-3.5 3M12 15v4m-3.2.5h6.4"/>',
};

export function icon(name) {
  if (!Object.hasOwn(ICONS, name)) return '';
  return `<svg class="hud-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`;
}

export function hydrateIcons(root = document) {
  for (const el of root.querySelectorAll('[data-icon]')) {
    const markup = icon(el.dataset.icon);
    if (markup) el.innerHTML = markup;
  }
}
