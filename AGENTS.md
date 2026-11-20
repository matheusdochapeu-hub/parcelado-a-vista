# AGENTS.md — Faturas (parcelado-a-vista)

> Contexto para agentes de IA. Escopo: **esta pasta**.

## O que é

PWA de controle de faturas de cartão de crédito (Nubank Ultravioleta/Black, BB Ourocard)
e calculadora de decisão financeira **à vista com desconto × parcelado sem juros**,
considerando rendimento (Selic/CDI), milhas e meta de gastos mensal.

## Stack

- PWA em HTML/CSS/vanilla JS. Gráficos em SVG puro (donut e barras), sem bibliotecas.
- Backend: Google Apps Script (`apps_script.gs`) **API v2** + Google Sheets.
- Sem frameworks e sem build.
- Design system **v4** dentro do próprio `index.html` (camada de override no fim do `<style>`).

## Rodar localmente

```powershell
python -m http.server 8000   # abrir http://localhost:8000
```

## Testes

```powershell
node --test tests/*.test.js   # 132 testes (a pasta chama "tests", no plural)
```

- `tests/backend-api.test.js` sobe o `apps_script.gs` em `node:vm` com mocks do Apps Script
  e prova leitura única, escrita em lote, validação, token, JSONP, rate limit e log.
- `tests/sync-flow.test.js` cobre snapshot remoto, incremental (`since`), conflito
  nuvem × aparelho e diagnóstico por `ping`.
- `tests/sync-and-summary.test.js` cobre o resumo do topo, privacidade e render dos meses.
- `tests/connection.test.js` cobre normalização/validação da URL, recuperação por
  "Usar URL padrão", adoção da URL vinda da planilha e o token fora do payload.

## Deploy

- GitHub Pages a partir da `main`:
  <https://matheusdochapeu-hub.github.io/parcelado-a-vista/>
- CI de testes em `.github/workflows/test.yml`.
- ⚠️ Existia um clone duplicado da pasta (`Parcelado a vista`) que já foi removido.
  **Esta é a única cópia canônica.**

## Arquivos-chave

| Arquivo | Papel |
|---|---|
| `index.html` | SPA (faturas, gastos, calculadora, histórico) + design system v4 |
| `sw.js` | Service Worker (`faturas-pwa-v37`), fluxo de banner de atualização |
| `apps_script.gs` | API v2 do Sheets (leitura única, escrita em lote, cache, revisão, log) |
| `manifest.json` | Manifesto PWA com atalhos |
| `tests/` | Suíte de testes (cálculos, itens, modais, histórico, API, sync) |
| `plans/` | Planos e auditorias (o `006` documenta a v4.0) |

## Regras críticas

1. **A matemática financeira é o coração do app.** Qualquer mudança em VPL, CDI/Selic,
   milhas ou meta precisa de teste novo em `tests/` antes do commit.
2. **Não duplicar itens no histórico** ao editar uma simulação existente (já houve bug
   corrigido em `77ab52f`). A simulação editada deve substituir, não acrescentar.
3. Categorização de gastos é **aprendida por palavras-chave** e pode ser reclassificada
   à mão — preserve as regras do usuário.
4. **Ao publicar assets, suba as três versões juntas:** `APP_VERSION` e `SW_CACHE_NAME`
   no `index.html` **e** `CACHE_NAME` no `sw.js`. O `?v=` dos ícones no `<head>` também
   acompanha a versão. Divergência entre eles faz o celular rodar código velho.
5. **O app é a fonte da verdade das faturas: o Matrix puxa esses valores.** O contrato
   consumido por `../matrix/js/satellite-connectors.js` é `extraItems` (`{desc,val,de,ate}`),
   `overrides` (`"<desc>__<mIdx>"`), `simItems` (`{d,v,de,ate}`) e `profile.meta`.
   **Não renomeie nem remova essas chaves** sem atualizar o Matrix no mesmo commit.
6. **Banco de dados = planilha `Backup`, colunas A:D** (`chave`, `valor_json`,
   `atualizado_em`, `registros`). A linha `_meta` guarda `revision`/`savedAt` e é ignorada
   na leitura. Não mude o layout sem migração.
7. **O backend é publicado à mão.** Alterar `apps_script.gs` no repositório **não** altera
   o Apps Script em produção: é preciso colar na planilha e implantar uma nova versão.
   Sem isso, `ping` responde `1.x` e os recursos da v2 ficam inativos (o app continua
   funcionando em modo compatível). **A versão atual do script exige token**: sem
   `SHEETS_SECRET_TOKEN` ela recusa tudo (antes abria sem token). Ao reimplantar, configure
   o token nas Propriedades do Script e nos dois apps (Faturas e Matrix).
8. **Privacidade não pode virar dado.** `showToast` é
   `(msg, ms|variant, variant, action?)` — o 4º parâmetro aceita `{label,onClick}` para o
   botão de ação no toast. `fmtBRL` mascara quando `privacyOn`, então rótulos **persistidos**
   (ex.: `simLabel`) usam `fmtBRLraw`. Nunca grave string mascarada no Sheets/localStorage.
9. **URL do Apps Script é validada, não confiada.** `normalizeGasUrl`/`isValidGasUrl`
   (regex `https://script.google.com/macros/s/<id>/exec`) barram envio com URL inválida —
   antes um `fetch('Matheus')` resolvia como 404 opaco e o app marcava "salvo" sem gravar.
   A URL se propaga pelo `profile` da planilha; **o `gasToken` nunca é enviado** (fica em
   cada aparelho). `saveProfile` não pode voltar a gravar o token na nuvem.
10. **Simulação aplicada vira arquivada, não excluída.** `purchHist[i].archived` +
    `archivedAt` guardam o arquivamento; `appliedAt/appliedN/appliedPer/appliedStart/
    appliedGroup` guardam o vínculo com as faturas. Editar uma simulação **preserva** esses
    campos (não pode "desarquivar" sem querer). Arquivadas não entram na compra combinada
    (`getSelectedHistItems` as ignora), mas aparecem em “Arquivadas” com **Restaurar** e
    **Ver fatura**. O arquivamento viaja no `purchHist` sincronizado — não crie lista paralela.
11. **Compra combinada tem mês inicial explícito.** `comboStart` (null = automático) é
    passado como 4º argumento de `buildComboPlan(items, nMap, firstOpen, startOverride)`;
    quando definido, **todos** os produtos começam nele (limitado ao primeiro mês aberto).
    Só aceite mês aberto (`setComboStart` ignora fechado) e zere `comboStart` ao limpar a
    seleção ou inserir. Não volte a fixar `getFirstOpenMonth()` ignorando o override.
12. **UX: informação nunca é cortada.** Nada de `text-overflow: ellipsis` em textos
   informativos; alvos de toque ≥ 40 px no celular; conferir 1440, 768, 390 e 360 px sem
   overflow horizontal. Validado com Chrome headless via CDP (`_qa/` fora do repositório).
13. **Entrada + boletos é fluxo, não preço.** `getEntradaPlan()` valida entrada < valor à
   vista; `entradaPV(plan, mr)` desconta cada boleto em `i × intervalo/30` meses. Nesse
   modo `cPv = entradaPV(...)`, `cMi = 0` (sem milhas/float) e o `purchHist` guarda
   `entrada/boletos/boletoInterval`. A fatura inicial padrão é `getDefaultInvoiceMonth()`
   (após o dia 9 cai na fatura seguinte), e `_pMonthUserSet` preserva a escolha do usuário —
   não volte a usar a primeira opção do select como padrão.
14. **Replicação de parcelas tem teto de código.** O `max="60"` do input não impede
    digitar/colar 999: sempre passe o total por `clampRepTotal(raw, currentN)` antes de
    criar itens (sem isso o aparelho trava com centenas de lançamentos). A parcela final
    (`current === total`, ex. 4/4) **não** oferece botão de replicar — só daria erro.
15. **`showToast` escreve com `textContent`.** Nunca passe `esc(...)` para ele (a tela
    mostra `&amp;`); `esc()` é só para string que entra em `innerHTML`.
16. **A pílula "Instalar app" é `position:fixed`.** Fica em `z-index:90` (abaixo de
    `.modal-bg`=100 e `#toastWrap`=200) e o body ganha `has-install-pill` com
    `padding-bottom` no celular; sem isso ela cobre o último cartão e o rodapé dos modais.
17. **Cadastro de lançamento é para ler.** `.medit-row .desc-txt` quebra linha: não volte
    `text-overflow:ellipsis`/`nowrap` (a regra 12 vale também dentro do modal).

## Dívida técnica conhecida

- **Resposta do POST é opaca (CORS).** O Apps Script não envia
  `Access-Control-Allow-Origin`, então o app grava com `mode:'no-cors'` e confirma a
  gravação chamando `ping` depois (`verifyPush`). Uma API bidirecional de verdade exigiria
  um proxy com CORS.
- **Conflito é detectado por horário, não por CRDT.** Se a planilha for gravada com o
  relógio adiantado, o banner pode aparecer sem necessidade; o usuário escolhe a versão e
  o dado local não é descartado automaticamente.
- **Log de escritas não é auditado por usuário.** A API registra quando/ação/chaves/tamanho/
  revisão; não há identidade por dispositivo (`client` é informativo).
- **`BASE_ITEMS` ainda é dado embutido** das faturas reais (Out–Dez/2026 em diante). É
  histórico, não cálculo: substituir por importação real quando a planilha evoluir.
- **Cache do Service Worker é versionado por `CACHE_NAME`**, mas o app não tem `preload`
  de abas: a primeira abertura de uma aba pesada ainda renderiza no clique.

## Vizinhança (ecossistema)

- `../matrix` — consome as faturas via `js/satellite-connectors.js` (Nubank Matheus,
  Nubank Scarlet, BB).
- Gastos do cartão da Scarlet são lançados **só aqui** e chegam ao Matrix por satélite.
