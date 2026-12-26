# Pendências do aa-findocs

As entregas estão no [histórico de versões](CHANGELOG.md). O [contexto técnico](CONTEXT.md) descreve o funcionamento atual e o [plano original](plans/revisao-v1.33.1.md) registra os critérios da revisão.

## Auditoria de 26/12/2026

- Calendário de renda projetada para 12 meses.
- Aprovação automática dos dividendos da Fidelity que batem com o esperado.
- Dividir `App.jsx` e `Transactions.jsx` e reunir as cores aos poucos, junto com outras mudanças.

O usuário descartou a etapa de confiabilidade (sincronização diária da Fidelity, cache de preços incompletos e data UTC em Dividends). Não propor de novo sem pedido.

O usuário confirmou em produção os dividendos da v1.35.5 e da v1.35.6: aviso ausente, sem duplicatas e STOR igual ao extrato.

## Vidro no celular

- Validar a parte 2 (v1.38.0, Holdings e detalhe do ativo) no iPhone do usuário.
- Parte 3: Performance. Depois, Dividends, Transactions, Contributions, Events, Planning e as janelas de filtro. Comparar item por item com a tela atual antes de aplicar.

## Validações da série 1.35

- Conferir na próxima sincronização autorizada as pendências com divergência de data, quantidade ou taxas antes de aprovar. A revisão mostra os campos extras que o SimpleFin fornecer ao tocar em uma operação. Os testes de conciliação usam dados fictícios.
- Avaliar uma série de retorno total do SPY com dividendos reinvestidos para uma comparação futura. A série atual acompanha o preço.
- Confirmar a configuração do Google no build e no servidor, o titular do feed e o suporte do Redis a scripts com múltiplas chaves. Testar sessão, expiração, revogação e contas separadas em ambiente isolado.
- Comparar contagens, IDs, vínculos e valores por moeda em uma cópia de teste com formato legado. Conferir o download e a restauração de um JSON sem senha, a compatibilidade com arquivos protegidos antigos e a reversão com a cópia anterior.
- Validar com o provedor as datas das taxas BRL, a série de preços e a conciliação do feed de mais de uma conta. Conferir o primeiro fechamento com o extrato e as diferenças pendentes.
- Verificar no Safari do iPhone os seis controles da barra inferior, a distância dos botões à Dynamic Island, as áreas seguras, teclado virtual, VoiceOver, zoom, troca de aba e downloads. Medir novamente a abertura com sessão e serviços reais.
- Planejar a atualização de Recharts 2 em uma entrega com regressão visual dos gráficos.

## Pendências anteriores

A integração vigente da Fidelity usa [SimpleFin](plans/simplefin-fidelity-feed.md). A proposta antiga de exportação automatizada e as etapas já concluídas foram arquivadas no histórico.

- STAG — valor por acao do evento fantasma excluido pelo fix acima (`77b4186`) parecia suspeito ($0.388 vs. ~$0.124/mes esperado); pode ser bug de agregacao separado, nao investigado a fundo porque o evento inteiro foi descartado pela correcao. Conferir quando o STAG de julho for importado via CSV real.

- **Validacao visual no iPhone real do fix de popover + do ajuste de `padding-top` do header (set/2026, v1.20.1):** o fix de clipping do popover (portal + clamp de viewport) e o aumento do `padding-top` do container raiz (Dynamic Island/blur do topo do Safari) foram implementados sem device de teste disponivel na sessao. Conferir visualmente no iPhone apos o deploy.

### Follow-ups — Fix de safe-area em pop-ups/modais/dropdowns (set/2026, v1.20.2)

- **Validacao no iPhone real pelo usuario pos-deploy.** Nenhum device de teste disponivel na sessao.
- **Menu "Change class ▾"** (`src/Transactions.jsx` ~linha 1675, `position: absolute; right: 0`) nao foi alterado — candidato a clamp horizontal se o usuario reportar corte na borda da tela.
- **`AllocationCSVImportModal` usa `100vh` no `maxHeight`** — considerar trocar para `100dvh` (evita a barra de endereco do Safari mobile contar como altura disponivel).
- **`ImportModal` perdeu um pouco de folga vertical em telas sem notch** (20px vs ~40px antes do fix) — cosmetico, nao bloqueante.

### Follow-ups — Fidelity Import: reconciliacao de trades + fee-as-tax + exclusao de cash sweep (set/2026, merge `e250acd`, v1.19.0)

- **26 linhas ja persistidas em `pending.unmapped` no Redis nao somem sozinhas.** O sync so faz append (`api/fidelity-pending.js:350-356`), nunca poda — a feature impede que elas VOLTEM depois de resolvidas, mas o usuario precisa dar Dismiss manual uma vez em cada uma das 26 linhas ja staged antes desta entrega. Nota de operacao, nao bug.
- **`TFLO`/`TIP` classificados como `Stocks` em vez de renda fixa** (`inferAssetClassForDelta`, faltam em `SF_FIXED_INCOME_ETFS`) — bug pre-existente, nao regressao desta feature (o caminho do delta ja classificava assim). **MOOT (v1.20.0):** `stockPositionDeltas`/`inferAssetClassForDelta` foram removidos — o caminho de delta que gerava esse erro nao existe mais.
- **`isTradeDescription()` duplica a lista de precedencia de branches de `mapOneTransaction`.** Hoje as duas listas sao identicas (comentado como tal), mas se um branch novo for adicionado a `mapOneTransaction` sem espelhar aqui, o resultado e drop silencioso ou dupla emissao. Sugestao do auditor: derivar as duas de uma unica tabela ordenada `(regex, handler)` pra que nao possam divergir por construcao. Ainda vale apos a v1.20.0 (a lista de branches continua existindo, so o branch de delta saiu dela).
- **Falta teste do caminho misto** (parte das linhas de um ticker resolvida pela Camada 1, parte pela Camada 2, no mesmo periodo). **SUPERSEDED (v1.20.0):** a v1.20.0 removeu o rateio proporcional da Camada 2 — ticker com 2+ trades nao resolvidos vai inteiro pra Unmapped, sem caminho misto a testar. Item encerrado.
- **Trade lancado manualmente antes do sync rodar** volta pra `unmapped` (delta chega a 0 -> bail). Comportamento de hoje, sem piora introduzida por esta feature; sem conserto possivel sem um `simplefinId` associado ao lancamento manual — so Dismiss.

### Follow-ups — Rebalance Suggestion: value-target classes + alvo ~$1.000 (set/2026, merge `c20d94c`, v1.17.0)

- **Sugestao de BRA Fixed Income exibida so em USD, sem linha auxiliar em BRL.** Nao foi pedido nesta entrega; considerar se o usuario achar o valor em dolar pouco acionavel na pratica (a conversao ja e feita via `usdBrlRate` em outros lugares do app).
- **`pickShareQty(price, resourceLimit)` nao se defende de `resourceLimit = NaN`** — devolveria `NaN`. Nao e bug vivo (o call site ja garante `gap > 0` finito e `remainingCash` nunca `NaN`), mas a funcao nao valida isso sozinha. Registrar como divida tecnica leve, nao priorizada.

### Follow-up — Bug fix asset class de holdings auto (ago/2026, merge `89e3055`, v1.16.6)

- **Dropdown de asset class do CSV Import de Holdings (`fromCSVImport && !hasTransactions`) nao seta `assetClassOverride`:** em `src/App.jsx` (~linha 5385, item 40/PR #115), o dropdown seta so `assetClass`, sem `assetClassOverride`. Se o ticker ganhar transactions depois com uma classe diferente, a nova precedencia de `resolveAssetClassFromTx` pode sobrescrever silenciosamente a escolha feita no CSV Import. Comportamento pre-existente, nao e regressao deste fix — nao priorizado.

### Follow-ups — Bug fix SimpleFin: compra/venda invertida por defasagem de snapshot (ago/2026, merge `de5338f`, v1.16.7)

- **Hardening multi-conta do guard "settled qty":** `stockPositionDeltas` roda POR CONTA, mas o novo `settledQtyByTicker` (assim como `netQtyByTicker`, ja documentado como limitacao) e global — soma transactions de todas as contas/corretoras do usuario. O comentario do arquivo ja reconhecia essa assimetria para o caso "ticker ausente do snapshot" (venda total nao detectada); esta entrega nao a estende ao caso "ticker presente com menos shares", que tambem poderia gerar sell fantasma numa configuracao multi-conta. Nao e a causa deste bug (usuario tem 1 conta Fidelity so) e nao ha dado real para testar — registrado, nao priorizado.
- **Poda de candidatos staged obsoletos:** o dedupe em `handleSync` (`api/fidelity-pending.js`) so ADICIONA; nada remove um candidato staged que o sync parou de regenerar. Um fantasma ja staged fica no pending para sempre, mesmo depois que o snapshot alcança o log de transactions (como os 12 candidatos deste bug). Precisa de uma politica de gatilho (ex: expirar candidatos nao vistos no sync mais recente) antes de implementar — nao priorizado.

### Follow-ups — ID sintetico para Bank Bonds sem CUSIP (jul/2026, sha `8b05eed`, v1.12.0)

- **Gerador de ID sintetico ausente na edicao inline da tabela de Transactions.** Existe no form de criacao manual e no parser CSV Fidelity; se o usuario precisar gerar um ID a partir da edicao inline de uma linha existente, tem que apagar e recriar. Nao priorizado.
- **Colisao de ticker entre dois bonds com mesmo cupom+vencimento mas emissores diferentes** gerariam o mesmo ticker sintetico (`shortName` distingue o emissor para efeito de match com SimpleFin, mas nao entra no ticker). Nao existe nos dados atuais do usuario; ticker permanece editavel manualmente como escape.
- **Migracao dos 11 bonds legados (com CUSIP real) para ID sintetico nao sera feita** — decisao explicita do usuario, continuam resolvendo via tela "Bond Matching".

### Follow-ups — Bank Bonds consolidacao Holdings/Performance (jul/2026, sha `400568e`)

- **Validar em producao se a `description` do SimpleFin e byte-identica a "Symbol Description" do CSV Fidelity para o mesmo bond.** A resolucao de ticker de redemptions (`descKey` via `extractBondMeta`) assume compatibilidade de texto entre as duas fontes — forte probabilidade (mesma instituicao), mas nunca confirmado com um par real observado. Validar apos o primeiro sync real pos-deploy: Holdings "valor principal" deve bater com Position Performance "Total Cost" (Bank Bonds), "Market Value (SimpleFin)" deve bater com "Current Value".
- **Bonds Bank Bonds inseridos manualmente (sem `couponRate`/`maturityDate`/`shortName`) continuam sem resolucao de ticker individual.** So bonds importados via CSV Fidelity tem os metadados necessarios para o match via `descKey`. Nao e um bug — e uma limitacao documentada, coerente com a decisao permanente de nao ter CUSIP no feed SimpleFin. Sem prioridade definida; considerar so se o usuario passar a inserir bonds manualmente com frequencia.

### Follow-ups — Bank Bonds "sumindo" do fluxo (jul/2026, sha `fe72fbe`)

- **Multi-conta Fidelity ainda sobrescreve em vez de somar** (ponto cego identificado na sessao anterior, ver "Observacoes levantadas" acima) — permanece em aberto, nao fazia parte do escopo desta entrega (item 3 tratou especificamente das 4 causas de bonds "sumindo", nao do caso de multiplas contas). Nunca testado.
- **Janela de 44 dias do sync (`SIMPLEFIN_WINDOW_DAYS`) segue fixa** — decisao de produto confirmada nesta sessao, nao um item esquecido. Reconsiderar so se o usuario topar o trade-off de mais chamadas a Bridge do SimpleFin.

### Follow-ups — Resolucao de ticker em INTEREST (jul/2026, sha `747fcc2`)

- **Correcao retroativa de `bondIncome` ja aprovado no passado com ticker errado nao foi feita.** Cobre so transacoes novas a partir do deploy; dado ja persistido com o issuer como ticker fica como esta. Decisao ja tomada de nao fazer nesta rodada — se o usuario quiser, e uma sessao futura separada.
- **Edicao de ticker para linhas `dividend`/`tax` no card Fidelity Income nao foi adicionada.** Essas linhas ja resolvem corretamente hoje (o `ticker` extraido da description bate com o ticker real do ADR/acao) — fora de escopo por nao ser um problema observado.
- **Bonds inseridos manualmente (sem `couponRate`/`maturityDate`/`shortName`) continuam sem resolucao automatica de ticker de interest**, mesma limitacao ja documentada para redemptions (ver "Follow-ups — Bank Bonds consolidacao" acima) — coberto pelo dropdown manual no card "Fidelity Income".
- **Validacao empirica de producao ainda pendente:** assim como a resolucao de redemption via `descKey` (sha `400568e`), a resolucao de interest depende da `description` do holding SimpleFin ser compativel com a "Symbol Description" do CSV Fidelity — mesma pendencia de validacao pos-deploy, nao um gap novo.

### Follow-ups — Composition Evolution (jul/2026)

- **Testes formais para `computeCompositionSeries` e `computeBankBondsValueAt`:** o auditor validou com 3 casos ad-hoc (agregacao por classe, conversao FX BRA, candle ausente, input vazio) fora do suite; nao foram incorporados a `test/perf-history.test.mjs`. Nao-bloqueante, mas e um gap de cobertura para regressao futura.
- **Limpeza cosmetica de codigo morto:** campos `pos.lastBuyDate`/`pos.lastBuyNotes` em `positionRows` (`src/Performance.jsx`) ficaram calculados mas nao mais lidos apos a extracao do helper `computeBankBondsValueAt`.
- **Duplicacao de estilos inline em `CompositionCard`:** `cardHeaderStyle`/`cardBodyStyle` duplicados por o componente estar fora do closure de `PerformanceView` (forcado por escopo, nao preguica) — considerar consolidar se mais cards forem extraidos do closure no futuro.

### Follow-ups — Otimizacao de cache de dividendos (set/2026, merge `d818dd5`, v1.18.0)

- **`MAX_FRESH_PAYDATE_FETCHES` (5) e `TIMEOUT_MS` (12000) em `api/dividends.js` nao foram tocados de proposito:** o primeiro e um throttle de risco de 429 no Polygon free tier; o segundo trocaria completude por velocidade no pior caso. Mudar qualquer um exige avaliar o trade-off separadamente.
- **Monitorar concorrencia Yahoo 3→6 pos-deploy:** risco baixo-moderado (Yahoo e keyless/nao-oficial) de 429/bloqueio sob carga. Reversao trivial (e so um numero) se aparecer no log.
- **Bug pre-existente, nao corrigido nesta entrega (nao e regressao):** o `useEffect` de load em `AporteQuinzenal.jsx` (~linhas 708-763) nao tem flag `cancelled`/cleanup — `setDivLastMonth` pode disparar apos unmount do componente.
