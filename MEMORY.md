# Memória do Projeto: Parcelado a Vista (Faturas PWA)

Este arquivo é a memória viva e persistente do projeto, lida pelo agente em novos chats para manter o contexto das decisões tomadas, regras consolidadas e histórico de correções.

---

## 📌 Diretrizes Globais do Projeto
- **Arquitetura**: PWA Vanilla JS / HTML5 / CSS3 de arquivo único (`index.html`) com zero dependências de build ou bundlers externos (`node_modules`).
- **Testes**: Executados via runner nativo do Node (`node --test tests/**/*.test.js`), sem bibliotecas de terceiros (Jest/Vitest).
- **Offline First**: Service Worker gerencia cache estático (`sw.js`). Qualquer alteração estrutural no `index.html` deve ter a versão do cache incrementada.
- **Sincronização Google Apps Script**: Utiliza autenticação estrita (`SHEETS_SECRET_TOKEN`). Tokens placeholder são bloqueados por segurança.

---

## 📜 Histórico de Correções e Melhorias

### [2026-11-20] - v4.8.0: auditoria do código + passe de UX (desktop e celular)

**Contexto**: revisão dos commits 4.4.1 → 4.7.2 (tema Nexo, pilha de instalação,
replicação de parcelamentos, mês inicial da compra combinada, entrada + boletos).
Suíte de partida: **126/126**. Chrome headless via CDP (`_qa/parcelado/ux.js`) em
1440 / 768 / 390 / 360 px, todas as abas + modais.

**Bugs corrigidos**

1. **Toast com HTML escapado** (`commitReplication`): `showToast` usa `textContent`,
   então `esc(cleanItemName)` mostrava `&amp;` na tela. Removido o `esc()`.
2. **Replicação sem teto**: o `max="60"` do input não barrava digitação/colagem; `999`
   criava ~995 lançamentos de uma vez (travava o aparelho e estourava o localStorage).
   Criado `clampRepTotal(raw, currentN)` usado na prévia **e** no commit.
3. **Botão "Replicar…" em parcela já encerrada** (ex. `Tennis One 4/4`): abria a prévia
   só para exibir erro. Agora não aparece quando `current === total`.
4. **`?v=` do `js/faturas-data.js` congelado em 4.5.1** com o app em 4.7.2 — cache-busting
   ineficaz. Alinhado à `APP_VERSION`, e o teste de versionamento passou a cobrir esse asset.
5. **Offline quebrado na primeira instalação**: `js/faturas-data.js` não estava no
   `STATIC_ASSETS` do `sw.js` (a lista era do tempo do app de arquivo único). Adicionado
   ao precache.
6. **"Ganho inv." inflado pelo desconto**: `npv(cashRaw, …)` usava o preço **com** desconto
   como base do ganho, inflando o valor exibido no comparativo e no card do parcelado.
   Base trocada por `cashPrice` (o veredito já usava o custo real, não era afetado).
7. **Rótulo do gráfico anual sem milhar**: `'R$'+Math.round(total)` gerava `R$3418`.
   Agora `R$ 3.418` (com espaço e separador; sem centavos para caber na coluna).

**UX — celular**

- **Pílula "Instalar app" cobria conteúdo**: `z-index:2147483000` a colocava acima dos
  modais e dos toasts. Agora `z-index:90` (abaixo de `.modal-bg`=100 e `#toastWrap`=200),
  fica atrás do backdrop e o `body` ganha `has-install-pill` com `padding-bottom` de 84px
  no celular — o último cartão sempre pode ser rolado acima dela.
- **Nome do lançamento cortado no modal de editar fatura**: `.desc-txt` tinha
  `text-overflow:ellipsis;white-space:nowrap`. Agora quebra linha (`overflow-wrap:anywhere`);
  no 360px os nomes longos ocupam 2-3 linhas em vez de sumir (regra 12 do AGENTS).
- **Ruído de botões no modal**: a ação de replicar saiu das parcelas já concluídas e o
  botão ficou mais compacto (`padding 3px 8px`).

**UX — desktop**

- **Lista de faturas em 2 colunas** a partir de 1024px (`#faturasList` em grid; títulos de
  grupo, vazio e infoboxes ocupam a linha inteira) — em 1440px o app deixava ~500px de
  margem morta e exigia rolagem para ver Dez/2026.
- **`.wrap` para 1180px só a partir de 1280px**, mas `#tab-calc` e `#tab-cfg` ficam em
  960px: formulário não ganha nada com inputs de 560px de largura.
- **Gráfico anual** já estava em `.chart-scroll-wrap` (rolagem horizontal no celular),
  então o rótulo maior não estoura.

**Validação**

- Testes: **132/132** (6 novos em `tests/ux-guards.test.js` + 1 em `versioning.test.js`):
  `clampRepTotal`, limite na prévia de replicação, `showToast` sem `esc(`, pílula sob os
  modais com reserva de espaço, descrição sem reticências, `?v=` do `faturas-data.js`
  e precache do script de dados.
- QA CDP: 0 overflow horizontal em 1440/768/390/360 em todas as abas, 0 texto cortado,
  expressão de replicação conferida (999 → 60) e toast sem `&amp;`.
- **Versões**: app 4.8.0 · SW `faturas-pwa-v37` · `?v=` dos ícones e do `faturas-data.js`
  em 4.8.0.


### [2026-11-10] - v4.1: Comprometido 12m + compra combinada no histórico
- **Comprometido**: `getFaturasSummary()` agora soma os próximos 12 meses em aberto
  (antes 6) e o card mostra “12 meses à frente”.
- **Histórico multi-seleção**: cada simulação tem checkbox; 2+ selecionadas abrem a
  prévia “Compra combinada” com soma das parcelas mês a mês, pico, impacto na meta e
  seletor de parcelas por produto (`buildComboPlan`).
- **Inserção opcional**: o combinado pode entrar como `simItems` (📅 simulação,
  removível) ou como `extraItems` (💾 lançamento real/manual, contrato do Matrix) —
  ou ser fechado sem inserir (`addComboToFaturas` / `insertHistCombo`).
- **Versões**: app 4.1.0 · SW `faturas-pwa-v19`.
- **Planos 006–008 aplicados**: `isAuthorized` exige token não-padrão; `reclassifyItem`
  limpa todas as chaves de mês ao aplicar globalmente; `inferTargetMonthFromItems`
  pré-seleciona a fatura na importação. Suíte: **75/75**.
- **Atenção**: o `apps_script.gs` publicado continua com a versão anterior até ser
  reimplantado na planilha; com a nova versão, configure `SHEETS_SECRET_TOKEN` antes.

### [2026-11-04] - Implementação dos Planos 006 a 009
- **Segurança (Plano 006)**:
  - Removido fallback vulnerável em `apps_script.gs` que autorizava requisições quando o segredo era o padrão.
  - Adicionada suíte de testes em `tests/security.test.js`.
- **Categorização & Regras (Plano 007)**:
  - Corrigido `reclassifyItem(..., applyToAll = true)`: agora expurga todas as chaves específicas de meses anteriores/futuros (`mIdx::desc`), garantindo que a nova regra global prevaleça em todo o histórico.
  - Criada suíte completa em `tests/categories.test.js` cobrindo a hierarquia de 4 níveis de precedência.
- **Importação CSV/OFX (Plano 008)**:
  - Criada função `inferTargetMonthFromItems(items)` que analisa as datas das transações e pré-seleciona automaticamente a fatura correta de destino, respeitando o ciclo de fechamento.
- **Performance & Limpeza (Plano 009)**:
  - `toggleMonthCollapse` refatorado para alternar classes no DOM diretamente via `#marrow-{mIdx}` e `#mbody-{mIdx}`, eliminando o re-render total via `innerHTML` e evitando layout thrashing.
  - Removida função morta `delExtra`.
  - Cache do Service Worker atualizado para `faturas-pwa-v13`.

### [2026-11-01] - Conciliação e Anti-Duplicação de Extratos
- Implementada detecção inteligente de duplicatas (`exact` e `similar_val`) no modal de importação de faturas.
- Suporte a normalização de descrições e detecção de parcelamento inteligente (`01/10`, `1 de 5`).
