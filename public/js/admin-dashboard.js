import { api, esc, toast } from './app.js';

let activeDays = 30;

const renderTrafficChart = series => {
  const target = document.querySelector('#chart-traffic');
  if (!series || !series.length) {
    target.innerHTML = '<div class="dash-empty">Sem dados no período selecionado.</div>';
    return;
  }
  const width = 680;
  const height = 240;
  const padL = 36;
  const padR = 14;
  const padT = 18;
  const padB = 34;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;
  const maxVal = Math.max(4, ...series.flatMap(d => [d.views, d.whatsapp]));
  const niceMax = Math.ceil(maxVal / 4) * 4;
  const step = innerW / series.length;
  const barW = Math.max(3, Math.min(14, (step - 4) / 2));
  const labelEvery = series.length > 14 ? 5 : series.length > 7 ? 2 : 1;

  const gridLines = [0, 0.25, 0.5, 0.75, 1].map(ratio => {
    const y = padT + innerH - ratio * innerH;
    const val = Math.round(niceMax * ratio);
    return `<line x1="${padL}" y1="${y}" x2="${width - padR}" y2="${y}" stroke="#232321" stroke-width="1"/><text x="${padL - 8}" y="${y + 4}" fill="#8c8984" font-size="10" font-family="IBM Plex Mono, monospace" text-anchor="end">${val}</text>`;
  }).join('');

  const bars = series.map((day, idx) => {
    const center = padL + idx * step + step / 2;
    const viewsH = (day.views / niceMax) * innerH;
    const waH = (day.whatsapp / niceMax) * innerH;
    const viewsY = padT + innerH - viewsH;
    const waY = padT + innerH - waH;
    const showLabel = idx % labelEvery === 0 || idx === series.length - 1;
    const xLabel = showLabel
      ? `<text x="${center}" y="${height - 12}" fill="#8c8984" font-size="10" font-family="IBM Plex Mono, monospace" text-anchor="middle">${esc(day.label)}</text>`
      : '';
    return `<g>
      <title>${esc(day.label)} — ${day.views} acesso(s), ${day.whatsapp} solicitação(ões) WhatsApp</title>
      <rect x="${center - barW - 1}" y="${viewsY}" width="${barW}" height="${Math.max(0, viewsH)}" fill="#efede8" opacity="${day.views ? 0.92 : 0.15}"/>
      <rect x="${center + 1}" y="${waY}" width="${barW}" height="${Math.max(0, waH)}" fill="#c0382e" opacity="${day.whatsapp ? 1 : 0.15}"/>
      ${xLabel}
    </g>`;
  }).join('');

  target.innerHTML = `<svg class="chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Gráfico de acessos e solicitações por WhatsApp">${gridLines}${bars}</svg>`;
};

const renderCategoriesChart = breakdown => {
  const target = document.querySelector('#chart-categories');
  if (!breakdown || !breakdown.length) {
    target.innerHTML = '<div class="dash-empty">Nenhuma peça cadastrada ainda.</div>';
    return;
  }
  const max = Math.max(1, ...breakdown.map(c => c.count));
  target.innerHTML = breakdown.map(cat => {
    const pct = Math.round((cat.count / max) * 100);
    return `<div class="bar-row">
      <div class="bar-row__meta"><span>${esc(cat.name)}</span><strong>${cat.count}</strong></div>
      <div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div>
    </div>`;
  }).join('');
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

const loadStats = async days => {
  activeDays = days;
  document.querySelectorAll('[data-days]').forEach(btn => {
    btn.classList.toggle('active', Number(btn.dataset.days) === days);
  });

  try {
    const s = await api(`/api/admin/stats?days=${days}`, { cache: 'no-store' });
    document.querySelector('#analytics-banner').hidden = Boolean(s.analytics_enabled);

    document.querySelector('#kpis').innerHTML = `
      <div class="kpi-card">
        <span class="kpi-card__label">Peças no acervo</span>
        <strong class="kpi-card__value">${s.items}</strong>
        <span class="kpi-card__sub">${s.featured} em destaque na home</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-card__label">Categorias</span>
        <strong class="kpi-card__value">${s.categories}</strong>
        <span class="kpi-card__sub">Linhas ativas no catálogo</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-card__label">Acessos (${s.days}d)</span>
        <strong class="kpi-card__value">${s.analytics_enabled ? s.totals.views : '—'}</strong>
        <span class="kpi-card__sub">${s.analytics_enabled ? `${s.totals.item_views} visualizações de peças` : 'Aguardando migração SQL'}</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-card__label">Solicitações WhatsApp (${s.days}d)</span>
        <strong class="kpi-card__value kpi-card__value--accent">${s.analytics_enabled ? s.totals.whatsapp_requests : '—'}</strong>
        <span class="kpi-card__sub">${s.analytics_enabled ? 'Cliques confirmados pelo Turnstile' : 'Aguardando migração SQL'}</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-card__label">Taxa de conversão (${s.days}d)</span>
        <strong class="kpi-card__value">${s.analytics_enabled ? `${s.totals.conversion_rate}%` : '—'}</strong>
        <span class="kpi-card__sub">Solicitações ÷ acessos</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-card__label">Pendências do acervo</span>
        <strong class="kpi-card__value">${s.without_image + s.without_category}</strong>
        <span class="kpi-card__sub">${s.without_image} sem foto · ${s.without_price} sob consulta</span>
      </div>
    `;

    renderTrafficChart(s.series);
    renderCategoriesChart(s.category_breakdown);

    const topEl = document.querySelector('#top-items');
    topEl.innerHTML = s.top_items && s.top_items.length
      ? `<table class="dash-table"><thead><tr><th>Peça</th><th>Views</th><th>WhatsApp</th></tr></thead><tbody>${s.top_items.map(it => `<tr><td>${it.id ? `<a href="/item.html?id=${encodeURIComponent(it.id)}" target="_blank" rel="noopener">${esc(it.name)}</a>` : esc(it.name)}</td><td>${it.views}</td><td>${it.whatsapp}</td></tr>`).join('')}</tbody></table>`
      : '<div class="dash-empty">Ainda sem visualizações ou solicitações registradas.</div>';

    document.querySelector('#catalog-health').innerHTML = `
      <div class="health-item ${s.without_image ? 'is-warn' : 'is-ok'}"><span>Peças sem imagem principal</span><strong>${s.without_image}</strong></div>
      <div class="health-item ${s.without_category ? 'is-warn' : 'is-ok'}"><span>Peças sem categoria</span><strong>${s.without_category}</strong></div>
      <div class="health-item"><span>Peças sob consulta (sem preço)</span><strong>${s.without_price}</strong></div>
      <div class="health-item is-ok"><span>Peças marcadas como destaque</span><strong>${s.featured}</strong></div>
    `;

    const latestEl = document.querySelector('#latest-items');
    latestEl.innerHTML = s.latest && s.latest.length
      ? `<table class="dash-table"><thead><tr><th>Peça</th><th>Código</th><th>Data</th></tr></thead><tbody>${s.latest.map(it => `<tr><td>${esc(it.name)}</td><td>${esc(it.code || '—')}</td><td>${esc((it.created_at || '').slice(0, 10))}</td></tr>`).join('')}</tbody></table>`
      : '<div class="dash-empty">Nenhuma peça cadastrada ainda.</div>';

    const activityEl = document.querySelector('#act');
    activityEl.innerHTML = s.activity && s.activity.length
      ? `<table class="dash-table"><thead><tr><th>Data / Hora</th><th>Ação</th></tr></thead><tbody>${s.activity.map(a => `<tr><td>${esc((a.created_at || '').slice(0, 16).replace('T', ' '))}</td><td>${esc(`${actionLabels[a.action] || a.action} ${entityLabels[a.entity] || a.entity}`)}</td></tr>`).join('')}</tbody></table>`
      : '<div class="dash-empty">Nenhuma atividade registrada.</div>';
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
document.querySelector('#export-csv').addEventListener('click', () => downloadExport('csv'));
document.querySelector('#export-json').addEventListener('click', () => downloadExport('json'));

document.querySelector('#out').addEventListener('click', async () => {
  try { await api('/api/auth/logout', { method: 'POST' }); } finally { location.href = '/admin/login.html'; }
});

loadStats(activeDays);
