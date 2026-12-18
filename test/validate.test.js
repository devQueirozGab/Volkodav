import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanCategory, cleanItem } from '../server/lib/validate.js';

test('cleanCategory accepts valid category', () => {
  const result = cleanCategory({
    name: '  Canivetes  ',
    description: 'Linha dobrável',
    image: 'https://example.supabase.co/storage/v1/object/public/media/cat.jpg',
    sort_order: '2'
  });
  assert.equal(result.name, 'Canivetes');
  assert.equal(result.description, 'Linha dobrável');
  assert.equal(result.sort_order, 2);
});

test('cleanCategory rejects missing name and non-https image', () => {
  assert.throws(() => cleanCategory({ name: '   ' }), /Nome é obrigatório/);
  assert.throws(() => cleanCategory({ name: 'Táticas', image: 'http://insecure.example/a.jpg' }), /URL de imagem inválida/);
});

test('cleanItem parses valid item, price and options', () => {
  const item = cleanItem({
    name: 'Faca Alpha',
    code: 'DT-01',
    price: '149,90',
    category_id: '11111111-1111-1111-1111-111111111111',
    options: 'Acabamento: Stonewash | Satin\nCabo: G10 | Micarta',
    specs: [{ label: 'Aço', value: 'D2' }, { label: '', value: 'ignorado' }],
    featured: true
  });
  assert.equal(item.name, 'Faca Alpha');
  assert.equal(item.price_cents, 14990);
  assert.equal(item.options.length, 2);
  assert.deepEqual(item.options[0], { name: 'Acabamento', values: ['Stonewash', 'Satin'] });
  assert.deepEqual(item.specs, [{ label: 'Aço', value: 'D2' }]);
  assert.equal(item.featured, true);
});

test('cleanItem rejects invalid price_cents and malformed category_id', () => {
  assert.throws(() => cleanItem({ name: 'X', price_cents: -5 }), /Preço inválido/);
  assert.throws(() => cleanItem({ name: 'X', price: 'abc' }), /Preço inválido/);
  assert.throws(() => cleanItem({ name: 'X', category_id: 'nao-e-uuid' }), /Categoria inválida/);
});
