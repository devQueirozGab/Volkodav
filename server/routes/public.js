import { Router } from 'express';
import { anon } from '../lib/supabase.js';
export const publicRouter = Router();
const fail = res => res.status(500).json({ error: 'Erro ao carregar dados.' });
const cachePublic = res => res.set('Cache-Control', 'public, max-age=30, stale-while-revalidate=60');
const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
