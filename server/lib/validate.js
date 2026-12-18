const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const url = v => {
  const s = str(v, 500);
  if (!s) return null;
  if (!/^https:\/\/[^\s"'<>]+$/.test(s)) throw new Error('URL de imagem inválida. Use um endereço https:// válido.');
  return s;
};
const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function cleanCategory(b) {
  if (!b || typeof b !== 'object') throw new Error('Dados inválidos.');
  const name = str(b.name, 80); if (!name) throw new Error('Nome é obrigatório.');
  const order = Number(b.sort_order);
  return { name, description: str(b.description, 500), image: url(b.image), sort_order: Number.isInteger(order) ? order : 0 };
}

export function cleanItem(b) {
  if (!b || typeof b !== 'object') throw new Error('Dados inválidos.');
  const name = str(b.name, 120); if (!name) throw new Error('Nome é obrigatório.');
  const specs = Array.isArray(b.specs) ? b.specs.slice(0, 40).map(s => ({ label: str(s?.label, 60), value: str(s?.value, 120) })).filter(s => s.label) : [];
  const gallery = Array.isArray(b.gallery) ? b.gallery.slice(0, 12).map(url).filter(Boolean) : [];
  let price_cents = 0;
  if (b.price_cents !== undefined && b.price_cents !== '') {
    const parsed = Number(b.price_cents);
    if (!Number.isInteger(parsed) || parsed < 0 || parsed > 100000000) throw new Error('Preço inválido.');
    price_cents = parsed;
  } else if (b.price !== undefined && String(b.price).trim() !== '') {
    const parsed = Math.round(Number(String(b.price).replace(',', '.')) * 100);
    if (!Number.isInteger(parsed) || parsed < 0 || parsed > 100000000) throw new Error('Preço inválido.');
    price_cents = parsed;
  }
  const rawCat = typeof b.category_id === 'string' ? b.category_id.trim() : '';
  if (rawCat && !uuidRe.test(rawCat)) throw new Error('Categoria inválida.');
  const textOptions = typeof b.options === 'string' ? b.options.split('\n').map(line => { const split = line.indexOf(':'); return split > 0 ? { name: line.slice(0, split), values: line.slice(split + 1).split('|') } : null; }).filter(Boolean) : b.options;
  const options = Array.isArray(textOptions) ? textOptions.slice(0, 4).map(option => ({ name: str(option?.name, 40), values: Array.isArray(option?.values) ? option.values.slice(0, 12).map(value => str(value, 60)).filter(Boolean) : [] })).filter(option => option.name && option.values.length) : [];
  return { name, code: str(b.code, 40) || null, description: str(b.description, 4000), category_id: rawCat || null,
    main_image: url(b.main_image), gallery, specs, price_cents, options, featured: b.featured === true, updated_at: new Date().toISOString() };
}
