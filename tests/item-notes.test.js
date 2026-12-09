const test = require('node:test');
const assert = require('node:assert/strict');
const { loadAppContext } = require('./helpers/load-app-context');

test('notes: getNoteSeriesKey agrupa todas as parcelas da mesma compra e separa valores diferentes', () => {
  const ctx = loadAppContext();

  const k1 = ctx.getNoteSeriesKey('Shopee *Idimexdobrasil - Parcela 1/12', 80.09);
  const k2 = ctx.getNoteSeriesKey('Shopee *Idimexdobrasil - Parcela 2/12', 80.09);
  const k12 = ctx.getNoteSeriesKey('Shopee *Idimexdobrasil - Parcela 12/12', 80.09);
  const kOtherVal = ctx.getNoteSeriesKey('Shopee *Idimexdobrasil - Parcela 1/6', 45.00);

  assert.equal(k1, k2, 'Parcela 1/12 e 2/12 com mesmo valor devem compartilhar a mesma chave de série');
  assert.equal(k2, k12, 'Parcela 2/12 e 12/12 com mesmo valor devem compartilhar a mesma chave de série');
  assert.notEqual(k1, kOtherVal, 'Mesma loja com valor de parcela diferente não deve colidir');
});

test('notes: nota aplicada à série aparece em todas as parcelas e sobrescrita por mês tem precedência', () => {
  const ctx = loadAppContext();

  ctx.setItemNote('Shopee *Idimexdobrasil - Parcela 2/12', 4, 80.09, 'Cadeira escritório preta', true);

  assert.equal(ctx.getItemNote('Shopee *Idimexdobrasil - Parcela 1/12', 3, 80.09), 'Cadeira escritório preta');
  assert.equal(ctx.getItemNote('Shopee *Idimexdobrasil - Parcela 2/12', 4, 80.09), 'Cadeira escritório preta');
  assert.equal(ctx.getItemNote('Shopee *Idimexdobrasil - Parcela 12/12', 14, 80.09), 'Cadeira escritório preta');
  assert.equal(ctx.getItemNote('Shopee *Idimexdobrasil - Parcela 1/6', 4, 45.00), '', 'Outra compra com outro valor não deve herdar a nota');

  // Sobrescrita apenas para o mês 4
  ctx.setItemNote('Shopee *Idimexdobrasil - Parcela 2/12', 4, 80.09, 'Conferir estorno parcial', false);
  assert.equal(ctx.getItemNote('Shopee *Idimexdobrasil - Parcela 2/12', 4, 80.09), 'Conferir estorno parcial');
  assert.equal(ctx.getItemNote('Shopee *Idimexdobrasil - Parcela 3/12', 5, 80.09), 'Cadeira escritório preta');
});

test('notes: buildMonthCard e renderGastosView exibem tooltip no hover e escapam HTML com segurança', () => {
  const ctx = loadAppContext();
  ctx.extraItems = [
    { desc: 'Shopee *Idimexdobrasil - Parcela 2/12', val: 80.09, de: 4, ate: 4, tag: 'extra', isExtra: true }
  ];

  ctx.setItemNote('Shopee *Idimexdobrasil - Parcela 2/12', 4, 80.09, 'Mesa <img src=x onerror=alert(1)> escritório', true);

  const cardHtml = ctx.buildMonthCard(4, 4);
  assert.ok(cardHtml.includes('class="item-note-tooltip"'), 'Cartão da fatura deve renderizar o tooltip de hover');
  assert.ok(cardHtml.includes('note-trigger has-note'), 'Botão da nota deve ficar em destaque quando há nota');
  assert.ok(cardHtml.includes('Mesa &lt;img src=x onerror=alert(1)&gt; escritório'), 'Texto da nota deve ser escapado contra XSS');
  assert.ok(!cardHtml.includes('<img src=x'), 'HTML malicioso não pode ser injetado sem escape');

  ctx.gastosMonthFilter = '4';
  ctx.renderGastosView();
  const gastosHtml = ctx.document.getElementById('gastosItemsList').innerHTML;
  assert.ok(gastosHtml.includes('class="item-note-tooltip"'), 'Aba Gastos também deve renderizar tooltip de hover');
  assert.ok(gastosHtml.includes('Mesa &lt;img src=x onerror=alert(1)&gt; escritório'));
});

test('notes: fluxo do modal openItemNoteModal -> saveActiveItemNote -> deleteActiveItemNote', () => {
  const ctx = loadAppContext();
  ctx.extraItems = [
    { desc: 'Shopee *Samsung - Parcela 1/10', val: 225.37, de: 3, ate: 3, tag: 'extra', isExtra: true }
  ];

  const items = ctx.getMonthItems(3);
  const idx = items.findIndex(x => x.desc === 'Shopee *Samsung - Parcela 1/10');
  assert.ok(idx >= 0);

  ctx.openItemNoteByMonth(3, idx, false);
  ctx.document.getElementById('itemNoteInput').value = 'Monitor 27 polegadas';
  ctx.document.getElementById('itemNoteApplySeries').checked = true;
  ctx.saveActiveItemNote();

  assert.equal(ctx.getItemNote('Shopee *Samsung - Parcela 5/10', 7, 225.37), 'Monitor 27 polegadas');

  // Reabre e remove a nota
  ctx.openItemNoteByMonth(3, idx, false);
  ctx.deleteActiveItemNote();
  assert.equal(ctx.getItemNote('Shopee *Samsung - Parcela 5/10', 7, 225.37), '');
});

test('notes: sync empacota notas dentro de itemCatMap.__notes__ mantendo contrato da API intacto', () => {
  const ctx = loadAppContext();
  ctx.itemCatMap['Uber'] = 'transp';
  ctx.setItemNote('Shopee *Idimexdobrasil - Parcela 2/12', 4, 80.09, 'Organizador cozinha', true);

  const payload = ctx.buildSyncPayload();
  assert.equal(payload.itemNotes, undefined, 'Não deve criar chave desconhecida no payload raiz do Apps Script');
  assert.equal(payload.itemCatMap['Uber'], 'transp');
  assert.ok(payload.itemCatMap.__notes__, 'Notas devem viajar em itemCatMap.__notes__');
  assert.equal(ctx.itemCatMap.__notes__, undefined, 'itemCatMap em memória deve permanecer limpo');

  // Novo contexto aplicando o payload remoto
  const ctx2 = loadAppContext();
  ctx2.applyRemotePayload(payload);
  assert.equal(ctx2.itemCatMap['Uber'], 'transp');
  assert.equal(ctx2.itemCatMap.__notes__, undefined, 'unpack deve remover __notes__ de itemCatMap');
  assert.equal(ctx2.getItemNote('Shopee *Idimexdobrasil - Parcela 9/12', 11, 80.09), 'Organizador cozinha');
});
