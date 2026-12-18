import { Router } from 'express';
import { anon, service } from '../lib/supabase.js';
export const publicRouter = Router();
const fail = res => res.status(500).json({ error: 'Erro ao carregar dados.' });
const cachePublic = res => res.set('Cache-Control', 'no-store');
const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const validEvents = new Set(['page_view', 'item_view', 'whatsapp_request']);

publicRouter.get('/categories', async (_q, res) => {
  const { data, error } = await anon.from('categories').select('*').order('sort_order');
  if (error) return fail(res);
  cachePublic(res);
  res.json(data);
});

publicRouter.get('/items', async (req, res) => {
  let query = anon.from('items').select('*').order('created_at', { ascending: false });
  const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 80) : '';
  const cat = typeof req.query.cat === 'string' ? req.query.cat.trim() : '';
  const limit = Number(req.query.limit);
  const offset = Number(req.query.offset);
  if (cat && uuidRe.test(cat)) query = query.eq('category_id', cat);
  if (q) {
    const escaped = q.replace(/[%_\\,()]/g, '');
    if (escaped) query = query.or(`name.ilike.%${escaped}%,code.ilike.%${escaped}%`);
  }
  if (Number.isInteger(limit) && limit > 0) {
    const safeLimit = Math.min(limit, 100);
    const safeOffset = Number.isInteger(offset) && offset >= 0 ? offset : 0;
    query = query.range(safeOffset, safeOffset + safeLimit - 1);
  }
  const { data, error } = await query;
  if (error) return fail(res);
  cachePublic(res);
  res.json(data);
});

publicRouter.get('/items/:id', async (req, res) => {
  if (!uuidRe.test(req.params.id)) return res.status(404).json({ error: 'Não encontrado.' });
  const { data, error } = await anon.from('items').select('*, categories(name)').eq('id', req.params.id).maybeSingle();
  if (error) return fail(res);
  if (!data) return res.status(404).json({ error: 'Não encontrado.' });
  cachePublic(res);
  res.json(data);
});

// Registro anônimo de métricas (sem IP nem dados pessoais).
publicRouter.post('/track', async (req, res) => {
  const eventType = typeof req.body?.event_type === 'string' ? req.body.event_type : '';
  if (!validEvents.has(eventType)) return res.status(204).end();
  const path = typeof req.body?.path === 'string' ? req.body.path.slice(0, 120) : '';
  const itemId = typeof req.body?.item_id === 'string' && uuidRe.test(req.body.item_id) ? req.body.item_id : null;
  const itemName = typeof req.body?.item_name === 'string' ? req.body.item_name.trim().slice(0, 120) : '';
  try {
    await service.from('analytics_events').insert({
      event_type: eventType,
      path,
      item_id: itemId,
      item_name: itemName
    });
  } catch {
    // Falha silenciosa para nunca atrapalhar a navegação (ex.: migration ainda não executada).
  }
  res.status(204).end();
});
