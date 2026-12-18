import { api, esc, toast } from './app.js';

let activeDays = 30;

const renderTrafficChart = series => {
  const target = document.querySelector('#chart-traffic');
  if (!series || !series.length) {
    target.innerHTML = '<div class="ad-empty">Sem dados no período selecionado.</div>';
    return;
  }

  const width = 700;
  const height = 240;
  const padL = 38;
  const padR = 16;
  const padT = 18;
  const padB = 32;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;
  const maxVal = Math.max(4, ...series.flatMap(d => [d.views, d.whatsapp]));
  const niceMax = Math.ceil(maxVal / 4) * 4;
  const stepX = series.length > 1 ? innerW / (series.length - 1) : innerW;
  const labelEvery = series.length > 14 ? 5 : series.length > 7 ? 2 : 1;

  const gridLines = [0, 0.25, 0.5, 0.75, 1].map(ratio => {
    const y = padT + innerH - ratio * innerH;
    const val = Math.round(niceMax * ratio);
    return `<line x1="${padL}" y1="${y}" x2="${width - padR}" y2="${y}" stroke="#232320" stroke-width="1"/>
      <text x="${padL - 8}" y="${y + 4}" fill="#6f6c66" font-size="10" font-family="IBM Plex Mono, monospace" text-anchor="end">${val}</text>`;
  }).join('');

  const pointsViews = series.map((d, i) => [padL + i * stepX, padT + innerH - (d.views / niceMax) * innerH]);
  const pointsWa = series.map((d, i) => [padL + i * stepX, padT + innerH - (d.whatsapp / niceMax) * innerH]);

  const toLine = pts => pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const toArea = pts => `${toLine(pts)} L${pts[pts.length - 1][0].toFixed(1)},${padT + innerH} L${pts[0][0].toFixed(1)},${padT + innerH} Z`;

  const dotsAndLabels = series.map((day, idx) => {
    const [vx, vy] = pointsViews[idx];
    const [wx, wy] = pointsWa[idx];
    const showLabel = idx % labelEvery === 0 || idx === series.length - 1;
    const xLabel = showLabel
      ? `<text x="${vx.toFixed(1)}" y="${height - 10}" fill="#6f6c66" font-size="10" font-family="IBM Plex Mono, monospace" text-anchor="middle">${esc(day.label)}</text>`
      : '';
    return `<g>
      <title>${esc(day.label)} — ${day.views} acesso(s), ${day.whatsapp} solicitação(ões) WhatsApp</title>
      <circle cx="${vx.toFixed(1)}" cy="${vy.toFixed(1)}" r="${day.views ? 3 : 1.5}" fill="#f1efe9" opacity="${day.views ? 0.95 : 0.25}"/>
      <circle cx="${wx.toFixed(1)}" cy="${wy.toFixed(1)}" r="${day.whatsapp ? 3.2 : 1.5}" fill="#c83b31" opacity="${day.whatsapp ? 1 : 0.25}"/>
      ${xLabel}
    </g>`;
  }).join('');

  target.innerHTML = `<svg class="ad-chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Gráfico de acessos e solicitações por WhatsApp">
    <defs>
      <linearGradient id="adViewsGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#f1efe9" stop-opacity="0.24"/>
        <stop offset="100%" stop-color="#f1efe9" stop-opacity="0"/>
      </linearGradient>
      <linearGradient id="adWaGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#c83b31" stop-opacity="0.32"/>
        <stop offset="100%" stop-color="#c83b31" stop-opacity="0"/>
      </linearGradient>
    </defs>
    ${gridLines}
    <path d="${toArea(pointsViews)}" fill="url(#adViewsGrad)"/>
    <path d="${toLine(pointsViews)}" fill="none" stroke="#f1efe9" stroke-width="2" stroke-linejoin="round"/>
    <path d="${toArea(pointsWa)}" fill="url(#adWaGrad)"/>
    <path d="${toLine(pointsWa)}" fill="none" stroke="#c83b31" stroke-width="2" stroke-linejoin="round"/>
    ${dotsAndLabels}
  </svg>`;
};

const palette = ['#c83b31', '#f1efe9', '#9a968e', '#7d241d', '#5f5c56', '#3d3b37'];

const renderCategoriesDonut = (breakdown, totalItems) => {
  const target = document.querySelector('#chart-categories');
  if (!breakdown || !breakdown.length || !totalItems) {
    target.innerHTML = '<div class="ad-empty">Nenhuma peça cadastrada ainda.</div>';
    return;
  }

  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  const slices = breakdown.slice(0, 6).map((cat, idx) => {
    const frac = cat.count / totalItems;
    const len = frac * circumference;
    const color = palette[idx % palette.length];
    const circle = `<circle cx="75" cy="75" r="${radius}" fill="none" stroke="${color}" stroke-width="18" stroke-dasharray="${len.toFixed(2)} ${(circumference - len).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 75 75)"/>`;
    offset += len;
    return { circle, color, ...cat, pct: Math.round(frac * 100) };
  });

  const legend = slices.map(s => `
    <div class="ad-donut-row">
      <div class="ad-donut-row__name">
        <i class="ad-donut-row__dot" style="background:${s.color}"></i>
        <span title="${esc(s.name)}">${esc(s.name)}</span>
      </div>
      <strong>${s.count} (${s.pct}%)</strong>
    </div>`).join('');

  target.innerHTML = `<div class="ad-donut-wrap">
    <svg class="ad-donut-svg" viewBox="0 0 150 150" role="img" aria-label="Distribuição por categoria">
      <circle cx="75" cy="75" r="${radius}" fill="none" stroke="#1e1e1b" stroke-width="18"/>
      ${slices.map(s => s.circle).join('')}
      <text x="75" y="72" text-anchor="middle" fill="#f1efe9" font-size="22" font-weight="700" font-family="Inter, sans-serif">${totalItems}</text>
      <text x="75" y="88" text-anchor="middle" fill="#6f6c66" font-size="9" font-family="IBM Plex Mono, monospace" letter-spacing="1">PEÇAS</text>
    </svg>
    <div class="ad-donut-legend">${legend}</div>
  </div>`;
};

const actionLabels = {
  create: 'Criou',
  update: 'Editou',
  delete: 'Excluiu',
  upload: 'Enviou imagem',
  export: 'Exportou'
};

const entityLabels = {
  items: 'item',
  categories: 'categoria',
  media: 'mídia',
  csv: 'CSV',
  json: 'JSON'
};

const loadAdminIdentity = async () => {
  try {
    const me = await api('/api/auth/me', { cache: 'no-store' });
    if (me?.email) {
      document.querySelector('#admin-email').textContent = me.email;
      document.querySelector('#admin-avatar').textContent = me.email.slice(0, 2).toUpperCase();
    }
  } catch {
    location.href = '/admin/login.html';
  }
};

const loadStats = async days => {
  activeDays = days;
  document.querySelectorAll('[data-days]').forEach(btn => {
    btn.classList.toggle('active', Number(btn.dataset.days) === days);
  });

  try {
    const s = await api(`/api/admin/stats?days=${days}`, { cache: 'no-store' });
    document.querySelector('#analytics-banner').hidden = Boolean(s.analytics_enabled);
    document.querySelector('#traffic-sub').textContent = `Últimos ${s.days} dias · comparativo diário`;

    const pending = s.without_image + s.without_category;

    document.querySelector('#kpis').innerHTML = `
      <article class="ad-kpi">
        <div class="ad-kpi__top">
          <span class="ad-kpi__label">Peças no acervo</span>
          <span class="ad-kpi__icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/></svg></span>
        </div>
        <strong class="ad-kpi__value">${s.items}</strong>
        <div class="ad-kpi__foot">
          <span>${s.categories} categorias</span>
          <span class="ad-pill ad-pill--neutral">${s.featured} destaques</span>
        </div>
      </article>

      <article class="ad-kpi">
        <div class="ad-kpi__top">
          <span class="ad-kpi__label">Acessos (${s.days}d)</span>
          <span class="ad-kpi__icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg></span>
        </div>
        <strong class="ad-kpi__value">${s.analytics_enabled ? s.totals.views : '—'}</strong>
        <div class="ad-kpi__foot">
          <span>${s.analytics_enabled ? `${s.totals.item_views} em fichas` : 'SQL pendente'}</span>
          <span class="ad-pill ad-pill--ok">${s.analytics_enabled ? 'Ativo' : 'Inativo'}</span>
        </div>
      </article>

      <article class="ad-kpi">
        <div class="ad-kpi__top">
          <span class="ad-kpi__label">Solicitações WhatsApp</span>
          <span class="ad-kpi__icon ad-kpi__icon--crimson"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg></span>
        </div>
        <strong class="ad-kpi__value">${s.analytics_enabled ? s.totals.whatsapp_requests : '—'}</strong>
        <div class="ad-kpi__foot">
          <span>Conversão de atendimento</span>
          <span class="ad-pill ad-pill--crimson">${s.analytics_enabled ? `${s.totals.conversion_rate}%` : '—'}</span>
        </div>
      </article>

      <article class="ad-kpi">
        <div class="ad-kpi__top">
          <span class="ad-kpi__label">Pendências do acervo</span>
          <span class="ad-kpi__icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg></span>
        </div>
        <strong class="ad-kpi__value">${pending}</strong>
        <div class="ad-kpi__foot">
          <span>${s.without_image} sem foto · ${s.without_price} sob consulta</span>
          <span class="ad-pill ${pending ? 'ad-pill--warn' : 'ad-pill--ok'}">${pending ? 'Revisar' : 'Em dia'}</span>
        </div>
      </article>
    `;

    renderTrafficChart(s.series);
    renderCategoriesDonut(s.category_breakdown, s.items);

    const topEl = document.querySelector('#top-items');
    topEl.innerHTML = s.top_items && s.top_items.length
      ? `<table class="ad-table"><thead><tr><th>Peça</th><th>Views</th><th>WhatsApp</th></tr></thead><tbody>${s.top_items.map(it => `<tr><td>${it.id ? `<a href="/item.html?id=${encodeURIComponent(it.id)}" target="_blank" rel="noopener">${esc(it.name)}</a>` : esc(it.name)}</td><td>${it.views}</td><td><span class="ad-pill ad-pill--crimson">${it.whatsapp}</span></td></tr>`).join('')}</tbody></table>`
      : '<div class="ad-empty">Ainda sem visualizações ou solicitações registradas.</div>';

    document.querySelector('#catalog-health').innerHTML = `
      <div class="ad-health-row"><span>Peças sem imagem principal</span><span class="ad-pill ${s.without_image ? 'ad-pill--warn' : 'ad-pill--ok'}">${s.without_image}</span></div>
      <div class="ad-health-row"><span>Peças sem categoria</span><span class="ad-pill ${s.without_category ? 'ad-pill--warn' : 'ad-pill--ok'}">${s.without_category}</span></div>
      <div class="ad-health-row"><span>Peças sob consulta (sem preço)</span><span class="ad-pill ad-pill--neutral">${s.without_price}</span></div>
      <div class="ad-health-row"><span>Peças em destaque na home</span><span class="ad-pill ad-pill--ok">${s.featured}</span></div>
    `;

    const latestEl = document.querySelector('#latest-items');
    latestEl.innerHTML = s.latest && s.latest.length
      ? `<table class="ad-table"><thead><tr><th>Peça</th><th>Código</th><th>Cadastro</th></tr></thead><tbody>${s.latest.map(it => `<tr><td>${esc(it.name)}</td><td>${esc(it.code || '—')}</td><td>${esc((it.created_at || '').slice(0, 10))}</td></tr>`).join('')}</tbody></table>`
      : '<div class="ad-empty">Nenhuma peça cadastrada ainda.</div>';

    const activityEl = document.querySelector('#act');
    activityEl.innerHTML = s.activity && s.activity.length
      ? `<table class="ad-table"><thead><tr><th>Ação</th><th>Data / Hora</th></tr></thead><tbody>${s.activity.map(a => `<tr><td>${esc(`${actionLabels[a.action] || a.action} ${entityLabels[a.entity] || a.entity}`)}</td><td>${esc((a.created_at || '').slice(0, 16).replace('T', ' '))}</td></tr>`).join('')}</tbody></table>`
      : '<div class="ad-empty">Nenhuma atividade registrada.</div>';
  } catch (err) {
    if (/autenticado|expirada|permissão/i.test(err.message)) {
      location.href = '/admin/login.html';
      return;
    }
    toast(err.message || 'Não foi possível carregar os dados do painel.');
  }
};

document.querySelectorAll('[data-days]').forEach(btn => {
  btn.addEventListener('click', () => loadStats(Number(btn.dataset.days)));
});

const downloadExport = format => {
  location.href = `/api/admin/export?format=${format}`;
};
document.querySelector('#nav-export-csv').addEventListener('click', () => downloadExport('csv'));
document.querySelector('#export-json').addEventListener('click', () => downloadExport('json'));

document.querySelector('#out').addEventListener('click', async () => {
  try { await api('/api/auth/logout', { method: 'POST' }); } finally { location.href = '/admin/login.html'; }
});

loadAdminIdentity();
loadStats(activeDays);
