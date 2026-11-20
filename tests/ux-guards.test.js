const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadAppContext } = require('./helpers/load-app-context');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

test('replication: clampRepTotal segura totais absurdos e mantém a próxima parcela', () => {
  const ctx = loadAppContext();

  assert.equal(ctx.clampRepTotal('999', 1), 60, 'total digitado não pode passar de 60');
  assert.equal(ctx.clampRepTotal('10', 1), 10, 'total válido é preservado');
  assert.equal(ctx.clampRepTotal('1', 5), 6, 'nunca abaixo da parcela atual + 1');
  assert.equal(ctx.clampRepTotal('', 3), 4, 'campo vazio cai na próxima parcela');
  assert.equal(ctx.clampRepTotal('abc', 7), 8, 'texto inválido cai na próxima parcela');
  assert.equal(ctx.clampRepTotal('-3', 2), 3, 'negativo cai na próxima parcela');
});

test('replication: prévia limita o total digitado a 60 parcelas', () => {
  const ctx = loadAppContext();
  ctx.extraItems = [{ desc: 'Loja 1/3', val: 100, de: 3, ate: 3, tag: 'extra', isExtra: true }];

  const rowIdx = ctx.getMonthItems(3).findIndex((x) => x.desc.indexOf('Loja') === 0);
  assert.ok(rowIdx !== -1, 'item precisa existir no mês 3');

  ctx.openReplicateModal(rowIdx, 3);
  const inp = ctx.document.getElementById('repTotalN');
  inp.value = '999';
  ctx.updateRepPreview();

  assert.equal(String(inp.value), '60', 'o campo volta para o teto');
  const sum = ctx.document.getElementById('repSummaryTxt');
  assert.match(sum.textContent, /^59 parcelas/, 'a prévia conta 59 parcelas (1/3 -> 3..60)');
});

test('toast: mensagem não é pré-escapada (showToast usa textContent)', () => {
  // showToast escreve com span.textContent; passar esc() mostra "&amp;" na tela.
  const calls = html.match(/showToast\([^;\n]*\)/g) || [];
  const escaped = calls.filter((c) => c.indexOf('esc(') !== -1);
  assert.deepEqual(escaped, [], 'nenhuma chamada de showToast pode receber esc()');
});

test('instalar app: pílula fixa fica abaixo dos modais e reserva espaço no celular', () => {
  // .modal-bg usa z-index:100 e #toastWrap usa 200 — a pílula precisa ficar abaixo dos dois.
  assert.match(html, /id="ft-instalar"[\s\S]{0,400}z-index:90[;"]/, 'a pílula precisa ficar sob o backdrop do modal');
  assert.match(html, /has-install-pill/, 'o app precisa marcar o body quando a pílula está visível');
  assert.match(html, /body\.has-install-pill\{\s*padding-bottom/, 'reserva de espaço evita cobrir o último cartão');
});

test('editar fatura: descrição do lançamento não é cortada com reticências', () => {
  const rule = html.match(/\.medit-row \.desc-txt\{([^}]*)\}/);
  assert.ok(rule, 'regra .medit-row .desc-txt precisa existir');
  assert.doesNotMatch(rule[1], /text-overflow:\s*ellipsis/, 'nome do lançamento não pode ser truncado');
  assert.doesNotMatch(rule[1], /white-space:\s*nowrap/, 'o nome precisa poder quebrar linha');
});
