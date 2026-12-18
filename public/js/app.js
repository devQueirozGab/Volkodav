import { ensureUiLibraries } from './libraries.js';
import { mountShopUi } from './cart.js';

ensureUiLibraries();
mountShopUi();

export const trackEvent = (event_type, extra = {}) => {
  if (location.pathname.startsWith('/admin/')) return;
  try {
    fetch('/api/track', {
      method: 'POST',
      keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event_type, path: location.pathname, ...extra })
    }).catch(() => {});
  } catch { /* ignora erro de rede */ }
};

if (!location.pathname.startsWith('/admin/') && !location.pathname.endsWith('/item.html')) {
  trackEvent('page_view');
}

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const api = async (url, opts = {}) => { const csrf = document.cookie.match(/csrf=([^;]+)/)?.[1]; const hasBody = opts.body !== undefined; const r = await fetch(url, { ...opts, credentials: 'same-origin', headers: { ...(hasBody && { 'Content-Type': 'application/json' }), ...(csrf && { 'x-csrf-token': csrf }), ...opts.headers }, body: hasBody && typeof opts.body !== 'string' ? JSON.stringify(opts.body) : opts.body }); const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || 'Erro inesperado.'); return d; };
export const toast = m => { const t = Object.assign(document.createElement('div'), { className: 'toast', role: 'status', textContent: m }); document.body.append(t); setTimeout(() => t.remove(), 3500); };
export const itemRow = (i, n) => `<a class="catalog-row" href="/item.html?id=${encodeURIComponent(i.id)}"><span class="catalog-index mono">${String(n + 1).padStart(2, '0')}</span><h3>${esc(i.name)}</h3><span class="cat">${esc(i.categories?.name || 'Cutelaria')}</span><span class="summary">${esc((i.description || 'Detalhes técnicos sob consulta.').slice(0, 130))}</span><span class="row-arrow" aria-hidden="true">↗</span></a>`;
export const formatPrice = cents => Number(cents) > 0 ? new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(cents) / 100) : 'SOB CONSULTA';
export const productCard = item => `<article class="product-card"><a class="product-card__image" href="/item.html?id=${encodeURIComponent(item.id)}" aria-label="Ver ${esc(item.name)}">${item.main_image ? `<img src="${esc(item.main_image)}" alt="${esc(item.name)}" loading="lazy">` : '<span class="product-card__empty mono">FOTO EM BREVE</span>'}<span class="product-card__code mono">${esc(item.code || 'VD / PEÇA')}</span>${item.featured ? '<span class="product-card__flag mono">DESTAQUE</span>' : ''}</a><div class="product-card__body"><p class="mono">${esc(item.categories?.name || 'CUTELARIA VOLKODAV')}</p><a href="/item.html?id=${encodeURIComponent(item.id)}"><h3>${esc(item.name)}</h3></a><div class="product-card__bottom"><strong>${formatPrice(item.price_cents)}</strong>${Number(item.price_cents) > 0 && !(item.options || []).length ? `<button class="product-card__add" type="button" data-quick-add="${esc(item.id)}">ADICIONAR <span>+</span></button>` : `<a class="product-card__view" href="/item.html?id=${encodeURIComponent(item.id)}">${(item.options || []).length ? 'ESCOLHER OPÇÕES' : 'VER PEÇA'} <span>↗</span></a>`}</div></div></article>`;
export const setupMenu = () => { const button = document.querySelector('.menu-toggle'); const nav = document.querySelector('#site-nav'); if (!button || !nav) return; button.addEventListener('click', () => { const open = nav.classList.toggle('open'); button.setAttribute('aria-expanded', String(open)); }); };
export const reveal = () => { if (!('IntersectionObserver' in window)) return; const io = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && e.target.classList.add('on')), { threshold: .15 }); document.querySelectorAll('.in').forEach(n => io.observe(n)); };
