const test = require('node:test');
const assert = require('node:assert/strict');
const { loadAppContext } = require('./helpers/load-app-context');

test('categories: classificação automática por palavras-chave padrão', () => {
  const ctx = loadAppContext();

  assert.equal(ctx.getItemCategory('Uber *Trip 123', 1).id, 'transp');
  assert.equal(ctx.getItemCategory('IFOOD *RESTAURANTE', 1).id, 'alim');
  assert.equal(ctx.getItemCategory('NETFLIX.COM', 1).id, 'servicos');
  assert.equal(ctx.getItemCategory('DROGASIL FARMACIA', 1).id, 'saude');
  assert.equal(ctx.getItemCategory('Item Desconhecido 999', 1).id, 'outros');
});

test('categories: regra personalizada do usuário tem precedência sobre regra padrão', () => {
  const ctx = loadAppContext();

  // "Posto" normalmente seria transp, mas o usuário cria uma regra apontando para compras
  ctx.userCatRules.push({ match: 'posto', cat: 'compras' });

  assert.equal(ctx.getItemCategory('Posto Shell', 1).id, 'compras');
});

test('categories: sobrescrita global (itemCatMap[desc]) tem precedência sobre regras automáticas', () => {
  const ctx = loadAppContext();

  // Sobrescreve Uber especificamente para casa
  ctx.itemCatMap['Uber *Trip 123'] = 'casa';

  assert.equal(ctx.getItemCategory('Uber *Trip 123', 1).id, 'casa');
  assert.equal(ctx.getItemCategory('Uber *Viagem Aeroporto', 1).id, 'transp');
});

test('categories: sobrescrita específica por mês (mIdx::desc) tem prioridade máxima', () => {
  const ctx = loadAppContext();

  ctx.itemCatMap['Loja Especial'] = 'compras';
  ctx.itemCatMap['1::Loja Especial'] = 'casa';

  assert.equal(ctx.getItemCategory('Loja Especial', 1).id, 'casa', 'Mês 1 deve usar a sobrescrita específica do mês');
  assert.equal(ctx.getItemCategory('Loja Especial', 2).id, 'compras', 'Mês 2 deve usar a sobrescrita global');
});

test('categories: reclassifyItem com applyToAll limpa todas as sobrescritas específicas de meses anteriores e futuros', () => {
  const ctx = loadAppContext();

  // Simula edições locais prévias em múltiplos meses
  ctx.itemCatMap['0::Serviço Recorrente'] = 'casa';
  ctx.itemCatMap['1::Serviço Recorrente'] = 'saude';
  ctx.itemCatMap['2::Serviço Recorrente'] = 'alim';

  // O usuário no mês 2 decide que quer aplicar 'compras' a TODAS as faturas
  ctx.reclassifyItem('Serviço Recorrente', 2, 'compras', true);

  // Verifica que o mapa global foi definido
  assert.equal(ctx.itemCatMap['Serviço Recorrente'], 'compras');

  // Verifica que TODAS as sobrescritas locais foram limpas
  assert.equal(ctx.itemCatMap['0::Serviço Recorrente'], undefined);
  assert.equal(ctx.itemCatMap['1::Serviço Recorrente'], undefined);
  assert.equal(ctx.itemCatMap['2::Serviço Recorrente'], undefined);

  // E todos os meses agora retornam 'compras'
  assert.equal(ctx.getItemCategory('Serviço Recorrente', 0).id, 'compras');
  assert.equal(ctx.getItemCategory('Serviço Recorrente', 1).id, 'compras');
  assert.equal(ctx.getItemCategory('Serviço Recorrente', 2).id, 'compras');
});

test('categories: suporte a categorias personalizadas criadas pelo usuário', () => {
  const ctx = loadAppContext();

  ctx.userCategories.push({ id: 'lazer_viagem', name: 'Lazer e Viagens', icon: '✈️' });
  ctx.userCatRules.push({ match: 'cvc turismo', cat: 'lazer_viagem' });

  const cat = ctx.getItemCategory('CVC Turismo Passagem', 1);
  assert.equal(cat.id, 'lazer_viagem');
  assert.equal(cat.name, 'Lazer e Viagens');
});

test('gastos: ignora e limpa autofill de URL do Apps Script no campo de busca', () => {
  const ctx = loadAppContext();
  ctx.extraItems = [
    { desc: 'IFOOD *RESTAURANTE', val: 89.9, de: 1, ate: 1, tag: 'extra', isExtra: true }
  ];
  ctx.gastosMonthFilter = '1';

  const inp = ctx.document.getElementById('gastosSearchInput');
  inp.value = 'https://script.google.com/macros/s/AKfycbx123/exec';
  ctx.setGastosSearch(inp.value);

  assert.equal(ctx.gastosSearchQuery, '', 'URL autofill do Apps Script não deve virar filtro de busca');
  assert.equal(inp.value, '', 'Input de busca deve ser limpo quando recebe URL do Apps Script');

  ctx.setGastosCatFilter('alim');
  const listEl = ctx.document.getElementById('gastosItemsList');
  assert.ok(listEl.innerHTML.includes('IFOOD *RESTAURANTE'), 'Lançamentos da categoria devem aparecer normalmente');
});

test('gastos: clearGastosSearch limpa busca ativa e botão aparece no estado vazio', () => {
  const ctx = loadAppContext();
  ctx.extraItems = [
    { desc: 'IFOOD *RESTAURANTE', val: 89.9, de: 1, ate: 1, tag: 'extra', isExtra: true }
  ];
  ctx.gastosMonthFilter = '1';
  ctx.gastosCatFilter = 'alim';
  ctx.gastosSearchQuery = 'termo-inexistente';
  ctx.document.getElementById('gastosSearchInput').value = 'termo-inexistente';

  ctx.renderGastosView();

  const listEl = ctx.document.getElementById('gastosItemsList');
  const countEl = ctx.document.getElementById('gastosItemsCount');
  assert.ok(listEl.innerHTML.includes('clearGastosSearch()'), 'Estado vazio com busca deve oferecer botão Limpar busca');
  assert.ok(countEl.textContent.includes('termo-inexistente'), 'Contador deve indicar o termo de busca ativo');

  ctx.clearGastosSearch();
  assert.equal(ctx.gastosSearchQuery, '');
  assert.equal(ctx.document.getElementById('gastosSearchInput').value, '');
  assert.ok(listEl.innerHTML.includes('IFOOD *RESTAURANTE'), 'Após limpar a busca, lançamentos devem reaparecer');
});

test('autofill: cGasToken não usa type=password e gastosSearchInput bloqueia autofill', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const html = fs.readFileSync(path.resolve(__dirname, '../index.html'), 'utf8');

  const tokenMatch = html.match(/<input[^>]+id="cGasToken"[^>]*>/);
  assert.ok(tokenMatch, 'cGasToken deve existir no HTML');
  assert.ok(!/type="password"/i.test(tokenMatch[0]), 'cGasToken não deve usar type="password" para evitar autofill do navegador em outros campos');

  const searchMatch = html.match(/<input[^>]+id="gastosSearchInput"[^>]*>/);
  assert.ok(searchMatch, 'gastosSearchInput deve existir no HTML');
  assert.ok(/type="search"/i.test(searchMatch[0]), 'gastosSearchInput deve usar type="search"');
  assert.ok(/autocomplete="off"/i.test(searchMatch[0]), 'gastosSearchInput deve ter autocomplete="off"');
});
