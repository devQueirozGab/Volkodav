import { Router } from 'express';
import { imageExtension } from '../lib/image.js';
import express from 'express';
import crypto from 'node:crypto';
import rateLimit from 'express-rate-limit';
import { service } from '../lib/supabase.js';
import { csrf, requireAdmin, audit } from '../middleware.js';
import { cleanItem, cleanCategory } from '../lib/validate.js';
export const adminRouter = Router();
adminRouter.use(requireAdmin, csrf);
const uuid = (req, res, next) => /^[0-9a-f-]{36}$/i.test(req.params.id) ? next() : res.status(400).json({ error: 'ID inválido.' });
const GENERIC = 'Não foi possível concluir a operação.';
// Protege o endpoint de upload contra abuso; o express.raw abaixo também limita cada arquivo a 8 MB.
const uploadLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  keyGenerator: req => req.get('cf-connecting-ip') || req.ip,
  standardHeaders: 'draft-7',
  legacyHeaders: false
});
const wrap = fn => async (req, res) => { try { await fn(req, res); } catch (e) {
  const detail = String(e?.message || '');
  if (/price_cents|\boptions\b/i.test(detail)) return res.status(503).json({ error: 'O banco ainda não recebeu a atualização de carrinho. Execute db/migrations/002_cart_and_options.sql no SQL Editor do Supabase e tente novamente.' });
  if (/bucket.*not found|bucket.*does not exist|bucket.*missing/i.test(detail)) return res.status(503).json({ error: 'O bucket de imagens "media" não existe no projeto Supabase atual. Execute db/storage.sql no SQL Editor desse mesmo projeto e tente novamente.' });
  if (/invalid api key|jwt|unauthorized|not authorized|permission denied/i.test(detail)) return res.status(503).json({ error: 'O Supabase recusou o acesso ao Storage. Confirme que SUPABASE_URL, SUPABASE_ANON_KEY e SUPABASE_SERVICE_ROLE_KEY pertencem ao mesmo projeto e reinicie o servidor.' });
  res.status(400).json({ error: e.safe ? e.message : GENERIC });
} };
const ok = r => { if (r.error) throw new Error(r.error.message); return r.data; };
const safe = (fn, b) => { try { return fn(b); } catch (e) { e.safe = true; throw e; } };

const extractMediaPath = imageUrl => {
  if (typeof imageUrl !== 'string') return null;
  const marker = '/storage/v1/object/public/media/';
  const index = imageUrl.indexOf(marker);
  if (index === -1) return null;
  const raw = imageUrl.slice(index + marker.length).split('?')[0];
  return raw ? decodeURIComponent(raw) : null;
};

const cleanupOrphanMedia = async urls => {
  const paths = [...new Set(urls.map(extractMediaPath).filter(Boolean))];
  if (!paths.length) return;
  try {
    await service.storage.from('media').remove(paths);
  } catch (err) {
    console.warn('[storage] Falha ao remover imagens antigas:', err?.message || 'unknown_error');
  }
};

const csvCell = value => {
  const str = String(value ?? '').replace(/\r?\n/g, ' ');
  const safeStr = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safeStr.replace(/"/g, '""')}"`;
};

adminRouter.get('/stats', wrap(async (req, res) => {
  const rawDays = Number(req.query.days);
  const days = [7, 14, 30].includes(rawDays) ? rawDays : 30;
  const since = new Date(Date.now() - (days - 1) * 86400000);
  since.setUTCHours(0, 0, 0, 0);

  const [itemsRes, catsRes, activityRes] = await Promise.all([
    service.from('items').select('id,name,code,category_id,main_image,price_cents,featured,created_at').order('created_at', { ascending: false }),
    service.from('categories').select('id,name,sort_order').order('sort_order'),
    service.from('audit_log').select('*').order('created_at', { ascending: false }).limit(12)
  ]);
  const allItems = ok(itemsRes) || [];
  const allCats = ok(catsRes) || [];
  const activity = activityRes.data || [];

  const catNameById = new Map(allCats.map(c => [c.id, c.name]));
  const catCounts = new Map();
  let featured = 0, withoutPrice = 0, withoutImage = 0, withoutCategory = 0;
  for (const item of allItems) {
    if (item.featured) featured += 1;
    if (!Number(item.price_cents)) withoutPrice += 1;
    if (!item.main_image) withoutImage += 1;
    if (!item.category_id) withoutCategory += 1;
    const label = catNameById.get(item.category_id) || 'Sem categoria';
    catCounts.set(label, (catCounts.get(label) || 0) + 1);
  }
  const category_breakdown = [...catCounts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);

  // Analytics (opcional: requer db/migrations/003_analytics_events.sql)
  let analytics_enabled = false;
  const dayMap = new Map();
  const series = [];
  for (let i = 0; i < days; i += 1) {
    const d = new Date(since.getTime() + i * 86400000);
    const key = d.toISOString().slice(0, 10);
    const label = `${key.slice(8, 10)}/${key.slice(5, 7)}`;
    const bucket = { date: key, label, views: 0, whatsapp: 0 };
    dayMap.set(key, bucket);
    series.push(bucket);
  }
  let views = 0, item_views = 0, whatsapp_requests = 0;
  const itemStats = new Map();
  const { data: events, error: eventsError } = await service
    .from('analytics_events')
    .select('event_type,item_id,item_name,created_at')
    .gte('created_at', since.toISOString())
    .limit(20000);
  if (!eventsError && Array.isArray(events)) {
    analytics_enabled = true;
    for (const ev of events) {
      const key = String(ev.created_at || '').slice(0, 10);
      const bucket = dayMap.get(key);
      if (ev.event_type === 'page_view') {
        views += 1;
        if (bucket) bucket.views += 1;
      } else if (ev.event_type === 'item_view') {
        item_views += 1;
        if (bucket) bucket.views += 1;
      } else if (ev.event_type === 'whatsapp_request') {
        whatsapp_requests += 1;
        if (bucket) bucket.whatsapp += 1;
      }
      if (ev.item_id || ev.item_name) {
        const statKey = ev.item_id || ev.item_name;
        const entry = itemStats.get(statKey) || { id: ev.item_id, name: ev.item_name || 'Peça removida', views: 0, whatsapp: 0 };
        if (ev.event_type === 'item_view') entry.views += 1;
        if (ev.event_type === 'whatsapp_request') entry.whatsapp += 1;
        itemStats.set(statKey, entry);
      }
    }
  }
  const totalViews = views + item_views;
  const conversion_rate = totalViews > 0 ? Number(((whatsapp_requests / totalViews) * 100).toFixed(1)) : 0;
  const top_items = [...itemStats.values()]
    .sort((a, b) => (b.whatsapp * 5 + b.views) - (a.whatsapp * 5 + a.views))
    .slice(0, 6);

  res.json({
    days,
    items: allItems.length,
    categories: allCats.length,
    featured,
    without_price: withoutPrice,
    without_image: withoutImage,
    without_category: withoutCategory,
    category_breakdown,
    latest: allItems.slice(0, 6),
    activity,
    analytics_enabled,
    totals: { views: totalViews, page_views: views, item_views, whatsapp_requests, conversion_rate },
    series,
    top_items
  });
}));

adminRouter.get('/export', wrap(async (req, res) => {
  const format = req.query.format === 'csv' ? 'csv' : 'json';
  const [itemsRes, catsRes] = await Promise.all([
    service.from('items').select('*').order('created_at', { ascending: false }),
    service.from('categories').select('*').order('sort_order')
  ]);
  const items = ok(itemsRes) || [];
  const categories = ok(catsRes) || [];
  await audit(req, 'export', format, items.length);

  if (format === 'json') {
    res.set('Content-Disposition', 'attachment; filename="volkodav-catalogo.json"');
    res.set('Content-Type', 'application/json; charset=utf-8');
    return res.send(JSON.stringify({ exported_at: new Date().toISOString(), categories, items }, null, 2));
  }

  const catName = new Map(categories.map(c => [c.id, c.name]));
  const headers = ['id', 'code', 'name', 'category', 'price_brl', 'featured', 'main_image', 'description'];
  const rows = [
    headers.map(csvCell).join(','),
    ...items.map(item => [
      item.id,
      item.code || '',
      item.name,
      catName.get(item.category_id) || 'Sem categoria',
      (Number(item.price_cents || 0) / 100).toFixed(2).replace('.', ','),
      item.featured ? 'Sim' : 'Não',
      item.main_image || '',
      item.description || ''
    ].map(csvCell).join(','))
  ];
  res.set('Content-Disposition', 'attachment; filename="volkodav-catalogo.csv"');
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.send('\uFEFF' + rows.join('\n'));
}));

for (const [table, clean] of [['items', cleanItem], ['categories', cleanCategory]]) {
  adminRouter.post(`/${table}`, wrap(async (req, res) => { const d = ok(await service.from(table).insert(safe(clean, req.body)).select().single()); await audit(req, 'create', table, d.id); res.status(201).json(d); }));
  adminRouter.put(`/${table}/:id`, uuid, wrap(async (req, res) => {
    const cleaned = safe(clean, req.body);
    const prev = table === 'items'
      ? (await service.from('items').select('main_image,gallery').eq('id', req.params.id).maybeSingle()).data
      : (await service.from('categories').select('image').eq('id', req.params.id).maybeSingle()).data;
    const d = ok(await service.from(table).update(cleaned).eq('id', req.params.id).select().single());
    if (prev) {
      const oldUrls = table === 'items' ? [prev.main_image, ...(Array.isArray(prev.gallery) ? prev.gallery : [])] : [prev.image];
      const newSet = new Set(table === 'items' ? [cleaned.main_image, ...(Array.isArray(cleaned.gallery) ? cleaned.gallery : [])] : [cleaned.image]);
      await cleanupOrphanMedia(oldUrls.filter(u => u && !newSet.has(u)));
    }
    await audit(req, 'update', table, d.id);
    res.json(d);
  }));
}
adminRouter.delete('/items/:id', uuid, wrap(async (req, res) => {
  const deleted = ok(await service.from('items').delete().eq('id', req.params.id).select());
  if (!Array.isArray(deleted) || !deleted.length) return res.status(404).json({ error: 'Item não encontrado.' });
  const urls = deleted.flatMap(item => [item.main_image, ...(Array.isArray(item.gallery) ? item.gallery : [])]);
  await cleanupOrphanMedia(urls);
  await audit(req, 'delete', 'items', req.params.id);
  res.json({ ok: true });
}));
adminRouter.delete('/categories/:id', uuid, wrap(async (req, res) => {
  const { count, error } = await service.from('items').select('id', { count: 'exact', head: true }).eq('category_id', req.params.id);
  if (error) throw new Error(error.message);
  if (count > 0) return res.status(409).json({ error: `Esta categoria possui ${count} item(ns). Mova ou exclua os itens antes de excluí-la.` });
  const deleted = ok(await service.from('categories').delete().eq('id', req.params.id).select());
  if (!Array.isArray(deleted) || !deleted.length) return res.status(404).json({ error: 'Categoria não encontrada.' });
  await cleanupOrphanMedia(deleted.map(cat => cat.image));
  await audit(req, 'delete', 'categories', req.params.id);
  res.json({ ok: true });
}));


// Upload autenticado para o bucket público "media". Valida a assinatura binária;
// SVG é recusado para evitar conteúdo ativo.
const imageBody = express.raw({ type: ['image/jpeg', 'image/png', 'image/webp', 'image/avif'], limit: '8mb' });
adminRouter.post('/media', uploadLimit, imageBody, wrap(async (req,res) => {
  const ext = imageExtension(req.body);
  if (!ext) return res.status(415).json({error:'Formato inválido. Envie JPG, PNG, WebP ou AVIF.'});
  const key = `${new Date().toISOString().slice(0,10)}/${crypto.randomUUID()}.${ext}`;
  const contentType = ({jpg:'image/jpeg',png:'image/png',webp:'image/webp',avif:'image/avif'})[ext];
  const { error } = await service.storage.from('media').upload(key, req.body, { contentType, cacheControl:'31536000', upsert:false });
  if (error) throw new Error(error.message);
  const { data } = service.storage.from('media').getPublicUrl(key);
  await audit(req, 'upload', 'media', key);
  res.status(201).json({ path:key, url:data.publicUrl });
}));
