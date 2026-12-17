// State renderers: skeleton / empty / error for every panel.
export function renderSkeleton(container, opts) {
  opts = opts || {};
  const n = (opts.lines || 3);
  let html = '<div class="state-skeleton" aria-busy="true" aria-live="polite">';
  for (let i = 0; i < n; i++) {
    html += '<div class="skel-line" style="width:' + (i === n - 1 ? '60%' : '100%') + '"></div>';
  }
  html += '</div>';
  if (typeof container === 'string') {
    const el = document.querySelector(container);
    if (el) el.innerHTML = html;
  } else if (container) {
    container.innerHTML = html;
  }
  return html;
}

export function renderEmpty(container, opts) {
  opts = opts || {};
  const icon = opts.icon || '∅';
  const message = opts.message || 'No data yet.';
  const action = opts.action ? '<a class="state-action" href="' + opts.action.href + '">' + (opts.action.label || 'Retry') + '</a>' : '';
  const html = '<div class="state-empty"><div class="state-icon">' + icon + '</div><p class="state-msg">' + message + '</p>' + action + '</div>';
  if (typeof container === 'string') {
    const el = document.querySelector(container);
    if (el) el.innerHTML = html;
  } else if (container) {
    container.innerHTML = html;
  }
  return html;
}
