// charts.js — dependency-free SVG charts.
//
// Deliberately no charting library: this app must work offline from a service
// worker cache, so every byte is local. Colors come from CSS custom properties
// so light/dark theming is handled in one place (see css/styles.css).

const NS = 'http://www.w3.org/2000/svg';

function el(name, attrs = {}) {
  const node = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
}

/** Rect with only the two "data end" corners rounded, anchored to the baseline. */
function barPath(x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h);
  return `M${x},${y + h}` +
    `V${y + radius}` +
    `A${radius},${radius} 0 0 1 ${x + radius},${y}` +
    `H${x + w - radius}` +
    `A${radius},${radius} 0 0 1 ${x + w},${y + radius}` +
    `V${y + h}Z`;
}

// A fine-grained step ladder matters here: a coarse 1/2/5/10 ladder rounds a
// 2600 kcal axis up to 5000 and squashes every bar into the bottom half.
const STEPS = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];

function niceMax(value) {
  if (value <= 0) return 1;
  const mag = Math.pow(10, Math.floor(Math.log10(value)));
  const norm = value / mag;
  return (STEPS.find((s) => norm <= s) ?? 10) * mag;
}

function tooltipFor(container) {
  let tip = container.querySelector('.chart-tip');
  if (!tip) {
    tip = document.createElement('div');
    tip.className = 'chart-tip';
    tip.hidden = true;
    container.appendChild(tip);
  }
  return tip;
}

function showTip(container, tip, x, y, html) {
  tip.innerHTML = html;
  tip.hidden = false;
  const box = container.getBoundingClientRect();
  const tw = tip.offsetWidth;
  // Keep the tooltip inside the chart box rather than letting it overflow.
  const left = Math.max(4, Math.min(box.width - tw - 4, x - tw / 2));
  tip.style.left = `${left}px`;
  tip.style.top = `${Math.max(4, y - tip.offsetHeight - 10)}px`;
}

function emptyState(container, message) {
  container.innerHTML = `<p class="chart-empty">${message}</p>`;
}

/** Re-render on container resize so charts stay crisp on rotation / split view. */
function responsive(container, draw) {
  draw();
  if (container._ro) container._ro.disconnect();
  const ro = new ResizeObserver(() => draw());
  ro.observe(container);
  container._ro = ro;
}

// ---------------------------------------------------------------------------
// Vertical bar chart — magnitude over discrete buckets (weekly volume, kcal).
// ---------------------------------------------------------------------------
export function barChart(container, opts) {
  const {
    data = [],
    color = 'var(--series-1)',
    format = (v) => String(Math.round(v)),
    target = null,          // optional horizontal reference line
    targetLabel = '目標',
    emptyMessage = '尚無資料',
  } = opts;

  if (!data.length) return emptyState(container, emptyMessage);

  responsive(container, () => {
    const tip = tooltipFor(container);
    container.querySelectorAll('svg').forEach((s) => s.remove());

    const W = Math.max(240, container.clientWidth);
    const H = 200;
    const pad = { top: 18, right: 8, bottom: 26, left: 44 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;

    const rawMax = Math.max(...data.map((d) => d.value), target || 0);
    const max = niceMax(rawMax * 1.05);
    const yOf = (v) => pad.top + plotH - (v / max) * plotH;

    const svg = el('svg', {
      viewBox: `0 0 ${W} ${H}`, width: '100%', height: H, role: 'img',
    });

    // Gridlines + y ticks (recessive).
    for (const frac of [0, 0.5, 1]) {
      const v = max * frac;
      const y = yOf(v);
      svg.appendChild(el('line', {
        x1: pad.left, x2: W - pad.right, y1: y, y2: y,
        stroke: frac === 0 ? 'var(--axis)' : 'var(--grid)', 'stroke-width': 1,
      }));
      const t = el('text', {
        x: pad.left - 8, y: y + 4, 'text-anchor': 'end', class: 'axis-label',
      });
      t.textContent = format(v);
      svg.appendChild(t);
    }

    const slot = plotW / data.length;
    const barW = Math.max(6, Math.min(44, slot - 2)); // 2px surface gap between bars

    data.forEach((d, i) => {
      const x = pad.left + i * slot + (slot - barW) / 2;
      const h = Math.max(0, (d.value / max) * plotH);
      if (h > 0.5) {
        const p = el('path', { d: barPath(x, yOf(d.value), barW, h, 4), fill: d.color || color });
        svg.appendChild(p);
      }

      // Hit target wider than the mark, per interaction guidance.
      const hit = el('rect', {
        x: pad.left + i * slot, y: pad.top, width: slot, height: plotH,
        fill: 'transparent', style: 'cursor:pointer',
      });
      hit.addEventListener('pointerenter', (ev) => {
        const box = container.getBoundingClientRect();
        showTip(container, tip, ev.clientX - box.left, yOf(d.value),
          `<strong>${d.label}</strong><br>${format(d.value)}`);
      });
      hit.addEventListener('pointerleave', () => { tip.hidden = true; });
      svg.appendChild(hit);

      const lbl = el('text', {
        x: pad.left + i * slot + slot / 2, y: H - 8,
        'text-anchor': 'middle', class: 'axis-label',
      });
      lbl.textContent = d.label;
      svg.appendChild(lbl);
    });

    if (target !== null && target > 0) {
      const y = yOf(target);
      svg.appendChild(el('line', {
        x1: pad.left, x2: W - pad.right, y1: y, y2: y,
        stroke: 'var(--series-2)', 'stroke-width': 2, 'stroke-dasharray': '5 4',
      }));
      const t = el('text', { x: W - pad.right, y: y - 6, 'text-anchor': 'end', class: 'axis-label strong' });
      t.textContent = `${targetLabel} ${format(target)}`;
      svg.appendChild(t);
    }

    container.appendChild(svg);
  });
}

// ---------------------------------------------------------------------------
// Line chart — change over time (e1RM progression, bodyweight).
// ---------------------------------------------------------------------------
export function lineChart(container, opts) {
  const {
    data = [],
    color = 'var(--series-1)',
    format = (v) => String(Math.round(v * 10) / 10),
    unit = '',
    emptyMessage = '尚無資料',
  } = opts;

  if (data.length < 1) return emptyState(container, emptyMessage);

  responsive(container, () => {
    const tip = tooltipFor(container);
    container.querySelectorAll('svg').forEach((s) => s.remove());

    const W = Math.max(240, container.clientWidth);
    const H = 200;
    const pad = { top: 20, right: 14, bottom: 26, left: 48 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;

    const values = data.map((d) => d.value);
    let lo = Math.min(...values);
    let hi = Math.max(...values);
    if (hi === lo) { hi = lo + 1; lo = Math.max(0, lo - 1); }
    const span = hi - lo;
    lo = Math.max(0, lo - span * 0.15);
    hi = hi + span * 0.15;

    const xOf = (i) => data.length === 1
      ? pad.left + plotW / 2
      : pad.left + (i / (data.length - 1)) * plotW;
    const yOf = (v) => pad.top + plotH - ((v - lo) / (hi - lo)) * plotH;

    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, width: '100%', height: H, role: 'img' });

    for (const frac of [0, 0.5, 1]) {
      const v = lo + (hi - lo) * frac;
      const y = yOf(v);
      svg.appendChild(el('line', {
        x1: pad.left, x2: W - pad.right, y1: y, y2: y,
        stroke: frac === 0 ? 'var(--axis)' : 'var(--grid)', 'stroke-width': 1,
      }));
      const t = el('text', { x: pad.left - 8, y: y + 4, 'text-anchor': 'end', class: 'axis-label' });
      t.textContent = format(v);
      svg.appendChild(t);
    }

    if (data.length > 1) {
      const d = data.map((p, i) => `${i === 0 ? 'M' : 'L'}${xOf(i)},${yOf(p.value)}`).join(' ');
      svg.appendChild(el('path', {
        d, fill: 'none', stroke: color, 'stroke-width': 2,
        'stroke-linecap': 'round', 'stroke-linejoin': 'round',
      }));
    }

    // 2px surface ring keeps markers legible where the line crosses itself.
    data.forEach((p, i) => {
      svg.appendChild(el('circle', {
        cx: xOf(i), cy: yOf(p.value), r: 4.5,
        fill: color, stroke: 'var(--surface-1)', 'stroke-width': 2,
      }));
    });

    // Crosshair + tooltip across the whole plot.
    const cross = el('line', {
      y1: pad.top, y2: pad.top + plotH, stroke: 'var(--axis)', 'stroke-width': 1, opacity: 0,
    });
    svg.appendChild(cross);
    const overlay = el('rect', {
      x: pad.left, y: pad.top, width: plotW, height: plotH, fill: 'transparent',
    });
    overlay.addEventListener('pointermove', (ev) => {
      const box = container.getBoundingClientRect();
      const rel = ((ev.clientX - box.left) - pad.left) / plotW;
      const i = Math.max(0, Math.min(data.length - 1, Math.round(rel * (data.length - 1))));
      const p = data[i];
      cross.setAttribute('x1', xOf(i));
      cross.setAttribute('x2', xOf(i));
      cross.setAttribute('opacity', 0.5);
      showTip(container, tip, xOf(i), yOf(p.value),
        `<strong>${p.label || p.date}</strong><br>${format(p.value)}${unit}`);
    });
    overlay.addEventListener('pointerleave', () => {
      cross.setAttribute('opacity', 0);
      tip.hidden = true;
    });
    svg.appendChild(overlay);

    // First and last x labels only — a label on every point is noise.
    const firstLbl = el('text', { x: pad.left, y: H - 8, 'text-anchor': 'start', class: 'axis-label' });
    firstLbl.textContent = (data[0].label || data[0].date || '').slice(5);
    svg.appendChild(firstLbl);
    if (data.length > 1) {
      const last = data[data.length - 1];
      const lastLbl = el('text', { x: W - pad.right, y: H - 8, 'text-anchor': 'end', class: 'axis-label' });
      lastLbl.textContent = (last.label || last.date || '').slice(5);
      svg.appendChild(lastLbl);
    }

    container.appendChild(svg);
  });
}

// ---------------------------------------------------------------------------
// Macro split — horizontal stacked bar with direct labels on every segment.
// Direct labels are required here: aqua sits below 3:1 on the light surface,
// so identity must not rest on color alone.
// ---------------------------------------------------------------------------
export function macroBar(container, { protein = 0, carb = 0, fat = 0 }) {
  const kcal = protein * 4 + carb * 4 + fat * 9;
  if (kcal <= 0) return emptyState(container, '今天還沒有記錄飲食');

  const parts = [
    { key: '蛋白質', grams: protein, kcal: protein * 4, color: 'var(--series-1)' },
    { key: '碳水', grams: carb, kcal: carb * 4, color: 'var(--series-2)' },
    { key: '脂肪', grams: fat, kcal: fat * 9, color: 'var(--series-3)' },
  ];

  container.innerHTML = `
    <div class="macro-bar" role="img" aria-label="三大營養素熱量佔比">
      ${parts.map((p) => `
        <span class="macro-seg" style="flex:${Math.max(p.kcal, 0.001)};background:${p.color}"></span>
      `).join('')}
    </div>
    <ul class="macro-legend">
      ${parts.map((p) => `
        <li><span class="swatch" style="background:${p.color}"></span>
          <span class="macro-name">${p.key}</span>
          <span class="macro-val">${Math.round(p.grams)} g · ${Math.round((p.kcal / kcal) * 100)}%</span>
        </li>
      `).join('')}
    </ul>`;
}
