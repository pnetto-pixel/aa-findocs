# CONTEXT.md — aa-findocs

## v1.39.0 · Vidro no celular, demais telas

- O usuário aprovou a parte 2 e pediu todas as outras telas de uma vez.
- `surface`, `surface-head`, `surface-body` e `inset` valem em todo o app, até 820 px. Um card novo deve
  usar uma dessas classes, junto com o estilo inline do desktop. `attention` mantém o tom dourado de pendência.
- `popup` e `filter-panel` usam `backdrop-filter`, porque abrem sobre conteúdo. `dialog` marca janelas com
  formulário ou tabela e fica sólido. `tab-line` marca botões que só têm a linha de baixo.

## v1.38.0 · Vidro no celular, parte 2

- O usuário aprovou a parte 1. A parte 2 cobre Holdings e o detalhe do ativo.
- As classes `surface`, `surface-head`, `surface-body` e `inset` marcam os cards. As regras ficam em
  `portfolio.css`, até 820 px, com `!important` porque o desktop usa estilos inline.
- Os cards não usam `backdrop-filter`: atrás deles só existe o fundo escuro, e o filtro pesaria na rolagem.

## v1.37.0 · Vidro no celular, parte 1

- O usuário escolheu o nível de vidro **Balanced** e a entrega por partes. A parte 1 cobre a
  barra inferior e o topo. Holdings, detalhe do ativo e Performance vêm depois.
- Regra do usuário: nenhum elemento sai sem dizer onde a informação passa a ficar ou sem
  perguntar antes. Mostrar sempre antes e depois.
- O vidro é um `<span className="glass">` dentro do controle, porque `button::after` é a área
  de toque. Só existe até 820 px. **Reduzir Transparência** usa fundo sólido.
- O Safari não aplica filtros SVG em `backdrop-filter`. A distorção de lente da Apple fica de fora.
- Até 820 px, `.masthead` usa `display: contents` para `.account-tools` ficar `sticky` na página toda.
- Validar no iPhone: distância até a Dynamic Island e a barra de gestos, e fluidez da rolagem.

## v1.36.1 · Leitura e toque no iPhone

- Tamanho mínimo de texto: 11 px. Um teste de navegador percorre cinco telas.
- A área de toque dos botões vem de `button::after` em `portfolio.css`. Não usar
  `::after` em um botão para desenho sem rever essa regra.
- Safari não desenha pseudo-elementos em caixas de seleção. Envolver a caixa em
  `<label className="check-hit">`.
- Fontes em `src/fonts.css`, com os arquivos dos pacotes `@fontsource-variable`.

## v1.36.0 · Variação do dia e cores do Delta

- `dayChange` em `src/lib/holdingsAllocation.js` é a única fonte da variação do dia: total,
  classes e posições agrupadas. A base é o valor no fechamento anterior. A média
  ponderada pelo valor atual, usada antes, podia ter sinal contrário ao dos dólares.
- `driftColor` em `App.jsx` colore o Delta pelo sinal. Não voltar ao ranking dos 10
  maiores e menores: com até 10 linhas tudo ficava vermelho.
- Decisões do usuário: manter a ordem atual da tela Holdings, com a lista fechada
  abaixo dos gráficos, e não criar o ícone PNG para a Tela de Início.

## v1.35.6 · Pagamentos públicos conhecidos

`lib/dividend-known-payments.js` completa o que as fontes automáticas não
retornam: datas de pagamento que faltam e, para ativo fora da bolsa (STOR),
também o valor por cota. A quantidade continua vindo das operações. Para incluir
um novo caso, confirmar valor e data em fonte pública ou no extrato.

## v1.35.5 · Cobertura do histórico de dividendos

Os zeros de dezembro de 2025 vistos na v1.35.3 (TFLO e outros) foram reproduzidos com
dados fictícios. O cache semanal de datas do Polygon vencia, a consulta não
voltava a tempo e a API excluía os pagamentos sem data. O ano atual seguia correto
porque vem dos créditos da Fidelity. O histórico da v1.35.4 evita a repetição.

- `meta.coverage` separa `failed` (fonte sem resposta), `unknown` (símbolo que o Yahoo
  não reconhece), `unconfirmed` (mais de 45 dias após a data ex, sem data de pagamento)
  e `awaiting` (recente). Só `failed` e `unconfirmed` geram aviso. Uma resposta vazia do
  Yahoo é válida: o ativo não paga dividendos. CUSIPs não são consultados.
- `reconcileDividendPayments` associa cada crédito da corretora a um pagamento, pela
  data mais próxima. Não voltar à exclusão por mês: o TFLO paga duas vezes em dezembro.
- O direito ao dividendo usa a posição da véspera da data ex.
- O Polygon só é consultado para ativos com pagamento sem data, no máximo 5 por
  requisição. Uma consulta que não resolve a data é repetida após 6 horas.
- A Fidelity exporta períodos antigos por trimestre. O usuário não vai importar o
  passado inteiro, então o histórico depende das fontes externas e do Redis.

## v1.35.4 · Continuidade do histórico de dividendos

O cálculo de `POST /api/dividends` guarda no Redis as datas de pagamento e os
valores públicos por cota dos dividendos passados que conseguiu resolver. O
histórico por ticker complementa as consultas a Yahoo, Polygon e Finnhub quando
alguma fonte omite um pagamento ou o cache semanal de datas expira. A API usa
as operações atuais para recalcular a quantidade elegível na data ex e dá
prioridade aos créditos importados da corretora. Uma data ainda desconhecida
deixa o histórico sinalizado como parcial até a consulta ou a importação.

O teste de regressão usa os valores de TFLO de 4 e 24 de dezembro de 2025.
Pagamentos que ainda não constam do livro e nunca foram resolvidos pelos
provedores podem ser recuperados por **Transactions → Sync & Import → Fidelity**,
com o CSV **Accounts History** e a opção **Append**. O SimpleFin consulta os
últimos 44 dias. O histórico da conta em produção requer conferência com o extrato.

## v1.35.3 · Revisão de operações do SimpleFin

As compras e vendas do SimpleFin chegam sem notas automáticas. A revisão da fila omite a coluna Notes e, quando o feed envia campos adicionais, eles aparecem ao tocar na linha. A aprovação já salva as operações do SimpleFin sem notas. O histórico aprovado continua com suas anotações.

## v1.35.2 · Rótulos da barra inferior

Os rótulos curtos aparecem conforme o espaço disponível. O nome completo de cada destino continua disponível para leitores de tela. A suíte verifica o encaixe também com a fonte padrão do sistema.

## v1.35.1 · Controles e filtros

No celular, Events e Planning ficam nos três pontos verticais no fim da barra inferior. Performance concentra a cobertura, as listas de dados ausentes e o estado da renda no ícone de informação.

Os seletores de filtro usam o mesmo componente. A lista de tickers abre com cada classe recolhida. A caixa ao lado da classe inclui ou exclui todos os seus tickers. Quando um ticker mudou de classe no histórico disponível, a lista usa a classificação mais recente desse conjunto de dados. Em Performance, o botão Apply filters atualiza os gráficos depois da seleção.

## v1.35.0 · Navegação, arquivos e conciliação

A v1.35.0 introduziu cinco destinos na barra inferior e abriu Events e Planning por **More** ao lado do título. O topo no celular soma espaço à área segura do dispositivo. O resumo de Holdings contém o valor e a meta. Uma avaliação incompleta ainda exibe um alerta e suspende o histórico mensal. A lista de ordens do Rebalance continua usando as mesmas regras de orçamento e arredondamento.

A versão anterior passou a usar a conta da corretora na identidade do pagamento. Registros do SimpleFin aprovados antes disso podiam ter apenas o ID do lançamento. `reconcileIncome` considera os IDs da fila, do histórico e do lote recebido. A associação de um ID antigo a uma conta única ocorre em memória. Quando falta o ID do provedor, só uma correspondência individual por data, ativo, tipo, moeda e valor pode dispensar a revisão. Coincidências ambíguas permanecem pendentes e desmarcadas. O servidor filtra também a fila antiga na leitura, sem modificar o histórico.

O sync recalcula as pendências das operações vistas no lote, respeitando dispensas e mantendo as demais. Uma venda registrada em uma linha pode corresponder à soma exata das execuções identificadas no mesmo dia e conta, com o mesmo ativo e moeda, até três dias da data registrada. O cálculo admite o bruto e o líquido das taxas registradas. Havendo dúvida, a fila apresenta a operação próxima para comparar. **Dismiss** oculta o aviso, preservando o lançamento.

## v1.34.1 · Abertura de carteiras anteriores

Ao vincular ou desvincular uma recompra, o editor anterior gravava `harvestRebuySaleId: ""` junto da lista `harvestRebuySaleIds`. A validação introduzida na v1.34.0 recusava o livro inteiro nessa situação. A leitura e as requisições aceitam esse marcador apenas no campo singular opcional. A lista de vendas permanece intacta e novos ajustes usam `null` no campo antigo. A leitura não requer migração nem regravação do Redis.

Falhas na abertura indicam a seção afetada. Apenas códigos predefinidos chegam à mensagem na tela. Dados incompletos, identificadores obrigatórios vazios e lançamentos inválidos continuam bloqueando a gravação. O teste de regressão usa registros sintéticos com múltiplas vendas, vínculos removidos, rendimentos e splits. Ele verifica a preservação da cópia original, o backup e o controle de concorrência.

## v1.34.0 · Integração em 21 de dezembro de 2026

Este bloco descreve a versão 1.34.0. Os registros abaixo preservam o contexto das versões anteriores. Consulte o [README](../README.md) para ambiente e recuperação, o [histórico](CHANGELOG.md) para entregas e o [roadmap](Features_Roadmap.md) para validações pendentes.

### Sessão e escopo dos dados

- `/api/session` cria, consulta e encerra sessões de 12 horas. `lib/auth.js` verifica tokens Google com `jose`, chaves públicas, emissor, audiência, expiração, e-mail verificado e `sub`. O identificador do Google fica associado à chave existente daquela carteira no Redis. Divergências exigem revisão. A carteira por senha continua separada. Não houve migração em massa ou união de contas.
- O servidor envia `__Host-portfolio` com Secure, HttpOnly e SameSite=Lax. `src/lib/apiClient.js` envia o contexto opaco da sessão para detectar trocas de conta entre abas. Escritas exigem mesma origem e corpos JSON. Há limites por IP no login, por carteira nas APIs e por lote. Erros de acesso encerram a sessão local. Sem confirmação do logout pelo servidor, o app tenta concluí-lo na próxima abertura.
- O servidor calcula o papel e valida o convite em cada requisição. **Revoke** encerra o acesso e preserva o histórico. A exclusão é uma ação separada com confirmação do e-mail. Contas habilitadas pelo ambiente ficam protegidas. O feed pertence ao administrador configurado em `SIMPLEFIN_OWNER_EMAIL`, com seleção automática apenas quando existe um único administrador.
- Os saldos, transações e caches de resultados deixam de ser gravados no navegador. A inicialização limpa credenciais e caches legados. Permanecem preferências locais de visualização, como a máscara, dicas de rolagem e marcadores de troca de sessão. A chave antiga `holdings` não é usada para preencher uma conta vazia ou indisponível. O app só oferece baixar ou remover essa cópia quando os IDs e tickers das posições fora do sistema coincidem com o Redis. A coincidência não comprova propriedade. Em dispositivos compartilhados, trate um arquivo legado como dado sensível.
- O servidor distingue ausência, conteúdo inválido e indisponibilidade. Holdings e Transactions exigem a versão lida, inclusive `null` na primeira criação. As gravações comparam o registro inteiro no Redis. O erro 409 abre a revisão das diferenças antes de reaplicar o rascunho. Uma sincronização só publica sugestões se o histórico usado para calculá-las continuar vigente. A aprovação do feed compara fila e livro antes de salvar ambos juntos. A identidade de uma transação considera a origem, a conta e o ID. Correspondências incertas de operações antigas exigem conferência.

### Como interpretar a carteira

- **Holdings** usa os preços e o câmbio atuais e inclui posições manuais e caixa. Um histórico mensal de patrimônio exige posições e transações confirmadas e avaliação completa, incluindo DELL. As sugestões de compra não enviam ordens.
- **Transactions** mostra compras menos vendas pelo produto da quantidade pelo preço, por moeda, com taxas separadas. O saldo de compras representa operações a preços históricos e não mede o patrimônio ou o lucro. A quantidade líquida aparece com filtro explícito de ativo. Uma mudança de classe invalida os resultados dependentes. Em telas estreitas há lista expansível e acesso à tabela. As telas usam leituras compartilhadas de transações, com invalidação ao salvar ou voltar ao app.
- **Contributions e Performance** usam BRL por USD. A taxa da operação tem prioridade sobre a referência histórica da data. Lacunas de câmbio deixam o cálculo correspondente pendente e preservam os meses afetados. O valor atual da carteira usa a cotação atual.
- **Performance** considera a exposição ao fechamento anterior, inclusive no dia de uma venda integral. O retorno com renda encadeia os retornos diários com os recebimentos líquidos elegíveis. Renda sem base inicial impede o cálculo correspondente. A diferença em pontos percentuais subtrai a variação do preço do SPY do retorno da carteira no período. **Include net income** inclui os recebimentos líquidos da carteira nessa comparação. A série do SPY exclui dividendos. **Trade XIRR** usa compras, vendas, taxas e valor final dos ativos cobertos. A carteira inteira precisaria de um histórico confiável de fluxos externos.
- **Planning** guarda por conta os saldos e as variações de preço e câmbio informados a partir do extrato, em USD, mais os fluxos confirmados e custos adicionais. Depósitos menos retiradas formam o fluxo externo. Transferências internas e vendas que financiam compras ficam fora desse fluxo. Juros, dividendos, retenções e taxas vêm dos lançamentos. A diferença entre fechamento observado e calculado permanece explícita. O mês em andamento, meses incompletos e divergências ficam provisórios.
- A meta anual considera a renda líquida registrada nos 12 meses encerrados e indica a cobertura revisada. As janelas de 30, 90 e 365 dias são cumulativas e usam o principal dos títulos ainda em carteira. A revisão fiscal sinaliza lotes e recompras por ticker nos registros disponíveis. A cobertura de outras contas e de ativos equivalentes pode ser incompleta.

### Recuperação e testes

`/api/holdings?resource=backup` exporta o esquema 1 com oito seções. Inclui posições, livro com renda, splits e vínculos, dois históricos mensais, alertas lidos, preferências, planejamento e conciliação do titular. Desde a v1.35.0, o download e a recuperação geram JSON legível sem senha. O único seletor de restauração aceita também o arquivo antigo de posições, com prévia específica, e o antigo arquivo criptografado mediante a frase original, processada no navegador. O arquivo exclui dados brutos dos provedores, rascunhos, caches e credenciais. O limite para o backup completo é 3,9 MB. O servidor valida o esquema e a conta dos arquivos completos. Uma alteração entre a prévia e a confirmação invalida a restauração. O navegador inicia o download de recuperação, mas a persistência do arquivo no dispositivo precisa ser conferida.

A validação local da v1.34.0 passou em 138 testes de lógica e API e 16 de navegador. A suíte usa dados fictícios e cobre concorrência, troca de conta, venda integral, renda, câmbio, conciliação e restauração. Playwright verifica o build com APIs simuladas, duas abas, telas de 320, 375 e 430 px, desktop, ampliação de texto e teclado. A homologação real permanece no [roadmap](Features_Roadmap.md).

Em uma comparação local com cinco aberturas novas por versão em Chrome a 375 px, 5 Mbps e latência de 80 ms, a mediana até aparecer o saldo de teste passou de 723 ms para 681 ms. É uma amostra pequena com serviços simulados. Após a confirmação da sessão, posições e histórico são lidos em paralelo. O JavaScript inicial comprimido com gzip passou de 134,88 kB para 113,00 kB ao comparar os builds com as mesmas dependências. Na abertura e passagem por Transactions, Dividends, Events, Contributions e Performance em sequência, as leituras de `/api/transactions` passaram de seis para uma. A medição de exibição do saldo é uma aproximação da prontidão da tela. Não mede a latência da produção.

---

## Última ordem e mínimo de Bank Bonds (v1.33.3)

A última ordem em ações ou ETFs pode arredondar para a próxima unidade inteira se o saldo da quinzena não for divisível pelo preço. O gasto projetado deve caber no saldo mensal de Contributions mais US$ 150, incluindo as compras sugeridas anteriores, sem ultrapassar US$ 2.000 por ticker. A tolerância vale no total do mês. A fila encerra ao completar a última ordem parcial. Uma ordem de Bank Bonds por valor exige pelo menos US$ 1.000 tanto no Dynamic quanto no Standard. O mínimo específico do instrumento pode ser maior. No Dynamic, a denominação configurada é aplicada antes de validar o mínimo.

## Valor das transações e recompras com várias vendas (v1.33.0)

**Value** aparece depois de **Price** na tabela de Transactions e calcula quantidade × preço, sem taxa. O rodapé calcula compras menos vendas por moeda nas linhas que passaram pelos filtros. A máscara cobre os valores individuais e totais.

O editor **Tax** de compras permite selecionar várias vendas **HARVEST** do mesmo ticker e moeda, na data da compra ou antes. O cálculo de aportes aplica os saldos líquidos das vendas selecionadas da mais antiga para a mais recente até cobrir o custo da recompra. Só o excedente entra em Contributions e consome o orçamento de aporte do Rebalance Dynamic. Vínculos antigos de venda única carregam como uma seleção, e o CSV preserva vínculos antigos e múltiplos.

Ao aprovar uma operação do SimpleFin, o livro de transações grava **Notes** em branco. As descrições de reconciliação ficam disponíveis na fila de aprovação. Para Bank Bonds, cupom, vencimento e emissor ficam nos campos próprios e acompanham a exportação CSV. O cálculo de juros também lê o formato histórico em **Notes**.

## Selo REPURCHASE em Transactions (v1.32.1)

Na coluna **Tax**, compras vinculadas a uma venda marcada como **HARVEST** do mesmo ticker exibem **REPURCHASE**. Toque na célula para escolher, consultar ou remover a venda associada em **Funded by harvesting sale**. Contributions desconta da compra até o saldo líquido disponível da venda. O Rebalance Dynamic usa o saldo de aporte calculado com esse desconto.

## Dynamic sequencial (v1.32.0)

A fila usa uma única leitura do delta atual do AA Ex-DELL (peso atual menos alvo normalizado, incluindo Cash na base). Cash e DELL não recebem ordens. Cada ticker elegível recebe a maior compra que cabe simultaneamente em US$ 2.000 e no saldo da quinzena, mesmo se ultrapassar o alvo. A fila segue do delta mais negativo ao positivo mais próximo de zero e aos demais positivos em ordem crescente. Posições do mesmo ticker compartilham uma ordem. Empates seguem a chave estável do ativo. Exclusões, proteção de wash sale, lotes inteiros e denominações/mínimos de renda fixa permanecem. O saldo pode sobrar se não houver lote admissível. O peso pós-compra no detalhe do ticker continua usando a base investida Ex-DELL sem Cash, identificada no detalhe. A estratégia substitui a reclassificação por unidade e os antigos tetos por desvio de classe/ativo.

## Dynamic por delta (v1.31.0)

A cada sugestão o teto acumulado por ticker é US$ 2.000. O denominador do ranking inclui a carteira investida Ex-DELL e o orçamento da quinzena. Cada lote vai para a posição elegível com o delta mais negativo (peso simulado menos alvo). Se nenhum déficit comportar outro lote, vence o menor excesso após comprar o próximo lote. Empates seguem ticker e ID. A interface mostra o peso final usando o montante efetivamente alocado. A renda fixa por valor respeita mínimo, denominação e déficit. Permanecem os limites de classe/ativo e as quatro tentativas progressivas abaixo de 95%. Cada tentativa tem um teto de 250 mil iterações; passos consecutivos com o mesmo vencedor podem ser agrupados. A estratégia anterior serve como referência nos testes. Na simulação de US$ 6.460,68 com deltas fictícios, o gasto subiu de US$ 6.235,20 para US$ 6.435,42; nos cenários de 40 e 60 posições o gasto caiu de US$ 4.996,46 para US$ 4.989,01 e de US$ 9.997,13 para US$ 9.981,46.

## Trocas entre ordens (v1.30.6)

Depois da seleção da cesta, o Dynamic testa transferências entre pares de ativos elegíveis por cotas. Reduz uma ordem e aumenta ou abre outra, comparando quantidades inteiras próximas do mesmo valor financeiro, com blocos de uma a três cotas em qualquer ponta. Usa o valor investido após as compras para calcular todos os desvios. Aceita uma troca se reduzir a soma dos quadrados dos desvios individuais sem aumentar o erro absoluto agregado de classe nem o maior excesso entre posições compradas. Preserva o gasto mínimo da cesta inicial desta etapa, o orçamento, as exclusões e os limites de compra. A renda fixa por valor permanece na cesta durante as trocas. A busca determinística é limitada a quatro rodadas e 2.000 avaliações por sugestão.

## Concentração das compras (v1.30.5)

Após selecionar a cesta, o Dynamic testa até quatro tetos menores para o excesso individual sobre o alvo (0%, 25%, 50% e 75% do maior excesso da cesta inicial no modelo). Escolhe a primeira alternativa que reduz o maior excesso de peso projetado entre as compras sem piorar os erros agregados do modelo por classe e ativo. A redução de gasto permitida é de até 0,5% do orçamento, preservando 95% de utilização se já alcançados. Se nenhuma alternativa passar, mantém a cesta. O detalhe do ticker exibe peso projetado e alvo entre os ativos investidos Ex-DELL; o denominador projetado inclui apenas as compras sugeridas.

## Segunda tentativa do Dynamic (v1.30.4)

Se a cesta original investir menos de 95% do saldo, o Dynamic testa até quatro incrementos iguais na tolerância por classe e por ativo elegível com cotação. A folga adicional máxima por limite é o menor entre 0,50% da carteira investida Ex-DELL após o aporte e 30% do orçamento da quinzena. A busca para no primeiro nível testado que alcança 95%. Se nenhum alcançar, prevalece o maior gasto encontrado, com preferência pelo menor nível em empate. A busca é heurística. Mantém o limite de erro agregado inicial, as exclusões, a proteção de wash sale e as denominações e limites individuais da renda fixa por valor.

## Utilização do saldo da quinzena (v1.30.3)

No Dynamic sem Cash, a penalidade marginal por dólar restante acima de 5% do orçamento passa de 3 para 5 (1 + 4). Assim, uma compra admissível pode compensar o custo marginal combinado de classe e ativo (3 + 1). Abaixo desse limiar o peso continua 1. Permanecem os tetos de desvio, as exclusões e a restrição de erro agregado. A utilização de 95% é uma preferência, sujeita a esses limites. O Info do Dynamic mostra o orçamento utilizado como entrada e o saldo não investido.

## Renda registrada em Contributions

Na v1.30.2, Contributions soma dividendos e juros registrados em Transactions pela data de crédito do mês anterior e desconta o imposto retido. Histórico carregado sem lançamentos vale zero. Uma alteração no total em relação ao plano salvo gera aviso ao salvar o novo cálculo. Estimativas externas permanecem na aba Dividends.

## Cobertura de dividendos do plano mensal (v1.30.1)

Contributions avalia a cobertura do mês anterior em vez do cache global
de datas de pagamento. Eventos posteriores ao período não bloqueiam o plano.
Datas desconhecidas que podem afetar o mês e falhas em dados relevantes
mantêm Provisional. O Info mostra o ticker e as datas ex-dividendo sem
data de pagamento ou indica falha na consulta ao histórico. Desde a v1.30.2, o Dynamic usa o saldo da quinzena com o valor de
dividendos disponível, mesmo provisório. Uma falha sem valor disponível ainda
bloqueia a sugestão. O snapshot distingue zero conhecido de indisponibilidade.
Em snapshots provisórios antigos com zero, Contributions precisa atualizar essa informação. O cache da resposta inclui a data local do cliente.

## Vendas DELL do mês anterior em Contributions (v1.30.0)

A partir de dezembro de 2026, `DELL sale (last month)` mostra a soma automática
das vendas DELL registradas em Transactions no mês calendário anterior. A soma
usa o valor bruto (quantidade × preço, antes das taxas) e é zero quando não
há vendas. Dezembro usa as vendas de novembro, e janeiro usa as de dezembro.
O mês de origem aparece no Info. A linha é somente leitura a partir de dezembro.

O valor entra no plano mensal, nas metas quinzenais e no snapshot do mês atual
com `dellSaleMode: "previous-month"`. O valor manual de novembro (US$ 7.920
na transição, ou o valor salvo pelo usuário) permanece no histórico. O snapshot
corrente usa o cálculo automático mesmo se a versão anterior já tiver gravado
um valor manual para esse mês.

## Legenda Ex-DELL (v1.29.4)

Allocation mostra tickers e nomes de classes na legenda, em vez de IDs
internos. Ativos e classes com valor conhecido igual a zero e sem target
ficam ocultos. Posições com meta, saldo ou valor desconhecido continuam
visíveis. Nomes longos podem quebrar linha no celular.

## Dividendos no plano mensal (v1.29.3)

Contributions mostra o valor disponível com o status Provisional enquanto a
consulta das datas de pagamento estiver incompleta ou a atualização falhar
com dados em cache. Unavailable indica uma falha sem valor disponível. O
snapshot provisório continua sinalizado para impedir que o rebalanceamento
dinâmico o use como orçamento definitivo.

## Resumo de Holdings no escopo Ex-DELL (v1.29.2)

Em Ex-DELL, Total Value mostra o valor e a contagem de posicoes sem DELL e o
total dos targets normalizados, incluindo Cash. O KPI diario de Allocation e
identificado como Ex-DELL e usa apenas as posicoes desse escopo com cotacao
e fechamento anterior. O S&P continua sendo o mesmo benchmark. Sem valores
suficientes, o resumo mostra indisponibilidade. Snapshots de patrimonio
continuam usando o total do portfolio. No celular, os controles de escopo
e agrupamento ficam na mesma linha com rotulos abreviados. Exclusions
mostra os tickers e classes ativos separados por virgulas, inclusive com
o menu fechado.

## Card de rebalance compacto (v1.29.1)

- O card usa botoes Standard ($1K) e Dynamic Ex-DELL, um menu de exclusoes
  pesquisavel e o total de compras em verde no canto inferior direito. O
  menu mostra so tickers com target positivo e classes com algum target
  positivo no universo Ex-DELL sem Cash. Exclusoes e protecao de wash sale
  continuam sincronizadas; exclusoes salvas ficam ocultas quando o target
  correspondente deixa de existir.
- Dynamic usa sempre o saldo do periodo de contribuicao atual para limitar
  compras. O calculo normaliza somente os targets fora de DELL e Cash. A base
  de avaliacao e o valor investido nesse universo mais o orcamento do periodo,
  com o objetivo de alocacao para uso integral. Cash nao afeta os gaps, os
  limites de compra ou a pontuacao da carteira; o grafico de Asset Allocation
  continua incluindo Cash. Pesos de erro, limites de overshoot, lotes inteiros
  e busca com refill seguem a v1.29.0.
- Modos de orcamento e fontes de fundos foram removidos do card. Registros
  antigos dessas preferencias continuam compativeis com a API e ficam sem
  efeito na tela atual. Standard volta ao campo manual opcional e mantem
  as regras originais de compra. Detalhes do periodo ficam em Contributions;
  dados de contribuicao incompletos ou transacoes indisponiveis impedem
  recomendacoes dinamicas.

- O seletor Ex-DELL tambem controla Portfolio Map, Holdings, Standard e a
  lista de Tax Harvesting no dashboard. O mapa e os filtros de classe usam
  as posicoes do escopo. A lista de Holdings (incluindo Cash) usa os pesos e
  gaps Ex-DELL para os detalhes e a ordenacao. Standard usa os mesmos pesos;
  Dynamic continua sempre Ex-DELL sem Cash. Alternar para Total Portfolio
  restaura DELL e os pesos originais. Os editores de target continuam
  trabalhando com os percentuais gravados, e o snapshot de patrimonio
  continua somando todo o portfolio.

## Holdings Ex-DELL e Dynamic Rebalance (v1.29.0)

Nesta secao, os controles de orcamento e fonte descrevem a v1.29.0; ver a simplificacao acima.

Regra permanente de arquitetura: Redis sob a identidade autenticada e a fonte
autoritativa de dados financeiros e preferencias persistentes. Mudancas devem
sincronizar entre dispositivos pelo fluxo autenticado. Armazenamento do browser
pode funcionar como cache ou estado de sessao, sem autoridade. Para novos
recursos, prefira reutilizar endpoints e proteja escritas concorrentes com
revisoes e compare-and-set atomico. Ver tambem [CLAUDE.md](../CLAUDE.md).

- Allocation abre em Total Portfolio / By Class na ausencia de preferencias.
  Ex-DELL exclui apenas DELL, inclui Cash e normaliza os targets restantes. A
  tela deriva valores e gaps, sem editar holdings ou targets. Valor ou cambio
  faltando deixa os pesos efetivos indisponiveis. Saldos negativos aparecem na
  legenda, sem fatias negativas no donut.
- Standard ($1K) continua padrao, com New Contribution e campo opcional em
  branco. Usa a mesma ordem, banda $900–$1.100, excecao de uma cota acima da
  banda e tratamento value-only. A selecao explicita de Existing Cash fornece
  um orcamento finito sem aumentar o denominador.
- Dynamic usa Ex-DELL independentemente do grafico. O padrao Current
  Contribution Leftover usa a metade atual do plano (1–15 ou 16–fim do mes),
  incluindo o rollover existente. O resultado e limitado ao restante mensal,
  inclusive apos excesso de compras na primeira metade. Monthly Leftover usa
  todo o restante mensal. Custom Amount usa o valor informado e salvo pelo
  usuario. Available Cash usa a conta selecionada e exige Existing Cash.
- O orcamento automatico le apenas o snapshot do mes corrente no Redis e
  calcula o realizado com as transacoes atuais pelo mesmo helper de
  Contributions. O primeiro snapshot do mes e gravado pela aba Contributions.
  Sem snapshot completo, historico disponivel ou cambio necessario, o modo
  automatico aguarda. Contributions restaura fixed/extras do snapshot atual
  (ou ultimo plano anterior em um mes novo), preserva a regra manual DELL e
  protege escritas do plano com revisao. Rascunhos antigos que so existiam em
  `aporteConfig` local nao sao importados.
- Existing Cash limita compras ao saldo USD da conta selecionada. O
  denominador fica fixo e Cash cai pelo gasto estimado. New Contribution
  acrescenta o deposito inteiro ao denominador e deixa o residual em Cash.
  Um saldo insuficiente gera erro explicito, sem trocar fonte nem reduzir o
  orcamento. Gaps antes das compras ja incluem o deposito na simulacao.
- A pontuacao em pontos-base e `3*erro absoluto por classe + erro absoluto por
  holding fora de Cash + penalidade convexa de deficit + R +
  2*max(0,R-0.05*B) + numero de ordens`. R e o residual, B e o orcamento.
  As quebras do deficit sao 1/3 e 2/3 do gap inicial de cada elegivel, com
  peso 0,5 em cada quebra. A carteira final nao pode piorar a soma ponderada
  dos gaps absolutos em relacao a nao comprar. Overshoot por ativo: menor
  entre 50 bp e 25% do orcamento. Por classe: menor entre 25 bp e 15%,
  contando a partir da posicao atual para classe ja acima do alvo. Bank Bonds
  e BRA Fixed Income value-only recebem valores em USD ate o gap e aplicam
  minimo/incremento se o holding informar `purchaseMinimumUSD` ou
  `purchaseIncrementUSD`. Sem essa informacao, a sugestao e em centavos e
  precisa ser ajustada a denominacao real do produto.
- O modulo puro escolhe o melhor ganho marginal por dolar e reavalia os gaps
  depois de cada compra. Testa blocos de cotas perto das quebras da pontuacao
  para que a taxa fixa por ordem nao descarte compras de varias cotas. Remove
  cada uma de ate quatro ordens maiores, independentemente, refaz o
  preenchimento e mantem a melhor carteira. A busca tem limite fixo de
  avaliacoes. Nao promete solucao global. Usa cotacoes atuais disponiveis e
  arredondamento conservador de centavos; precos, cambio e custos na execucao
  podem diferir. A aplicacao so sugere compras.
- As preferencias usam `GET/PUT /api/holdings?resource=preferences` e a chave
  derivada `:holdings-preferences:v1`, separada de holdings/targets. O cliente
  recarrega no login, foco e Refresh All. Revisoes atomicas rejeitam alteracoes
  obsoletas e a UI pede nova leitura em falha de escrita. Existing Cash/
  New Contribution, modos, conta, custom amount, estrategia, grafico e
  exclusoes sincronizam entre dispositivos. Ticker e classe sao independentes
  e iniciam vazios. Wash sale inicia ligado, usa o WASH existente e pausa o
  calculo quando o historico nao esta disponivel. O aviso nao comprova
  conformidade fiscal.
- Validacao sintetica: fixtures pequenas com referencia por enumeracao
  exaustiva. Versoes de 40 holdings ($470k total, $5k de orcamento) e 60
  ($600k, $10k), ambas com DELL a $150k, usaram 99,89% e 99,71% do
  orcamento, respectivamente. Em Chromium, 25 execucoes por fixture deram
  medianas de 1,9 ms e 4,5 ms (p95 de 5,7 ms e 13,2 ms) para montar e resolver
  o modelo no ambiente de QA. Os testes de interface em 390 e 1280 px usam
  APIs simuladas e nao substituem verificacao em iPhone real ou Redis de producao.

## DELL manual no plano de Contributions (v1.28.0, nov/2026)

Decisao explicita do usuario: manter somente edicao manual do valor DELL, usando valor bruto (quantidade × preco), sem taxas e sem importar automaticamente vendas de Transactions. A estimativa de novembro nao foi cadastrada como transacao. A linha `DELL sale` permite editar/salvar/cancelar ou zerar; os totais mensal/quinzenal e o snapshot usam exatamente esse valor. Explicacoes ficam no InfoHelp.

Novembro/2026 inicia com US$ 7.920 (24 × US$ 330) para planejamento com caixa existente. Nao e uma venda registrada nem movimenta Cash. Um snapshot corrente legado sem `dellSaleMode: "manual"` usa esse valor de transicao, substituindo a antiga soma automatica. Depois do primeiro save automatico do snapshot, edicoes manuais, inclusive zero, prevalecem ao reabrir. Outros meses iniciam em zero; a partir de dezembro o usuario informa o valor bruto efetivo das vendas do mes anterior. Nao ha mudanca automatica para last month nem copia do valor planejado no mes anterior.

Persistencia no mesmo endpoint/store autenticado: snapshot ganha `dellSaleMode: "manual"`, com `dellSale` numerico como antes. A leitura restaura somente o snapshot do proprio mes; o campo legado global `aporteConfig.dellSale` e ignorado. Sem cache local novo nem endpoint novo. O componente e remontado na mudanca do mes local (timer/foco), descartando o valor/editor anterior. Snapshots de planejamento de meses encerrados permanecem intactos; a reconciliacao de `invested` existente continua funcionando.

Falha ao carregar historico impede autosave e permite Retry, evitando sobrescrever um valor salvo com default. Falha no PUT aparece com Retry e aviso para nao sair da tab antes de salvar. Como os demais campos do plano dependem de transactions/dividends, a edicao DELL aguarda essas fontes; falha de transactions impede gravacao. Edicoes novas ainda nao confirmadas pelo servidor podem ser perdidas ao fechar a tab; nenhum Redis real foi acessado nesta validacao.

Validacao: testes do endpoint real com auth/Redis simulados cobrem round-trip de 7.920, valor alterado e zero, preservacao do planejamento historico e reconciliacao somente do realizado; helpers cobrem transicao/virada do ano/inputs invalidos. Suites de capacity/extras/harvesting aprovadas. QA Chromium com API simulada em 390/1024px cobre edicao, cancelamento, validacao, zero persistido apos reload, Info, mascara, restore sem config local, falhas GET/PUT com retry e novembro→dezembro→janeiro sem carregar o valor anterior; sem erros de runtime. Build aprovado. Redis de producao e Safari real nao validados.

## Separadores monetarios no editor Tax (v1.27.2)

O editor Tax usa Intl.NumberFormat en-US para valores monetarios com agrupamento de milhares e duas casas decimais (ex.: -$1,234.56), preservando sinais de ganho/perda, USD/BRL e mascara. Aplica-se a previa de ganho/perda, preco do lote e valores das vendas no seletor de recompra. Alteracao somente de apresentacao; quantidades e calculos preservados.


## Ultima compra visivel em Recent purchases (v1.27.1)

Cada ativo em Recent purchases mostra `Last buy Mon DD` junto ao ticker e numero de lotes. A data vem da compra conhecida mais recente em priorBuys, inclusive compras com ganho ou cujas cotas ja foram vendidas; nao e inferida da data do lote negativo listado. O Info de Recent purchases mostra a data completa e o fim da janela anterior a venda, com explicacao de que a data para voltar a comprar apos uma venda com prejuizo depende da venda e aparece no WASH. Grupos fora de Recent purchases nao recebem essa etiqueta; totais e janelas nao foram modificados. Build e QA Chromium com mocks em 390/1024px aprovados, incluindo compra mais recente com ganho e fora dos lotes negativos listados.


## Quantidades parciais e selecao rapida no Tax (v1.27.0)

O editor Tax de vendas permite quantidade parcial editavel por lote, inclusive decimal, para reconciliar vendas antigas (ex.: DELL). O checkbox de cada lote preenche todo o saldo disponivel; desmarcar limpa a quantidade. `Select all` preenche todos os lotes disponiveis de uma vez e desmarcar limpa todos. Estado misto indica selecao parcial. Nao ha rateio/FIFO automatico nem truncamento para caber na venda: o usuario identifica os lotes conforme a corretora.

Ao salvar, cada quantidade deve ser finita, nao negativa e no maximo o saldo do lote, e a soma nao pode superar a quantidade da venda registrada. Se Select all exceder essa quantidade, o erro pede ajuste e nenhum dado e salvo. Quantidade menor que a venda continua permitida como reconciliacao incompleta, com aviso e lotes incertos ate completar. Ganho/perda acompanha a quantidade positiva informada; lotes desmarcados mostram a previa do saldo disponivel, com preco/taxas da venda registrada. Ordenacao recente primeiro e vinculos existentes preservados; recompra permanece com seletor original. Instrucoes no Info de Sold lots. Build e testes de saldo/taxas/guardas aprovados; QA Chromium com mocks em 390/1024px confirmou selecao individual/global, quantidades 1.25 e 0.75, validacao de negativos/saldo/total, ganho/perda proporcional e salvar/reabrir sem alterar vinculos antigos.


## Dividendos duplicados na virada do mes (v1.26.1)

Caso JPM: mesmo valor em 31/out (API, apenas Dividend History) e 02/nov (credito importado). A regra antiga de cobertura por ticker/mes nao os reconciliava. Mantida a cobertura mensal existente, `lib/dividend-reconciliation.js` acrescenta conciliacao entre meses distintos por ticker normalizado, total USD igual com tolerancia de um centavo e intervalo maximo de tres dias corridos. Pareamento um a um, priorizando menor distancia de data e valor; varios creditos do mesmo ticker/data sao somados para comparar a estimativa consolidada. Creditos importados nao sao removidos nem regravados.

O resultado unico preserva a data/valor do extrato, removendo apenas a estimativa externa correspondente; retencoes, juros, outros tickers/valores e pagamentos distantes continuam intactos. A conciliacao roda no endpoint compartilhado antes de totais/cache, cobrindo Dividends, Performance e Contributions. Dividend History e derivado: uma linha API nao e um registro persistido para apagar; pagamentos reais podem ser auditados em Transactions > Income History.

Cache do endpoint passa a v13 e o cache compartilhado do cliente a divCache:v2, impedindo respostas antigas duplicadas apos recarregar. Telemetria adicional `meta.crossMonthPaymentsReconciled`. Sem identidade publica do pagamento no extrato, o pareamento e uma heuristica limitada: pagamentos distintos de mesmo ticker/valor dentro de tres dias cruzando o mes podem coincidir; o pareamento um a um restringe esse risco. Nenhum dado financeiro armazenado foi excluido. Testes cobrem JPM, ano, datas em ambos os sentidos, pagamentos legitimos diferentes, totais de contas, futuras e invalidacao dos caches; build aprovado.


## Ordem de compra e selecao de lotes inteiros (v1.26.0)

As listas de lotes em Holdings, Tax Harvesting e no pop-up TAX LOSS usam data de compra decrescente. Compras no mesmo dia preservam a ordem original; grupos de ativos continuam do maior para o menor prejuizo dentro de cada moeda. A mudanca de ordenacao nao modifica quantidades/custos/totais.

O editor Tax de vendas troca inputs numericos por checkboxes. Selecionar um lote vincula todo seu saldo disponivel (descontadas alocacoes a outras vendas). A soma nao pode exceder a quantidade da venda registrada. Cada lote exibe ganho/perda em valor na moeda da transacao, usando o preco daquela venda e taxas de compra/venda proporcionais; e uma estimativa a partir do historico, nao custo fiscal ajustado ou cotacao atual. Valores seguem mascara e custo ausente aparece como --. Explicacao fica no icone Info de Sold lots.

Vinculos parciais historicos permanecem intactos ao abrir/salvar: checkbox misto e contagem linked/available indicam esse estado. Desmarcar e remarcar seleciona todo o saldo disponivel; nenhuma alocacao existente e aumentada silenciosamente. Recompras continuam usando o seletor de venda associada. Helpers em taxSaleLots.js testam saldo, elegibilidade, ordem e taxas; testes de harvesting continuam cobrindo a janela de compras recentes.


## Janela conservadora de compras para harvesting (v1.25.2)

**Regra atual (substitui a hipotese de liquidacao das versoes anteriores):** qualquer compra conhecida do mesmo ticker no dia da analise ou nos 30 dias corridos anteriores sinaliza todos os lotes negativos desse ativo em `Recent purchases`, inclusive lotes negativos que seriam vendidos e compras cujas cotas ja foram vendidas. O app nao calcula o pareamento fiscal de wash sales nem ajustes de custo; nao descarta risco com base em uma venda hipotetica de todos os lotes. Isto e um alerta para revisao, nao uma conclusao de wash sale ou prejuizo dedutivel.

Grupos com alerta ficam fora do total principal. A data exibida e a ultima compra +31 dias (limite +30 inclusivo); novas compras estendem a janela. Datas futuras nao antecipam alertas, e ativos sem posicao atual/Bank Bonds continuam fora do card. Holdings preserva todos os lotes abertos e respectivos valores; WASH no Rebalance continua baseado na venda de harvesting registrada, separado deste alerta anterior a uma venda. Os textos explicativos ficam no icone Info.

Regressao ARE: compras 12/out e 23/out, todas negativas, mantem ARE em Recent purchases em 02/nov e no limite 22/nov; o alerta da ultima compra expira em 23/nov sem novas compras. Testes cobrem outros tickers, vendas parciais/totais posteriores, compra no mesmo dia, futuras, quantidades fracionarias, totais separados e nova compra que estende prazo. Validacao: 21 testes direcionados e build aprovados; QA Chromium com mocks confirmou ARE na secao Recent purchases em 02/nov (390px) e 22/nov (1024px), com saida da janela em 23/nov, lotes de Holdings preservados e nenhum erro de renderizacao.


## Revisao geral de explicacoes nos cards (v1.25.1)

Componente `InfoHelp.jsx` padroniza icone Info (i circulado), label acessivel, dialogo por toque/clique, Escape, contencao e retorno de foco via InfoDialog. Gatilhos nao alternam accordions; sem botoes de ajuda aninhados em botoes de titulo. CLAUDE.md aponta o componente como padrao permanente.

Inventario migrado: Holdings (manual assets, CSV de targets, usuario/admin, privacidade, origem de valores sincronizados e lotes incertos); Contributions (fontes de dividendos/DELL, rollover, exclusao DELL e metodologia do acumulado); Dividends (formulas YoC/Recovered/Y/Y e Monthly Map); Performance (universo de Total Return/Composition, metodologia de risco, retornos mensais, Invested vs Growth, snapshots e limitacao DELL); Transactions (formato CSV, import Fidelity, staging de trades/income e Unmapped); Tax Harvesting (instrucao por motivo de dados nao calculados e janela de compra nos detalhes); editor fiscal (motivo de cotas sem vinculo).

Mantidos visiveis valores, periodos, nomes/legendas, filtros ativos, falta de dados, erros de importacao/validacao e avisos de operacoes destrutivas. Events e Treemap revisados: descricoes de valores estimados, datas e estados vazios sao dados/status, nao foram escondidos. Nenhum calculo ou persistencia alterado. A explicacao antiga do import Fidelity foi alinhada ao parser atual (dividendos/juros/retencoes sao income). Build e QA Chromium com mocks em mobile/desktop; Safari real nao validado.


## Income History: comparacoes no pop-up (v1.25.0)

Na tab Dividends, o grafico de Income History reutiliza `GrowthTooltip` dos cards Contribution History e Accumulated Investment: clique/toque na barra mostra periodo, renda liquida, Y/Y e M/M, Q/Q ou H/H; Year mostra apenas Y/Y. Cores, formato, mascara monetaria e marcadores MTD/QTD/HTD/YTD seguem o componente compartilhado.

`src/lib/incomeHistory.js` calcula as referencias por periodo calendario exato no historico completo, respeitando ticker/classe e aplicando Years somente nas barras visiveis. Periodos correntes de Quarter/Half/Year comparam ate a data equivalente (inclui clamp de fim de mes/ano bissexto), Month segue a regra de meses calendario dos aportes. Eventos futuros/invalidos ficam fora; dividendos, juros e retencoes negativas usam o totalReceived canonico. Referencia ausente, zero ou negativa resulta em --. Testes verificam paridade com Contribution History nas quatro visoes, filtros, retencoes/juros, lacunas e corte bissexto. Build e QA Chromium em 390/1024px com cliques M/Q/H/Y aprovados; Safari real nao validado.


## Tax harvesting e possivel wash sale (v1.23.0, out/2026)

O fluxo usa as transacoes reais para posicoes e performance. Cada compra representa um lote estimado; as vendas devem ser vinculadas aos lotes que consumiram, inclusive em baixas parciais. Uma venda anterior sem vinculacao deixa incertos os lotes remanescentes: o historico do app nao comprova o custo fiscal nem os lotes selecionados na corretora. O card identifica lotes abertos com prejuizo estimado e alerta sobre qualquer compra conhecida do ticker nos 30 dias anteriores, inclusive lotes negativos ou posteriormente vendidos (regra conservadora v1.25.2). Precos e custos precisam estar na mesma moeda.

Vendas de harvesting sao marcadas manualmente. No rebalanceamento, o mesmo ticker recebe um aviso durante os 30 dias seguintes a venda e a primeira data fora da janela, no dia 31; o aviso nao altera as sugestoes nem a distribuicao do orcamento. A janela considerada tem 61 dias inclusivos: 30 antes, o dia da venda e 30 depois. Compras vinculadas a uma venda marcada podem reduzir Contributions ate o produto liquido da venda, mesmo em outro periodo; o excedente continua sendo aporte. O vinculo de recompra e restrito ao mesmo ticker.

Isto e uma estimativa, nao determinacao fiscal: o app conhece apenas transacoes registradas e nao identifica automaticamente ativos substancialmente identicos, outras contas, familiares ou reinvestimentos ausentes. Dados incompletos e ajustes fiscais podem fazer os lotes e custos diferirem da corretora. Conferir antes de operar e verificar o tratamento fiscal aplicavel. Vinculos fiscais sao validados na importacao e protegidos contra alteracoes em massa incompativeis.

### Padrao de explicacoes e lotes inline (v1.24.5)

**Preferencia permanente do usuario:** sempre que precisar explicar algo na interface, usar um pequeno `i` dentro de um circulo (icone `Info`) junto ao elemento; clicar/tocar abre um pop-up com a explicacao. Evitar linhas ou paragrafos explicativos na tela principal. O gatilho precisa de label acessivel; o pop-up deve permitir fechar por Escape/toque e devolver foco (componente `InfoDialog.jsx`). Regra tambem registrada em CLAUDE.md para futuras implementacoes.

No Tax Harvesting, ticker e quantidade de lotes ficam lado a lado; a explicacao de Recent purchases e as datas de fim da janela de cada ativo ficam no pop-up do icone Info ao lado do titulo. Abrir a ajuda nao alterna o accordion. Calculos preservados.

### Rebalance compacto e colunas de lotes (v1.24.4)

Rebalance aproxima ticker e tag (`WASH` ou `TAX LOSS`), e BUY/quantidade e valor ficam lado a lado. A linha pode quebrar em espacos estreitos, preservando numeros completos; tocar ticker mostra o nome. As tags abrem dialogo com data ou lotes. As instrucoes abaixo do input foram movidas para o icone Info junto ao label, com dialogo via portal, Escape, foco contido e retorno de foco. A lista de lotes compartilhada usa a mesma grade no cabecalho e linhas: data a esquerda, quantidade centralizada e ganho/perda a direita, com intervalo de 12px entre colunas. Build e QA Chromium com mocks em 390/1024px; calculos preservados.

### Layout dos cards e lotes (v1.24.3)

A ordem dos controles no dashboard passa a ser Rebalance Suggestion, Tax Harvesting, Import Allocation Targets e Add Manual Asset. Tax Harvesting usa tesoura a esquerda e chevron a direita; contagens e total de prejuizo aparecem somente expandido. Em Holdings, os lotes aparecem apos as demais informacoes e o botao Refresh price. Ganho/perda em valor e percentual ficam lado a lado na mesma linha, com scroll local em larguras estreitas para preservar os valores. QA Chromium com dados simulados em mobile e desktop; calculos preservados.

### Escopo do card (v1.24.2)

Tax Harvesting remove o bloco `About this estimate`. O card usa somente tickers com quantidade positiva em Holdings, excluindo Bank Bonds, inclusive nos totais, compras recentes e dados nao calculados. Ativos zerados, mesmo com target configurado, nao aparecem. O filtro usa Holdings completo, nao os filtros visuais, e e aplicado apos reconstruir os lotes: historico de vendas, vinculacoes, Holdings e tags do Rebalance permanecem intactos.

### Clareza dos avisos (v1.24.1)

O card separa `Recent purchases` (perdas com qualquer compra conhecida nos 30 dias anteriores; regra v1.25.2) de `Not calculated` (dados insuficientes). Ambos iniciam recolhidos, fora do total principal. A etiqueta generica `REVIEW` foi removida; expandir um ativo com compra recente explica a janela e sua data final. Os dados nao calculados sao agrupados por motivo real — venda sem lotes, vinculos inconsistentes, moeda, data, transacao invalida, custo ou cotacao — com tickers compactos e instrucao uma vez por grupo, area de altura limitada e atalho para Transactions. O motor expõe `uncertaintyReasons` sem alterar quais lotes entram nos calculos. Testes direcionados cobrem a distincao entre motivos; QA Chromium usa dados simulados.

### Redesenho minimalista (v1.24.0, out/2026)

A coluna **Tax** na tabela de Transactions substitui o antigo botao na coluna de acoes. Mostra `—`, `HARVEST` ou `REBUY`; o toque abre um editor fiscal dedicado para marcar a venda, vincular os lotes vendidos ou associar a recompra. O formulario geral deixa de carregar o bloco fiscal extenso. Os vinculos e as protecoes de quantidade, data, ticker e moeda continuam sendo usados.

O accordion de cada ativo em **Holdings** inclui os lotes abertos com data, quantidade e ganho/perda em valor e percentual, com detalhes de custo e cotacao ao tocar. Lotes aparecem pela data de compra mais recente (v1.26.0). Resultado sem cotacao ou custo confiavel fica indisponivel; historico incerto pede revisao dos vinculos em Transactions. Valores seguem a mascara de privacidade e a moeda do lote.

O **Rebalance** usa apenas tags compactas: `WASH` tem prioridade quando existe venda de harvesting na janela inclusiva ate o dia +30; o toque mostra a primeira data fora da janela (+31). Sem `WASH`, `TAX LOSS` indica lote aberto negativo e permite consultar os lotes antes de comprar. As tags sao avisos: nao alteram valores ou distribuicao do rebalanceamento. `WASH` alerta sobre a recompra; nao bloqueia automaticamente a venda de outros lotes.

O card recolhivel **Tax Harvesting** agrupa lotes negativos por ativo, com total de prejuizo potencial por moeda e grupos ordenados pela maior perda dentro de cada moeda. Ao expandir o ativo, mostra os lotes. Qualquer compra conhecida nos 30 dias anteriores torna o grupo sujeito a revisao; grupos com essa restricao, historico incerto ou sem cotacao confiavel ficam fora do total principal. USD e BRL nunca sao somados diretamente. O valor apresentado e prejuizo potencial realizavel, sem estimativa de imposto economizado ou abatimento fiscal garantido.

A analise sinaliza compras recentes mesmo que todos os lotes estejam negativos ou se pretenda liquidar a posicao; novas compras nos 30 dias seguintes a venda tambem podem afetar o resultado. Hipoteses e limites ficam em detalhes recolhiveis, mantendo a tela principal curta. O calculo nao cobre automaticamente outras contas, ativos substancialmente identicos ou transacoes ausentes.

**Entrega:** v1.23.0 mergeada em `main` no commit `8ca4c55`; deploy de producao `READY` e alias `aa-findocs.vercel.app` confirmados em 31/out/2026. v1.24.0: build e suites automatizadas aprovados; auditoria corrigiu custo incompleto e marcador fiscal apos troca de lado. QA Chromium com APIs simuladas validou lotes, tags, agrupamento e salvamento de venda/recompra em 390 e 320px; Safari real nao testado.

> **Repo público:** <https://github.com/pnetto-pixel/aa-findocs>
> **App live:** <https://aa-findocs.vercel.app>
> **Owner / Admin:** [pnetto@gmail.com](mailto:pnetto@gmail.com)
> **Usuários ativos:** Pedro + 1 amigo

> **Ver também:** [`docs/Features_Roadmap.md`](./Features_Roadmap.md) — backlog completo de features pendentes e concluídas.

-----

## 🧠 Regras de Operação do Claude

Estas regras valem pra toda interação. Releia antes de propor mudanças.

1. **Leia o repo antes de afirmar qualquer coisa sobre o código.** Não chute nomes de função, posições de linha, estrutura de arquivo, ou o que existe/não existe. Se não conseguir ler, pare e peça.
1. **Distinga fato de hipótese.** "No `App.jsx` linha 320 tem X" exige ter lido. "Acho que…" / "provavelmente…" é hipótese — sinalize.
1. **Não assuma estado externo.** Não afirme "Google está publicado", "env var X existe no Vercel", "feature Y já está deployada" sem confirmação na conversa atual.
1. **Pergunte quando não souber.** Melhor 1 pergunta agora do que 5 idas-e-voltas depois.
1. **Confirme antes de mudanças destrutivas.** Delete, rename, refactor grande → checar antes.
1. **Não invente APIs/libs/métodos.** Se não tem certeza que existe, valide nas docs ou pergunte.
1. **Respeite o constraint iPhone-only.** Soluções que exigem terminal, Mac, ou admin access estão fora.
1. **Limitação honesta:** não dá pra garantir 100% zero alucinação — é limite do modelo. As regras acima reduzem drasticamente, mas o usuário deve sempre validar mudanças críticas.
1. **Modelo default: Sonnet 4.6.** Sugerir Opus apenas ao descrever tarefa que seja: arquitetura nova complexa cruzando vários arquivos, debug difícil que Sonnet não resolve, ou refactor grande estrutural.
1. **CONTEXT.md e Features_Roadmap.md vivem no repo em `docs/`.** Atualizá-los diretamente via Claude Code ao final de cada session relevante — commitar junto com o PR da feature ou num PR separado de docs.

-----

## 📌 Identidade

- **Nome:** aa-findocs (Portfolio Tracker / Asset Allocation Dashboard)
- **Objetivo:** Dashboard pessoal de investimentos — asset allocation, preços live (US + B3), rebalance, tracking unificado (auto + manual), log de transações, gráfico de performance vs benchmark. Substitui workflow fragmentado de Excel + StatusInvest + Google Finance.

-----

## 🧱 Stack (resumo — detalhes no `package.json`)

- **Frontend:** React 18.3 + Vite 5.4 + recharts 2.12. `App.jsx` monolítico para a tela de Holdings; `Transactions.jsx` separado para o log de transações; `Performance.jsx` separado para o dashboard de performance.
- **Backend:** Vercel Serverless Functions (Node.js)
- **Storage:** Redis (Vercel Marketplace, TCP via `ioredis` 5.4)
- **Auth:** Google Identity Services (JWT) + password fallback
- **Hospedagem:** Vercel (Hobby/Free)
- **APIs externas:** Finnhub (US + Forex), brapi.dev (B3), open.er-api + Frankfurter (FX fallback), Google OAuth
- **Libs notáveis:** `papaparse` 5.4 (CSV import em Transactions), `lucide-react` 0.383 (ícones), `recharts` 2.12 (gráfico em Performance)

-----

## 🚧 Constraints (não negociáveis)

- **iPhone-only:** sem PC com admin, sem Mac. Tudo via Claude Code web + GitHub mobile app + Vercel app.
- **iOS smart quotes quebram código:** nunca paste em arquivos.
- **App.jsx monolítico:** ~4800 linhas. Transactions.jsx e Performance.jsx ficaram separados pra reduzir risco de deploy parcial em App.jsx.
- **Sem TypeScript:** simplicidade > type safety pra projeto pessoal.

-----

## 🗺️ Layout do App

Single page com view switcher no topo:

- Tab **HOLDINGS** (id interno `dashboard`): dashboard original (asset allocation, rebalance, Cash, Manage Users).
- Tab **DIVIDENDS** (id interno `dividends`): income history, position dividends, Y/Y comparison, dividend history. Carregado lazy.
- Tab **EVENTS** (id interno `events`): calendario de eventos corporativos — ex-div, payout, earnings, splits. Carregado lazy. Posicionado entre Dividends e Transactions.
- Tab **TRANSACTIONS** (id interno `transactions`): log de transações (carregado lazy ao clicar).
- Tab **PERFORMANCE (TEST ONLY)** (id interno `performance`): gráfico de performance (carregado lazy ao clicar). Marcado TEST ONLY pra sinalizar MVP a usuários compartilhados.

O switcher fica logo abaixo do H1 dinâmico. State `activeView` em `PortfolioTracker`.

No header do app há um **ícone de notificação global (Bell)** com badge de contagem (splits pendentes + alertas não lidos). Clicar abre o **painel de Alerts** (dividendos pagos hoje, earnings hoje, bond maturities ≤7d, splits pendentes). A revisão/aprovação de splits em si vive na Tab Transactions (card "Splits / Groupings"). Ver "Feature: Split Detection & Approval".

**`padding-top` do container raiz (`App.jsx`) (set/2026, v1.20.1):** `max(72px, calc(36px + env(safe-area-inset-top)))` — antes um valor fixo menor, que ficava colado/cortado atrás da Dynamic Island e do blur do topo do Safari em iPhones recentes.

-----

## 💼 Feature: Transactions (Fase 1 completa)

Tab nova, separada do Dashboard. Storage isolado.

### Storage

- Chave Redis: `portfolio:<auth>:transactions` (paralela ao `:holdings`, sem refator do existente).
- Endpoint: `api/transactions.js` (GET / PUT, mesmo padrão de `api/holdings.js`).
- Storage key é derivada de `auth.storageKey` substituindo `:holdings` por `:transactions`.
- Blob: `{ transactions, bondIncome, splitEvents, savedAt }`. `bondIncome` (PR #87) é o store separado de pagamentos reais de juros de Bank Bonds — fica fora do array de transações, então não entra na matemática de posição. `splitEvents` (commit 4e66bd9) registra splits/groupings já aplicados ao histórico (`applied`/`dismissed`) — ver "Feature: Split Detection & Approval". PUT preserva `bondIncome` E `splitEvents` quando o body os omite (read-modify-write única).

### Modelo de transação

```js
{
  id,           // crypto.randomUUID()
  date,         // "YYYY-MM-DD"
  side,         // "buy" | "sell"
  ticker,       // uppercase string (AAPL, BBSE3, 949764WE0...)
  assetClass,   // 1 dos 9 ids abaixo
  qty,          // number
  price,        // number (na currency nativa)
  currency,     // "USD" | "BRL" — derivada do assetClass
  fee,          // number (default 0)
  notes,        // string opcional
  createdAt     // ISO timestamp
}
```

### Asset Classes (fixos, ordem alfabética no UI)

|ID              |Currency|
|----------------|--------|
|Alternative     |USD     |
|Bank Bonds      |USD     |
|Bonds           |USD     |
|BRA Fixed Income|BRL     |
|BRA Stocks      |BRL     |
|Real Estate     |USD     |
|Stocks          |USD     |
|Unallocated BRL |BRL     |
|Unallocated USD |USD     |

Helpers: `currencyForAssetClass(id)`, `normalizeAssetClass(rawStr)`, `ASSET_CLASS_IDS`.

### Auto-inferência (PR #37 — jun/2026)

Função `inferAssetClass()` em `Transactions.jsx`. Prioridade de lookup:

1. `FIXED_INCOME_ETFS` (25 tickers: BND, AGG, SCHZ, IAGG, BNDX, VCIT, VCSH, LQD, HYG, TLT, IEF, SHY, GOVT, MUB, VTEB, BSV, BIV, BLV, VGSH, VGIT, VGLT, SPTL, SPIB, SPAB, FBND) → `Bonds`
2. `REAL_ESTATE_ETFS` (10 tickers: VNQ, XLRE, IYR, SCHH, RWR, USRT, FREL, REM, MORT, KBWY) → `Real Estate`
3. Regex `tesouro-*` → `BRA Fixed Income` (adicionado PR #41–#50)
4. Regex CUSIP → `Bank Bonds`
5. Regex B3 `^[A-Z]{4}\d{1,2}$` → `BRA Stocks`
6. Regex US `^[A-Z]{1,5}$` → `Stocks`
7. Outros → ambíguo, pede manual no preview

Tickers `tesouro-*` e classe `BRA Fixed Income` **pulam validação de ticker** (sem alerta de ticker inválido).

Aplicada em 4 lugares: form de nova transação (auto-fill ao digitar ticker), parser CSV genérico, parser Fidelity, backfill on load de transações antigas sem `assetClass`.

### Backfill on load

Transações antigas sem `assetClass` recebem classe via `inferAssetClass()` no momento do load. Migração lazy.

### Form New (TransactionForm)

Add form com campos: date, side (buy/sell), ticker (com autocomplete de tickers conhecidos), qty, price, assetClass (select), fee, notes.

**Validacao de ticker (PR #107):** no onBlur do campo Ticker, `validateTickerViaAPI(ticker, auth)` chama `GET /api/price?ticker=X` e exibe erro inline (`tickerError`) se a API retornar resposta negativa explicita. Falha de rede e silenciosa (nao bloqueia o submit). `shouldSkipValidation(ticker, assetClass)` pula a validacao para: tickers `tesouro-*`, classe `BRA Fixed Income`, classe `Bank Bonds`, e CUSIPs (9 chars alfanumericos). `handleSubmit` tambem guarda enquanto `tickerValidating` estiver true.

### Tabela (responsiva, cabe em iPhone ~380px)

Layout fixo (`tableLayout: fixed`) com colgroup. Wrapper com `overflowX: auto` + `WebkitOverflowScrolling: touch` para scroll horizontal isolado. `minWidth: 760px` na tabela. Colunas:

```
[☐] Date  B/S  Class  Ticker  Qty  Price  Fee  Notes  [✏️🗑️]
```

- Side abreviado a `B`/`S`
- Price/Fee com prefixo `$` (USD) ou `R$ ` (BRL) via `fmtPrice()`; mascarados por `valuesHidden`
- Notes truncado com `...` e tooltip nativo (`title`)
- Sem coluna Currency (deduzida do assetClass)
- Header "Tkr" renomeado para "Ticker"
- Padding horizontal da coluna Notes: 10px

### Header unificado (Sort + Filter num popover só)

**Renderizado via `createPortal` em `document.body` (set/2026, merge `dc77e04`, v1.20.1)** — `HeaderPopover` (`position: fixed`) era clipado pelo container `overflowX: auto` do `ScrollHintTable` no iOS Safari (um ancestral com `overflow` diferente de `visible` cria um novo containing block que trunca `position: fixed`). Portal elimina o clipping; largura `min(240, innerWidth - 16)`, clamp horizontal e `maxHeight` limitados à viewport. Ver Lições Aprendidas e Decisões Técnicas.

Click em qualquer header abre `HeaderPopover` ancorado naquela coluna, com:

- Seção **Sort**: 2 botões `↑ Asc` / `↓ Desc` (sempre presente)
- Seção **Filter** (quando aplicável):
  - `date` → Seletor de ano+mes derivado dos dados. Anos em ordem decrescente com `+/-` para expandir/colapsar meses com transacoes. Click num ano = range `YYYY-01-01` a `YYYY-12-31`; click num mes = `YYYY-MM-01` a `YYYY-MM-lastDay`. Single-select com highlight dourado; botao "Clear" limpa a selecao. `expandedYears` (Set) local ao `HeaderPopover`; `dateOptions` (Map) via `useMemo` no `TransactionTable`. (Antes: inputs manuais `From`/`To` — substituidos no Item 44, jun/2026.)
  - `side` → checkboxes "B (Buy)" / "S (Sell)"
  - `assetClass` → checkboxes com classes presentes nos dados
  - `ticker` → checkboxes com tickers presentes
  - `qty`, `price`, `fee`, `notes` → **só sort**

Indicadores visuais no header: label dourado + seta `↑↓` se sort ativo, `•` discreto se filter ativo.

**Anchor de popover não pode depender de componente declarado dentro de outro componente (set/2026, v1.20.1):** `HeaderCell`/`SortBtn` eram componentes React declarados dentro do componente da tabela — a cada render do pai, o React remonta essas instâncias (tipo "novo" a cada render), desconectando o `anchor` (`e.currentTarget`) capturado no clique de abertura do popover, que passava a ler um `rect` zerado e se fechava sozinho ao marcar um checkbox (que dispara um re-render do pai). Fix: viraram funções de render (`renderHeaderCell`/`renderSortBtn`, sem remount); fallback de resolução do anchor via atributo `data-col-header`; `closePopover` estabilizado com `useCallback`; o listener de click-outside ignora alvos `[data-col-header]` para não fechar-e-reabrir ao tocar de novo no mesmo header.

**Filtros em cascata (set/2026, v1.20.1):** as opções de checkbox de cada coluna (`side`/`ticker`/`assetClass`/`date`) derivam das transações já filtradas pelas OUTRAS colunas (não pelo filtro da própria coluna) — evita que marcar um filtro esconda as próprias opções ainda não selecionadas da coluna seguinte. O próximo `Set` de seleção é sempre construído a partir de `fullOptions` (lista completa, não a cascateada); `"All"` = `Set` vazio; `"None"` = `Set` com o sentinela `FILTER_NONE_SENTINEL`; `checked = vazio || has(opt)`.

### Bulk operations

- Checkbox por linha + checkbox no header ("select all visible")
- Toolbar dourada aparece quando `selected.size > 0`:
  - `[N selected]` `[Change class ▾]` `[Delete]` `[X]`
- "Change class" abre dropdown com as classes → aplica em todas selecionadas
- "Delete" abre modal de **confirmação** vermelho antes de apagar

### Inline edit

- **Double-click numa linha** OU **lápis** → entra modo edit
- Linha vira dourada com 8 inputs: date, side (dropdown B/S), assetClass (dropdown), ticker, qty, price, fee, notes
- **Enter salva**, **Esc cancela**, botões **✓ verde** e **X cinza** na coluna de actions
- Validações: ticker e assetClass obrigatórios, qty > 0, price ≥ 0

### Import / Export

Modal `ImportModal` com 3 tabs, ordem `sync | upload | fidelity`. Tab **Sync** e a primeira e o default (inclusive no reset ao fechar o modal) desde v1.16.0 (merge `be462ee`, jul/2026) — ver "SimpleFin Feed — Consolidacao do fluxo de Sync dentro do ImportModal" abaixo. **Nomenclatura (nao confundir):** tab "Fidelity" = upload do CSV "Accounts History" exportado da Fidelity; tab "Sync" = staging do feed SimpleFin (Trades/Income/Unmapped).

- **Sync**: hospeda as tres filas de aprovacao que antes viviam num card standalone "Fidelity Import" em `src/Transactions.jsx` (removido na v1.16.0) — **Trades**, **Income** e **Unmapped**, sempre expandidas quando ha itens (fallback "Nothing staged for review." quando vazias, sem accordion individual). A tab **nao e mais admin-gated**: qualquer usuario com itens staged ve e aprova/descarta as filas; **so o botao "Sync Fidelity"** (dispara o pull do SimpleFin) continua atras de `isAdmin`. Toda a logica de handlers (approve/discard/toggle/dismiss, auto-apply de Balance Updates) permanece em `TransactionsView` — o JSX migrou para o `ImportModal` via props (`pendingFid*`, `pendingFidBond*`, `pendingUnmapped*`, `valuesHidden` + handlers), sem lift-up de estado.
- **Upload**: parser CSV generico (ver abaixo).
- **Fidelity**: parser dedicado do CSV nativo da Fidelity (ver abaixo).

O botao de bulk import foi renomeado "Bulk Import" -> **"Sync & Import"** (uppercase via `textTransform`).

- **Upload CSV**: file picker, parser genérico com:
  - Auto-detect de delimitador (`,` `;` `\t` `|`)
  - Auto-detect de header (aliases PT/EN)
  - Decimal handling: prompt amarelo se vírgula detectada em campos numéricos → re-parse tratando como decimal BR
  - `fixBRSplitRow`: structural break heurística
  - Preview com tabela: contadores `N valid · M errors · X need class`, modo Append vs Replace
  - needsAssetClass: dropdown completo no preview pra resolver linha por linha
  - Sides aceitas: buy/sell/compra/venda/c/v
- **Fidelity** (`parseFidelityCSV`): parser dedicado para o "Accounts History" CSV nativo da Fidelity. Tab **default** do modal (PR #90):
  - File picker aceita **multiplos arquivos** — resultados mergeados, deduplicados cross-arquivo via `dupKey` e ordenados por data (PR #90)
  - Pula BOM + 2 linhas em branco iniciais
  - Acha header pela presença de "Run Date" + "Action"
  - Importa **só** `YOU BOUGHT` e `YOU SOLD`
  - `YOU SOLD` com quantidade negativa → `side="sell"`, qty = abs
  - **Datas MDY** (americano) — override do default DMY
  - Todas as transações entram como USD + assetClass via `inferAssetClass()`
  - **Dividendos (PR #95):** linhas `DIVIDEND RECEIVED` / `CASH DIV` (exceto `REINVEST`) capturadas como `incomeEvents` com `kind: "dividend"`, `source: "fidelity"`, `{ id, date, ticker, amount }` — armazenadas em `bondIncome` (mesmo store de interest payments) e enviadas a `/api/dividends` no body. UI de import exibe contagem separada: "N bond interest + M stock dividend payments detected."
  - **Foreign tax withheld em ADRs — caso TSM/VALE (jul/2026):** linhas `FOREIGN TAX PAID`/`FOREIGN TAX WITHHELD` (Fidelity as reporta separadas da linha de dividendo, mesmo dia) capturadas como `incomeEvents` com `kind: "tax"`, `amount` = magnitude positiva do valor retido. Guard dedicado, checado **antes** do bloco de dividendo (mesma licao do PR #95 abaixo). `BondIncomeAudit` (painel de auditoria em Transactions) e o toast de resumo do import ganham contagem/total separados para "tax". Ver `api/dividends.js` para como isso vira o array `foreignTax` na resposta.

**Import inteligente (item 34):**
- **Reuso de classe conhecida:** `parseRow` e `parseFidelityCSV` recebem `knownClassByTicker` (Map ticker→assetClass das transações salvas). Prioridade de classe: coluna explícita → histórico → `inferAssetClass()` → manual. Flag `classFromHistory` + chip "N class reused".
- **Detecção de duplicata:** `dupKey(tx)` = `ticker|side|qty|date`; linhas que batem com transações salvas ganham `r.duplicate = true`, vêm **desmarcadas por default**, fundo vermelho + label "Duplicate". `r.ok` continua true — usuário pode re-marcar pra forçar import. Chip "N duplicate".
- **Toggle ALL / NON-DUP / DUP no preview (PR #127 — jul/2026):** segmented control, so visivel quando `duplicateCount > 0`. State `dupFilter` ("all" | "non-dup" | "dup", default "all"). Filtro puramente visual (early-return no `.map` da tabela de preview) — nao muda os indices usados por `checkedRows`/`editingIdx`, e nao afeta o que e realmente importado (`handleConfirm` segue os checkboxes marcados, nao o filtro visual selecionado).

**Preview editável:**
- Checkbox por linha no preview — todas marcadas por default (exceto duplicatas)
- Header checkbox = select/deselect all
- **Double-click numa linha** → inline edit. Enter salva, Esc cancela.
- Botão de import mostra `Import X of Y rows`
- Só linhas marcadas são importadas

**Tab Paste foi removida.**

**Export CSV** (botão Download): gera `transactions-YYYY-MM-DD.csv`.

### Bond Income Audit Panel (jun/2026; layout atualizado out/2026, v1.20.6)

Painel colapsavel "Income History" no rodape da Tab Transactions (`src/Transactions.jsx`). Exibe todos os entries de `bondIncome` armazenados no Redis, ordenados mais-recente-primeiro. Colunas: Date, Ticker, Kind, Source, Amount. Cada entry tem delete em dois passos (trash -> confirmar) que faz PUT imediato no Redis. Permite auditar e remover entries stale ou mal capturados (ex: DISTRIBUTION rows capturados erroneamente antes do fix do parser) sem acesso direto ao Redis.

**Layout (out/2026, v1.20.5 refinado em v1.20.6):** substitui o titulo "Import History - Bond Income" por "Income History". O header segue o mesmo padrao visual de Transaction History: texto cinza, chevron de 12px a esquerda e badge apenas numerico, sem total em dolares ou texto "entries". Transaction History e Income History iniciam recolhidos e expandem de forma independente. Corpo expandido unido ao header e KPIs de Interest, Dividend, Foreign Tax e Other em grid auto-fit com label acima do valor, mantidos da v1.20.5. Removida a explicacao "Click trash to delete individual entries"; toggle informa `aria-expanded` e botoes trash recebem `aria-label` por entry. Calculos, sinal de tax, tabela, scroll horizontal e confirmacao de delete preservados. Parse/build aprovados; QA Chromium do TransactionsView com dados mockados em modo somente leitura em 320, 390, 430 e 1024px confirmou igualdade dos estilos computados dos headers, ausencia de total/texto "entries", estado inicial recolhido, toggles independentes e ausencia de overflow nos headers. A toolbar preexistente ainda apresenta overflow da pagina em 320px. Merge da v1.20.6 publicado em `main` (`bf5cfc2`) via GitHub connector apos auditoria; arvore remota conferida com a versao auditada.

-----

## 📈 Feature: Performance (MVP — TEST ONLY)

Tab nova, separada. Lê do log de transações. Marcada **(TEST ONLY)** em badge gold.

### Exclusao global de DELL (out/2026, v1.21.5)

- Versao 1.21.5; main remoto v1.21.4 integrado antes da entrega. Feature auditada e mergeada em main pelo workflow; ativacao do deployment Vercel em producao nao verificada nesta sessao.
- Toggle `DELL: On/Off` no filtro de "Portfolio Performance & Net Worth", ligado por padrao. Desligar ou manter um filtro Ticker explicito sem DELL exclui DELL de toda a aba: TWR/USD/Total Return e dividendos, posicoes/totais/KPIs, Composition Evolution por classe/ticker, risco, retornos mensais e capital investido. Os demais filtros locais continuam independentes.
- Religar reinsere DELL na selecao explicita de tickers; `Clear filters` restaura a inclusao. Series de uma requisicao anterior nao aparecem associadas ao novo escopo durante o recalculo.
- Total Net Worth History guarda snapshots agregados sem detalhamento por ticker. Com DELL excluida, o card informa indisponibilidade e oculta os totais originais; nunca subtrai o valor atual de DELL de meses passados.
- Sem mudanca de endpoint, schema, cache ou variaveis de ambiente. Parse esbuild, build Vite, regressao `test/performance-scope.test.mjs`, perf-history (11/11), analytics (18/18) e diff check aprovados; integracao Redis real nao executada e variaveis Vite locais ausentes geraram avisos.

### Invested vs Growth: Portfolio Value with Dividends (out/2026, v1.22.0)

- Terceira linha verde soma `portfolioUSD` historico a renda liquida nominal acumulada: dividendos e juros reais recebidos menos impostos. Acumula desde inception antes de recortar a janela; inclui posicoes ja vendidas do universo ticker/classe das transacoes elegiveis e respeita filtros e exclusao DELL. Nao simula reinvestimento.
- Helper puro `portfolioWithIncomeSeries` em `src/lib/analytics.js` reaproveita `filteredDivEvents`, ja deduplicado entre API/Fidelity, juros reais de bonds e impostos negativos; nao soma `bondIncome` novamente. Exclui estimativas, datas incertas/futuras, principal/redemptions e valores explicitamente nao USD (com aviso). Ausencia de valor USD permanece `null`.
- Legenda, tooltip responsivo com mascara e rodape explicam a nova serie. Portfolio Value, Invested, XIRR, TWR e Total Return percentual preservados. Sem endpoints, schema, cache, env vars ou novas buscas de renda B3.
- Workflow concluido com planejamento, implementacao, auditoria e merge/push direto em `main`: feature `a84d944`, merge `e038e40f3c639b4dce6c573d67115de68cb3631a`. Parse/build, diff check, analytics (23/23), performance-scope (DELL + renda) e perf-history (11/11) aprovados; Redis real pulado e avisos Vite locais de env vars ausentes. QA em browser nao realizado; rebuild automatico esperado, ativacao em producao nao verificada.

### Storage

- Endpoint: `api/perf-history.js` (POST)
- Cache Redis: `portfolio:<storageKey>:perf-history`, TTL até próximo fechamento do mercado US (~21:00 UTC = 16h ET), **versão v14**
- Auth: mesmo padrão de `api/transactions.js`

### Lógica server-side

1. Recebe `{ transactions, allTransactions? }` no body. `allTransactions` (jul/2026, feature Composition Evolution) é opcional — quando ausente, faz fallback para `transactions`. Usado **exclusivamente** para computar o campo `composition` da resposta (ver "Composition Evolution" abaixo); o cálculo de TWR continua usando só `transactions` (o subconjunto já filtrado pela UI, se algum filtro de Asset Class/Ticker estiver ativo). Reaproveita o mesmo POST existente — evita uma segunda chamada de rede.
2. **Filtra** (`INCLUDED_CLASSES`): `Stocks`, `BRA Stocks`, `Alternative`, `Real Estate`, `Bonds`, `Bank Bonds`, `BRA Fixed Income`
   - `Cash`, `Unallocated USD`, `Unallocated BRL` **excluídos**
   - Tickers sem candles disponíveis (ex: CDs, Tesouro) são ignorados silenciosamente — sem quebrar o cálculo
3. Ordena por data → `startDate` = primeira transação válida
4. Busca candles diários:
   - US: Finnhub `/stock/candle?resolution=D`
   - B3: brapi.dev `/api/quote/{TICKER}?range=5y&interval=1d`
   - SPY: Finnhub candles
   - FX USD/BRL diário: open.er-api time series
5. Calcula portfolio value diário desde `startDate`
6. Normaliza: `retorno[d] = (valor[d] / valor[startDate] - 1) × 100`
7. Response: série TWR + portfolioUSD (valor absoluto)

### UI (`Performance.jsx`)

Elementos principais:

- **Page title:** "Performance" + badge **TEST ONLY** (gold)
- **Disclaimer:** "Total Return includes US dividends only (BRA and fixed income excluded)." (a frase "Excludes Cash and Unallocated assets. Updated daily after US market close." foi removida em ago/2026, v1.16.5 — ver "UI cleanup — remocao de textos instrucionais" abaixo.)
- **Period selector:** botões `1M | 6M | YTD | 1Y | 5Y | MAX`
- **Toggle:** "Compare vs S&P 500" ↔ "← Net Worth" — controla a exibição de Portfolio + S&P 500 + Alpha
- **Toggle independente "Show Total Return"** (jul/2026, commit `a60bb9f`): controla a linha/KPI de Total Return separadamente de "Compare vs S&P 500" — pode ser ligado junto ou sozinho. Default (ambos off) reproduz o comportamento visual anterior (pré-feature), sem regressão.
- **Filtros Asset Class + Ticker** (jul/2026, commit `a60bb9f`): dois chips multi-select acima do card de performance (componente `FilterChip`, envolve o `TickerFilterPopover` já existente — reuso, não duplicação). Asset Class usa `PERF_ELIGIBLE_CLASSES` (8 classes, ver "Cache/lógica server-side" abaixo) intersectado com as classes presentes nas transactions do usuário; Ticker depende do Asset Class já aplicado e é podado automaticamente ao trocar o Asset Class (evita combinação permanentemente vazia). Filtro restringe as `transactions`/`divEvents` enviadas ao `POST /api/perf-history` — 100% client-side, sem mudança no backend (cache v12 já cobre o subconjunto filtrado via hash). KPI "Net Worth" vira "Net Worth (filtered)" com valor de `positionRows` filtrados quando algum filtro está ativo. Botão "Clear filters" sempre visível/clicável quando algum filtro está ativo, mesmo com resultado filtrado vazio. Refetch só ao fechar o popover do filtro, não a cada clique de checkbox.
- **Card colapsável "Portfolio Performance & Net Worth"** (PR #38): mesmo padrão visual do card "Rebalance Suggestions" da aba Holdings — botão full-width, label gold, ícone ChevronDown rotativo. Mostra "as of [data]" no header assim que dados carregam.
- **KPI cards:**
  - **Net Worth** (ou **Net Worth (filtered)** quando algum filtro está ativo) — soma ao vivo de `positionRows` (preços Finnhub live, mesma fonte da Position Performance)
  - **Portfolio {period}** — TWR % do portfólio no período selecionado
  - **Total Return {period}** — TWR % + dividendos US acumulados no período / valor inicial; visível quando o toggle "Show Total Return" está ligado (antes: só em modo comparação); BRA e fixed income excluídos (PR #68)
  - **S&P 500 {period}** — TWR % do SPY (só em modo comparação)
  - **Alpha** — diferença Portfolio − SPY (só em modo comparação)
- **Chart title** dinâmico por modo ("Net Worth Growth" / "Portfolio VS S&P 500")
- **Gráfico (`recharts <LineChart>`):** XAxis com ticks de calendário, tooltip com data completa, Eye Toggle integrado. Cada linha agora é controlada independentemente pelo seu próprio toggle: Portfolio (azul) + S&P 500 (laranja) + Alpha via "Compare vs S&P 500"; Total Return (verde `T.green`, PR #68) via "Show Total Return" — as duas podem estar ligadas juntas ou separadas
- **Eye Toggle:** oculta Net Worth (USD absoluto) e tooltip; percentuais sempre visíveis; eixo Y colapsa 64→16px quando oculto
- **Fallback de compatibilidade:** `effectiveComparing = comparing || !hasUSD`

### Card colapsável "Composition Evolution" (jul/2026, ajustado jul/2026)

Inserido **depois** do card "Position Performance" em `Performance.jsx` (ordem final: Portfolio Performance & Net Worth → Position Performance → Composition Evolution). Mostra a evolução histórica da composição do portfólio por asset class como stacked area chart normalizado a 100% (`recharts`, `stackOffset="expand"`).

- **Filtros de Asset Class e Ticker no topo** (acima do filtro de período — ordem trocada jul/2026 a pedido do usuário), no mesmo formato dropdown (`FilterChip` + `TickerFilterPopover`) usado pelo filtro "Asset Class"/"Ticker" do card "Portfolio Performance & Net Worth" — mas com estado independente (`compAssetClassFilter`/`compTickerFilter`, separado de `assetClassFilter`/`tickerFilter`).
- **Filtro de período** (`COMPOSITION_PERIODS`: 1Y/2Y/5Y/All — array distinto do `PERIODS` do gráfico principal, que é 1M/6M/YTD/1Y/5Y/MAX) abaixo dos filtros de Asset Class/Ticker. Pills com preenchimento sólido dourado quando ativo (`background: T.gold`, `color: T.bg`) — mesmo design do seletor de período do card "Income History" em `Dividends.jsx` (`PERIOD_OPTIONS`). O filtro de período do card "Portfolio Performance & Net Worth" (`PERIODS`) recebeu o mesmo tratamento visual (antes ambos usavam um estilo azul translúcido).
- Ocultar uma classe/ticker via esses filtros restringe os dados na origem (client-side, ver "Filtragem 100% client-side" abaixo); como consequência, o stack renormaliza a 100% só entre o que resta.
- Eixo X: usa a mesma lógica de ticks por fronteira de calendário do gráfico de TWR principal (`computeXAxis`, chamada com o período do card) — não as datas reais de transação (que deixavam os rótulos com espaçamento desigual). `computeXAxis` ganhou suporte aos períodos "2Y" (ticks trimestrais) e "All" (tratado como o "MAX" existente).
- Legenda paginada custom (`CompositionLegend`, setas prev/next) — as ~7 classes não cabem numa linha só.
- **Classes incluídas** (`COMPOSITION_CLASSES` em `api/perf-history.js`): `INCLUDED_CLASSES` menos `BRA Fixed Income` — ou seja, Stocks, BRA Stocks, Alternative, Real Estate, Bonds, Bank Bonds, Unallocated USD. `BRA Fixed Income` é excluída (sem preço de mercado disponível, sem fallback flat). `Unallocated BRL` não está incluída, mantendo consistência com `PERF_ELIGIBLE_CLASSES`.
- **Bank Bonds:** o accrued interest que já existia hardcoded em `Date.now()` dentro de `positionRows` foi extraído e generalizado no helper puro `computeBankBondsValueAt(transactions, asOfISO)` em `src/Performance.jsx` — aceita qualquer data de referência. Reusado tanto em `positionRows` (asOfISO = hoje) quanto no card novo (uma chamada por data histórica do range), agora sobre `compFilteredTransactions`.
- **Texto de rodapé** simplificado para apenas "Excludes BRA Fixed Income".
- **Filtragem 100% client-side (bugfix de performance, jul/2026):** a primeira versão refetchava `/api/perf-history` a cada mudança no filtro de Asset Class/Ticker do card, o que levava 1-2s (fetch ao vivo de candles no Twelve Data/brapi quando o novo subconjunto de tickers não estava em cache) — UX ruim para algo que devia ser instantâneo. Fix: `computeCompositionSeries` (backend) passou a retornar granularidade **por ticker** (`{ dates, tickerValues: { [ticker]: number[] }, tickerClass: { [ticker]: assetClass } }`) em vez de já agregado por classe (`classValues`), sempre para o portfólio inteiro (`allTransactions`). O fetch (**Effect C** em `Performance.jsx`) roda **uma única vez** por carregamento de página (depende só de `transactions`, não mais do filtro do card). O filtro de Asset Class/Ticker é aplicado inteiramente no cliente (`filteredComposition`, `useMemo`): soma `tickerValues` só dos tickers que passam no filtro, por classe — troca instantânea, sem round-trip de rede. `compFilteredTransactions` continua existindo apenas para o cálculo local (sem rede) do accrual de Bank Bonds. **Cache bump v13→v14** (mudança de shape do campo `composition`).
- **Toggle Class/Ticker (jul/2026):** `SegmentedToggle` (novo componente 2-opções, mesma linha do filtro de período, alinhado à direita) alterna `viewBy` entre `"class"` (default) e `"ticker"`. No modo Ticker, o card usa `mergedTickerComposition` em vez de `mergedComposition` — mesma forma `{ dates, classValues }` esperada por `getCompositionWindow`, mas com chaves de ticker em vez de asset class (reaproveita a granularidade por ticker que já vem do backend desde o fix de performance client-side). Ordem das séries no modo Ticker: por contribuição total decrescente na janela visível (não há uma ordem fixa como `COMPOSITION_CLASS_ORDER`). Cores no modo Ticker vêm de `TICKER_PALETTE` (array cíclico), já que não há um mapa fixo de cor por ticker como `COMPOSITION_COLORS`. Bank Bonds no modo Ticker: `computeBankBondsValueAt(...).byTicker` sobrepõe o valor de cada CUSIP individualmente (a função já retornava essa granularidade, usada agora pela primeira vez).
- **Toggle Area/River (jul/2026):** `SegmentedToggle` alterna `chartStyle` entre `"area"` (default, `stackOffset="expand"`, eixo Y 0-100%) e `"river"` (streamgraph, `stackOffset="wiggle"`, eixo Y oculto, grid horizontal oculto — só as linhas verticais de data permanecem). Ambos os controles (Class/Ticker e Area/River) ficam na mesma linha do filtro de período, alinhados à direita da linha (pedido do usuário, referência visual: um "theme river" chart anexado no chat).
- **Débito técnico conhecido (não-bloqueante):** `CompositionCard` duplica estilos inline (`cardHeaderStyle`/`cardBodyStyle`) por estar fora do closure de `PerformanceView` (forçado por escopo). Campos `pos.lastBuyDate`/`pos.lastBuyNotes` em `positionRows` ficaram mortos (calculados mas não mais lidos) após a extração do helper — limpeza cosmética pendente. Testes formais para `computeCompositionSeries`/`computeBankBondsValueAt` ainda não existem em `test/perf-history.test.mjs` (validado com sanity-checks ad-hoc, não incorporados ao suite).

### Tabela: Position Performance

Card colapsável "Position Performance" (PR #38), mesmo padrão visual. Toggle "By Class / By Ticker" posicionado no header do card, alinhado a direita (PR #93). `e.stopPropagation()` no handler do toggle impede colapso acidental do card.

**Colunas (10, todas clicáveis com sort asc/desc):**

```
Ticker (sticky) | Avg Cost | Price | Qty | Total Cost | Current Value | Total Gain/Loss | Gain/Loss % | Div TTM | YoC %
```

- Default sort: Current Value desc
- Linha **TOTAL** fixa no topo
- **Group by class:** subtotais por asset class, grupos colapsáveis com chevron
- Ativos BR incluídos via `h.fxRate` (fallback: `h.originalPrice / h.price`)
- Asset class lida de `tx.assetClass`
- Eye toggle: mascara valores em $; % sempre visível
- **Div TTM** (PR #67): dividendos recebidos nos ultimos 365 dias, em USD. Mascarado por `valuesHidden`. Tickers sem dados exibem `--`.
- **YoC %** (PR #67): yield on cost = Div TTM / Total Cost x 100. Sempre visivel (nao mascarado). Linha TOTAL usa media ponderada: `sum(ttm) / sum(totalCost)`.
- Dados de dividendos via fetch paralelo de `POST /api/dividends` com `Promise.allSettled` — falha silenciosa, nao quebra a tab.
- **Bank Bonds: accrual estimado removido do Div TTM/YoC % (jul/2026, v1.14.1):** `Performance.jsx` mantem sua propria copia de `buildBondEvents` (agora reduzida a `buildBondEvents(bondIncome)`, so pagamentos reais), mesclada com o fetch de `/api/dividends`. Antes desta mudanca, essa era a copia **sem badge visivel** que inflava `Div TTM`/`YoC %`/`Total Div`/`totalReturn` do grafico silenciosamente — ver "Bank Bonds interest em todos os cards" na secao Dividends e Licoes Aprendidas.
- `minWidth` da tabela: 1060px (era 860px antes do PR #67).
- **Filtro multi-select de ticker (PR #126, draft):** icone `Filter` sempre visivel no `<th>` Ticker (`e.stopPropagation()` para nao acionar o sort da coluna), abre `TickerFilterPopover` local com checkboxes. `tickerFilter` (Set, vazio = sem filtro) aplicado em `sortedRows`, na linha TOTAL (`aggFromRows`) e nos `classGroups`. `allTickers` do popover sempre derivado das rows nao filtradas. State efemero, independente da mesma feature em Position Dividends (`Dividends.jsx`).
- **Bank Bonds — Total Cost e Current Value consolidados com a tab Holdings (jul/2026, sha `400568e`, v1.8.0):** Total Cost agora vem de `computeBankBondsPrincipal` (modulo compartilhado `src/lib/bankBonds.js`, mesma funcao usada pelo holding agregado em `App.jsx`) — identico ao "valor principal" exibido em Holdings. Current Value le `marketValueOverride` da holding `bank-bonds-aggregate` quando disponivel (dado real do SimpleFin); sem override, `Current Value = Total Cost` (gain/loss zero — a antiga projecao de juros sintetica foi removida deste consumidor, mas continua alimentando a serie historica do Composition Evolution). Ver secao "Bank Bonds — Consolidacao Holdings vs Position Performance" acima para a causa raiz e o mecanismo de resolucao de ticker.

### Cache versioning

| Versão | Motivo do bump |
|--------|----------------|
| v10    | Adicionou `portfolioUSD` à resposta |
| v11    | `INCLUDED_CLASSES` expandido (PR #37 + #39) |
| v12    | Cache key inclui hash das transactions — invalida automaticamente quando transactions mudam |
| v13    | Adicionou o campo `composition` à resposta (feature Composition Evolution, jul/2026) — mudança de shape |
| v14    | `composition` passou de `classValues` (agregado por classe) para `tickerValues`+`tickerClass` (por ticker) — permite filtro de Asset Class/Ticker 100% client-side no card Composition Evolution (jul/2026) |

### Estados especiais

Loading / erro / vazio com mensagens específicas por `meta.reason`.

### Limitações conhecidas (MVP)

- **Finnhub free tier:** ~1 ano de histórico diário
- **Fixed income sem preço de mercado:** CDs e Tesouro ignorados silenciosamente no cálculo do gráfico (aparecem na Position Performance via preço manual)
- **TWR** escolhido vs benchmark; MWR/IRR fica pra Fase 2
- **Position Performance usa câmbio atual** para ativos BR
- **Cache v14** com hash de transactions — invalida automaticamente quando transactions mudam (antes, cache de `perf-history` ficava stale após edições); bump v12→v13 foi pelo campo novo `composition` (Composition Evolution, jul/2026); bump v13→v14 foi a mudança de `classValues` para `tickerValues`/`tickerClass` (filtro client-side, jul/2026)
- **Composition Evolution exclui `BRA Fixed Income`** — sem preço de mercado disponível, sem fallback flat (mesma limitação de Tesouro/CDs no gráfico de TWR)

-----

## 🏠 Feature: Holdings (resumo)

- **Layout:** lista compacta — cada holding é um `HoldingRow` com linha principal e painel colapsável
- **Holdings manuais:** `ManualHoldingRow`
- **Cash:** ID permanente `CASH_ID = "cash-permanent"`, garantido por `ensureCashAccount()`
- **Badge B3:** visível para holdings com `market === "B3"`
- **Eye Toggle (`valuesHidden`):** state global em `App.jsx`, persiste em `localStorage`. Prop passado para `<TransactionsView>` e `<PerformanceView>`.
- **Manage Users:** seção colapsável no dashboard, visível apenas para `isAdmin`
- **Como adicionar holdings (PR #84 — jun/2026):** O formulario "Add Live Asset" foi removido. Tickers `type: "auto"` sao criados/atualizados exclusivamente via sync com o log de Transactions (item 32/33). Apenas o form "Add Manual Asset" permanece na tab Holdings — para holdings manuais e Cash.
- **Delete de auto holdings bloqueado na UI (PR #114 — jun/2026):** Botao Trash2 removido do `HoldingRow` (`type: "auto"`). Para remover um auto holding, o usuario deve deletar as transacoes correspondentes na tab Transactions. Holdings manuais puros (`type: "manual"`, sem `derivedFromTransactions`) continuam com botao de delete disponivel. Funcao `removeHolding` permanece (usada por `ManualHoldingRow`).
- **Bulk Import de Asset Allocation via CSV (PR #115 — jun/2026):** Botao "Import Allocation Targets" abre modal de 2 steps (Upload -> Preview). CSV de 2 colunas: `ticker, target %`. 3 actions no preview: "Update target" (ticker ja existe), "From transactions" (cria holding auto-style com asset class das transactions), "New holding" (ticker novo, exige dropdown de asset class + validacao async via `GET /api/price`). Holdings novos criados com `qty: 0` e `fromCSVImport: true` — compativeis com `applyTxQty`. `HoldingRow` mostra botao delete e dropdown de asset class para `fromCSVImport: true`; ambos desaparecem quando o ticker ganhar transactions. Bank Bonds nao criavel via CSV (aviso inline).
- **Botao movido para fora do card Holdings (jul/2026 — commit c8c891f, merged em main):** o botao "Import Allocation Targets" (antes acoplado ao header `SectionLabel` "Holdings", so visivel com `filteredHoldings.length > 0`) agora vive em um `<section>` proprio, sempre visivel, posicionado imediatamente acima do card "Add Manual Asset" em `src/App.jsx`. Estilo replica o card "Add Manual Asset" (mesmo card style + tipografia mono dourada uppercase + icone). Puro reposicionamento visual — logica de import (handler, `ImportModal`, `csvImportStep`, `csvImportRows`, `showCSVImport`) inalterada.
- **SectionLabel com acento dourado (PR #113 — jun/2026):** Componente `SectionLabel` em `src/App.jsx` recebeu um `<div>` de acento — gradiente `linear-gradient(to right, ${T.gold}, transparent)`, `height: 2px`, `position: "absolute"`, `top: 0`, `left: 0`, `right: 0` — como primeiro filho do wrapper. Wrapper ganhou `position: "relative"` e `overflow: "hidden"`. `fontSize` do label: `9` → `12`. Usado em exatamente 2 lugares na tab Holdings: "Your Holdings" e "Cash & Fixed Income". Padrao visual identico ao dos cards de destaque da tab Contributions.
- **Auto-hide de holdings zerados sem target allocation (PR #117 — jun/2026):** Holdings com qty/value zero e sem `target > 0` sao ocultados visualmente em `filteredHoldings` (useMemo em `App.jsx`) — nao sao deletados do Redis. Helper module-level `isZeroHolding(h)` cobre os 3 modos: manual qty_price (`qty === 0`), manual value (`manualValue === 0`), auto (`qty === 0`). Regra: `isZeroHolding(h) && !(h.target > 0)` → suprimido. Holdings com target definido permanecem visiveis (placeholders intencionais de rebalance). Denominador do `SectionLabel of={}` usa o mesmo filtro para manter contagem consistente. Cash accounts nao sao afetados (`isCash` roda antes do filtro).

### Resolucao de `assetClass` para holdings `type: "auto"` (ago/2026, merge `89e3055`, v1.16.6)

Bug corrigido: `holding.assetClass` de holdings `type: "auto"` era sobrescrito a cada refresh de preco pelo `finnhubIndustry`/`sector` que `api/price.js` retornava (Finnhub para US, brapi para BR) — ex: DELL (registrada como `Alternative` nas transactions) aparecia como "Stocks"/industry no card "Portfolio Composition" e no filtro de asset class. `api/price.js` **nao retorna mais `assetClass` derivado de industry/sector** — o campo foi renomeado `industryLabel` e nao e consumido pelo frontend (so referencia/debug futuro).

Nova precedencia em `src/App.jsx`, para todo holding `type: "auto"`:

1. `assetClassOverride` (setado manualmente pelo usuario)
2. `assetClass` da transaction **mais recente** daquele ticker (`resolveAssetClassFromTx(ticker, transactions)`)
3. `inferAssetClass(ticker)` (heuristica ja existente — ETFs conhecidos, regex CUSIP/B3/US)
4. `assetClass` ja salvo no holding (ultimo fallback, evita downgrade quando nada mais resolve)
5. `"Uncategorized"`

`applyTxAssetClass(holdings, transactions)` aplica essa precedencia e roda nos mesmos 3 sync points que `applyTxQty` (load inicial — funciona como scrub/backfill automatico das holdings ja desalinhadas, sem migracao manual —, Refresh All, `handleTransactionsChange`).

**Deteccao de classe mista:** se as transactions de um ticker tem mais de um `assetClass` distinto ao longo do tempo (reclassificacao), `holding.assetClassMixed = true` e o `HoldingRow` exibe um badge de aviso (icone `AlertCircle` vermelho + tooltip) na linha do ticker e na secao "Class" do accordion, avisando que a classe mais recente foi usada mas ha divergencia no historico.

**Regra para o futuro: nunca ler `industry`/`sector`/`industryLabel` de `api/price.js` como fonte de `assetClass`.** A classe de um holding `type: "auto"` deve vir sempre da precedencia acima — `Performance.jsx`, `Dividends.jsx` e `AporteQuinzenal.jsx` ja derivavam `assetClass` das transactions corretamente e nao precisaram de mudanca.

**Edge case conhecido, nao corrigido (fora de escopo):** o dropdown de asset class para holdings `fromCSVImport && !hasTransactions` (`App.jsx`, item 40/PR #115) seta `assetClass` sem setar `assetClassOverride` — pode ser silenciosamente sobrescrito no proximo refresh se o ticker ganhar transactions depois com uma classe diferente. Comportamento pre-existente, nao e regressao deste fix. Ver Pendentes em `docs/Features_Roadmap.md`.

### Holdings manuais — Bank Bonds (PR #93 — jun/2026)

Holdings com `assetClass.includes("Bank Bonds") || derivedFromTransactions === true` sao protegidos de edicao parcial no modal de edicao (`ManualHoldingRow`):
- Input de valor, input de asset class, botao remove e popup de class edit sao ocultados/desabilitados (guard `isBankBonds`).
- `saveEdit` pula patch de `manualValue`, `assetClass`, `assetClassOverride` quando `isBankBonds`.
- Target% permanece editavel normalmente.
- Razao: o holding `bank-bonds-aggregate` e derivado de Transactions (item 37) — permitir edicao manual criaria divergencia entre o holding e o calculo de principal.

### Holdings manuais — Cash (auto-lock via SimpleFin — jul/2026, commit `62161f1`, v1.7.0)

O holding Cash (`CASH_ID = "cash-permanent"`) e sincronizado automaticamente via SimpleFin (Balance Updates aplicam sem revisao manual — ver "SimpleFin Feed — Auto-apply..."). Prop `valueLocked` em `ManualHoldingRow`, calculada como `h.id === CASH_ID && isAdmin`:
- Quando `valueLocked`, o form de edicao mostra "Synced automatically via SimpleFin" em vez de input de valor; `saveEdit()` pula a escrita de `manualValue`/`qty`/`price`.
- Target% permanece editavel normalmente.
- **Gate por admin, nao global:** usuario nao-admin (sem SimpleFin conectado) nunca tem Cash travado.
- Cash fica travado **independente da saude do sync** (erro, sem conexao, stale >48h) — decisao consciente do usuario, sem destrava condicional automatica. O heartbeat de Alerts avisa sobre problemas no sync, mas isso e so notificacao.
- Campo `simplefinSyncedAt` (gravado por `applyFidelityBalanceUpdate`) alimenta o bloco "Last Synced (SimpleFin)" no accordion expandido do holding, separado de `lastUpdated` (generico).

### Holdings manuais — BRA Fixed Income (PR #49 — jun/2026)

Holdings com `assetClass === "BRA Fixed Income"` aceitam valor em BRL (`manualCurrency: "BRL"`):
- Seletor **USD / R$ BRL** nos forms de adicionar/editar
- Valor exibido: BRL ao lado do USD convertido na linha do holding
- Conversão via `usdBrlRate` — buscado em `GET /api/price?fx=USDBRL` (cascata Finnhub → open.er-api → Frankfurter), cacheado em localStorage, atualizado no load e no "Refresh all"
- Tesouro Direto sem fonte live gratuita — mantido manual em BRL (ver Lições Aprendidas)
- CDB Banco Guanabara (`121,50% CDI, venc. out/2028`) — manual em BRL até vencimento; não será renovado

### Rebalance Suggestion card (set/2026, merge `c20d94c`, v1.17.0)

Card no `useMemo` de rebalance de `src/App.jsx`, alvo de duas mudancas pedidas pelo usuario:

- **Classes value-only agora sugerem.** `VALUE_TARGET_CLASSES = new Set(["BRA Fixed Income", "Bank Bonds"])` — unica excecao ao filtro que exclui holdings `manualMode === "value"` do calculo (sem preco por share, "no integer shares to buy"). Para esses dois casos, a sugestao vira um valor em dolar: `deltaShares: null`, `deltaDollars = min(PER_ASSET_TARGET, gap, remainingCash)`, sem banda nem arredondamento. `RebalanceRow` mostra badge `BUY` sem numero quando `deltaShares == null`. Candidatos BRA Fixed Income sao pulados enquanto `usdBrlRate` ainda nao carregou (`holdingValue()` retorna 0 nesse estado, o que infla o gap artificialmente) — `usdBrlRate` entrou nas deps do `useMemo`.
- **Alvo de compra ~$1.000 +/-10% em vez de teto rigido.** `PER_ASSET_CAP` renomeada para `PER_ASSET_TARGET`, com `PER_ASSET_BAND_LOW = 900` / `PER_ASSET_BAND_HIGH = 1100`. Nova funcao pura de modulo `pickShareQty(price, resourceLimit)`:
  - `resourceLimit < 900` (gap ou cash restante pequeno): comportamento antigo — maior qty que couber, sem overshoot deliberado.
  - Senao, `idealQty = Math.round(1000 / price)`; se `idealQty * price` cair em `[900, min(1100, resourceLimit)]`, usa essa qty.
  - Se a banda for inatingivel com qualquer inteiro, `floor(min(1000, resourceLimit) / price)` — o "mais proximo de $1K por baixo".
  - `gap` e `remainingCash` continuam tetos rigidos — so o alvo de $1.000 deixou de ser.
- Preco > $1.100 (1 share ja estoura a banda) -> sugere exatamente **1 share** (set/2026, v1.17.1). Shares sao indivisiveis: nao ha como respeitar o teto do `gap` nesse caso, entao o `gap` e relaxado e o holding aparece na lista em vez de sumir. O orcamento de caixa continua sendo teto rigido — se 1 share nao couber no `remainingCash`, o holding e pulado. `pickShareQty` ganhou um 3o parametro (`cashLimit`) para distinguir os dois tetos. Comportamento anterior (v1.17.0) era pular esses holdings; revertido a pedido do usuario.
- Sugestao de BRA Fixed Income exibida em USD apenas, sem linha auxiliar em BRL (nao pedido; ver Pendentes em `docs/Features_Roadmap.md`).
- `VALUE_TARGET_CLASSES` compara contra `h.assetClass` (nao `assetClassOverride`) — seguro porque os dois campos sao gravados juntos para holdings manuais.
- 100% client-side — nenhum endpoint, shape de resposta ou versao de cache mudou. `pickShareQty` nao se defende de `resourceLimit = NaN` (o call site ja garante finito; ver Pendentes).

-----

## 💵 Feature: Contributions (Tab Aporte Quinzenal — PR #112 — jun/2026)

Tab para planejamento e acompanhamento de aportes quinzenais. Arquivo `src/AporteQuinzenal.jsx`.

### Accumulated Investment (out/2026, v1.21.0)

Card colapsavel abaixo de Contribution History, implementado em `src/AccumulatedInvestmentCard.jsx`. Mostra a soma acumulada dos aportes, sem valorizacao de mercado, conforme definicao do usuario. `src/lib/accumulatedInvestment.js` constroi uma serie mensal canonica: DELL excluido, BRL convertido pelo FX atual e Bank Bonds netados com piso zero por MES, igual as barras mensais de Contribution History (diferente do clamp por quinzena de Contribution Capacity). Meses sem aportes carregam o saldo anterior; Month/Quarter/Half/Year selecionam o saldo acumulado final do periodo, mantendo o mesmo total ao trocar agrupamento.

Cada barra informa Y/Y e M/M, Q/Q ou H/H; Year mostra somente Y/Y. Comparacoes usam o periodo calendario correspondente e sao calculadas antes dos filtros; base ausente ou zero exibe `--`. Filtros independentes selecionam periodos inteiros e nao reiniciam o acumulado. Na v1.21.1, o grafico usa a mesma largura e altura de 240px de Contribution History, sem scroll horizontal ou labels sobrepostos nas barras. Tooltip por toque mostra legenda, saldo, Y/Y e M/M, Q/Q ou H/H (Year apenas Y/Y); o periodo corrente mostra MTD/QTD/HTD/YTD, sem "As of". Valores monetarios respeitam `valuesHidden` e percentuais permanecem visiveis. Os seletores dos dois cards usam M/Q/H/Y, como Income History.

Validacao: 11 testes novos, parse, build e auditoria aprovados; 100 portfolios aleatorios em quatro agrupamentos conferidos contra as barras mensais existentes. QA Chromium com fixtures em 390/1024px aprovou filtros, seletores, tooltip e mascara, sem overflow da pagina ou erros de runtime. Feature commit `0adf49e`, merge em `main` `b20e62e` e build pos-merge verde. Apos autorizacao explicita do usuario, push de codigo e docs para `pnetto-pixel/aa-findocs` concluido em out/2026; deploy automatico esperado, sem producao verificada. Nenhum endpoint ou contrato de cache foi alterado.

### Comparativos to-date nos historicos (out/2026, v1.21.4)

Nos dois historicos, YTD/HTD/QTD correntes comparam com o mesmo trecho calendario: Y/Y ate o mesmo mes/dia do ano anterior; Q/Q ou H/H ate o mesmo mes relativo/dia do periodo anterior. Exemplo em 30/10: QTD compara com 1-30/10 do ano anterior e 1-30/07. No acumulado, a base e o saldo historico ate cada corte, recalculando o net mensal de Bank Bonds sem transacoes posteriores ao corte. Fim de mes e 29/02 sao limitados ao ultimo dia valido do mes de referencia. Periodos encerrados e MTD mantem a regra anterior; transacoes futuras nao entram no Contribution History. Testes em `test/to-date-history.test.mjs` cobrem ambos os graficos, filtros, bonds e limites de calendario.

### Contribution History - popup de comparativos (out/2026, v1.21.2)

Popup por clique/toque compartilha `GrowthTooltip` com Accumulated Investment: legenda, valor, Y/Y, M/M-Q/Q-H/H (Year apenas Y/Y) e MTD/QTD/HTD/YTD no periodo corrente, sem "As of". `src/lib/contributionHistory.js` preserva os valores e filtros existentes e calcula bases no historico completo por periodo calendario exato; base ausente/zero mostra `--`. Mascara monetaria preservada. Na v1.21.3, taxas positivas usam verde, negativas vermelho e zero branco nos popups de ambos os historicos; bases indisponiveis continuam em cinza. Teste puro cobre comparativos, filtros, Bank Bonds e FX.

### Logica de rollover de quinzena (Chunk A — frontend puro)

- `planTotal` = total do mes fixo (entrada manual: Fixed + Dividends + DELL + Extras).
- 1a quinzena: meta = `halfPlanned = planTotal / 2`; realizado = `half1Auto` (derivado de Transactions via `computeHalfInvested`).
- 2a quinzena: meta = `half2Target = halfPlanned + max(0, halfPlanned - half1Auto)`. Deficit da 1a rola; excesso na 1a reduz a meta da 2a. Total do mes nunca muda.
- UI: sufixo "+R$X rollover" na card da 2a quinzena quando ha deficit.
- Linha totalizadora "Month total / Invested / Remaining for month" = `max(0, planTotal - (half1Auto + half2Auto))`. Exibe estado "Month Done" em verde quando quitado.

### Historico de capacidade de aporte (Chunk B — Redis)

#### Storage

- Chave Redis: `portfolio:<auth.storageKey com :holdings substituido por :contributions-history>:contributions-history` — objeto JSON mapeando `"YYYY-MM"` para snapshot.
- Formato do snapshot: `{ monthlyFixed, dividends, dellSale, dellSaleMode?, extras, planTotal, invested, savedAt }`. Desde v1.28.0, `dellSaleMode: "manual"` distingue um valor DELL escolhido no plano de um snapshot legado calculado automaticamente.
- **Sem versionamento `vN`:** e um store de upsert proprio, nao um cache de calculo. O planejamento salvo em cada snapshot e permanente; o mes corrente e sobrescrito a cada load (idempotente), enquanto o campo realizado `invested` de snapshots anteriores pode ser reconciliado a partir das transacoes atuais.
- Endpoint: `api/contributions-history.js` (GET + PUT). `authenticate(req)` de `lib/auth.js`. `getRedis()` de `lib/redis.js`. O mesmo PUT aceita `{ month, snapshot, reconcileInvested? }` e faz uma unica operacao read-modify-write: atualiza o snapshot do mes corrente e, quando o mapa opcional e enviado, altera **somente `invested`** nos meses que ja existem. Nunca cria um mes historico ausente por causa da reconciliacao e preserva `monthlyFixed`, `dividends`, `dellSale`, `extras`, `planTotal` e o `savedAt` historico.
- **Arquivo tambem serve uma segunda rota nao relacionada a Contributions (PR #128, jul/2026):** `?resource=alerts-read` (funcao `handleAlertsRead`) sincroniza o estado "lido" do painel de Alerts (Bell) — consolidado aqui em vez de um arquivo `api/alerts-read.js` novo por causa do limite de 12 Serverless Functions do Vercel Hobby plan. Ver "Painel de Alerts" e Decisoes Tecnicas.

#### Auto-snapshot e reconciliacao retroativa do realizado (out/2026, v1.20.4)

A cada load do componente, o mes corrente e enviado via PUT com os valores atuais. No mesmo request atomico, `reconcileInvested` recalcula o realizado de **todos e somente** os meses que ja possuem snapshot, usando o log de transacoes atual. Isso corrige retroativamente compras adicionadas depois do fechamento do mes (caso real: bond de $995 comprado no fim de set/2026, lancado manualmente apenas em outubro, elevou `invested` de $16,132.24 para $17,127.24).

A reconciliacao nao reconstroi nem altera o planejamento historico: `monthlyFixed`, `dividends`, `dellSale`, `extras` e `planTotal` permanecem como foram salvos; meses sem snapshot continuam ausentes. `Balance` nao e persistido separadamente — a tabela sempre o deriva de `planned - invested`, portanto acompanha automaticamente o realizado corrigido.

O calculo retroativo usa a mesma semantica da contribuicao corrente: DELL e excluido; compras comuns entram pelo custo; Bank Bonds usam `max(0, buys - redemptions)` **por quinzena** antes da soma mensal (mantem o clamp e impede que um resgate de outra quinzena apague aporte novo); transacoes BRL sao convertidas para USD pela cotacao USD/BRL atual. Como a cotacao nao e congelada no snapshot, o `invested` historico em BRL pode variar quando o FX atual mudar — trade-off consciente desta correcao.

Edicoes rapidas da configuracao podem disparar autosaves consecutivos. O cliente serializa os PUTs numa fila baseada em `Promise`, evitando que uma resposta antiga termine depois e sobrescreva uma gravacao mais nova. O endpoint valida `reconcileInvested`, ignora meses/chaves/valores invalidos e aplica a reconciliacao junto do snapshot corrente na mesma escrita Redis.

#### Tabela "Contribution Capacity History"

Renderizada em `src/AporteQuinzenal.jsx`. Colunas: Month, Fixed, Dividends, DELL, Extras, Planned, Invested, Balance. Scroll horizontal com `overflowX: auto` + `WebkitOverflowScrolling: touch` para iPhone. Valores mascarados por `valuesHidden`. Ordenada mais-recente-primeiro. Celulas sem dado (meses anteriores ao primeiro uso) exibem `--`.

#### Limitacao conhecida

Meses anteriores ao primeiro uso da feature nao possuem `monthlyFixed`/extras gravados no Redis — o historico so existe a partir da primeira vez que o usuario carregou a tab apos o deploy do PR #112. O historico se acumula organicamente daqui para frente.

#### Restore de `extras` a partir do snapshot Redis (PR #118; corrigido na v1.19.4 — set/2026)

O auto-snapshot do Redis **nao e write-only**: ele tambem serve como rede de seguranca de leitura. Bug original: usuario adicionava uma extra label no card "Monthly Plan" (ex: "BRK.B Sale - $3500") e ela sumia ao reabrir o app no dia seguinte, porque `localStorage["aporteConfig"]` era a unica fonte de verdade para `config.extras` e podia ser perdido (ex: Safari iOS limpando site storage).

O PR #118 restaurava o snapshot quando `(config.extras || []).length === 0`. Isso confundia dois estados distintos: campo `extras` ausente no `localStorage` (storage perdido, deve restaurar) e `extras: []` explicitamente persistido (usuario deletou a ultima entrada, nao deve restaurar). Como o snapshot Redis antigo ainda continha a venda BRK.B de $3.500, cada novo load a ressuscitava.

Fix v1.19.4: `loadConfigState()` registra a presenca explicita da propriedade `extras` via `hasOwnProperty`; `extras: []` funciona como tombstone duravel. O restore one-time so chama o helper puro `extrasFromSnapshotForRestore()` quando a propriedade estava ausente e o snapshot tem dados. Qualquer edicao de extras marca a presenca imediatamente, inclusive a delecao da ultima linha. O helper preserva o mapeamento Redis `{name, amount}` -> estado local `{label, value}` e tem 4 testes de regressao em `test/contribution-extras.test.mjs`: campo ausente restaura; array vazio persistido nao ressuscita; extras locais nao sao sobrescritos; snapshot vazio/ausente e no-op.

**Nao repetir:** para campos restaurados de snapshot, vazio nao significa ausente. A decisao de restore deve usar presenca/proveniencia explicita (tombstone), nunca apenas `length === 0`. Limitacao que permanece: `aporteConfig` ainda nao tem month-scoping real (blob global no localStorage), e se o PUT do snapshot falhar silenciosamente antes do localStorage ser perdido, os dados sao irrecuperaveis.

-----

## 💰 Feature: Dividends (em construção)

Tab nova, arquivo separado (`src/Dividends.jsx`), lazy-loaded como Performance. **US assets only** — income manual foi descartado (decisão jun/2026): a tab cobre apenas dividendos de ativos US via Yahoo. Tesouro/Bank Bonds/BRA Stocks ficam fora por ora.

### Storage

- **Auto income** (US Stocks/ETFs): calculado server-side por `api/dividends.js`, cache Redis versionado. Sem storage manual.
- **Fidelity dividend import (PR #95):** linhas `DIVIDEND RECEIVED`/`CASH DIV` capturadas por `parseFidelityCSV` e armazenadas em `bondIncome` (campo `bondIncome` no blob de `/api/transactions`, mesmo store de interest payments). Campo `kind: "dividend"` distingue de interest (`kind: "interest"`). Enviadas a `/api/dividends` no POST body como fonte autoritativa para os tickers cobertos.
- **SimpleFin ADR custody fees (v1.19.0):** linhas `FEE CHARGED ... (TICKER)` do feed SimpleFin (casos reais: ITUB, NVO) mapeadas em `lib/simplefin-map.js` para `bondIncome` com `kind: "tax"` — mesmo slot ja usado pelo foreign tax withheld da Fidelity (merge `1cde08f`). `api/dividends.js` ja aplica o sinal negativo pra esse `kind`; nenhuma mudanca em `api/dividends.js`/`src/Dividends.jsx` foi necessaria.

### Fontes de dados (validadas via probe PR #58)

| Asset class | Fonte | Metodo |
|---|---|---|
| US Stocks, ETFs, REITs, Bonds ETFs | Yahoo `chart?events=div` | Auto server-side |
| Bank Bonds (CDs/bonds) | So pagamentos reais (Fidelity "INTEREST"/"CASH DIV") | Frontend-only; income real no campo `bondIncome` de `/api/transactions`. Accrual estimado removido de todo Income History/KPIs/cards em jul/2026 (merge `00988bc`, v1.14.1); o card "Bond Projections", ultima estimativa de juros de bond do app, foi removido logo em seguida (merge `038d6fa`, v1.14.2). **Nao existe mais nenhuma estimativa de juros de bond no app.**
| BRA Stocks / BRA Fixed Income | Sem API gratuita | Fora do escopo atual |

### `api/dividends.js` (POST)

- Recebe `{ transactions, bondIncome?, todayISO? }` — `todayISO` documentado no item de timezone abaixo
- Filtra tickers US (non-B3) em `AUTO_CLASSES` (`Stocks`, `Real Estate`, `Alternative`, `Bonds`, `BRA Stocks`)
- **Bank Bonds (CUSIP) nao passam por este endpoint** — income e calculado no frontend a partir so de pagamentos reais do campo `bondIncome` (item 36, PR #86 + #87; accrual estimado removido em jul/2026, merge `00988bc`, v1.14.1 — ver "Bank Bonds interest em todos os cards" abaixo)
- **Fidelity dividend import (PR #95):** eventos `kind: "dividend"` de `bondIncome` usados como fonte autoritativa — `totalReceived` exato (sem reconstrução por $/share × qty). Tickers cobertos por Fidelity pulam Yahoo e Finnhub inteiramente. Cache key inclui hash dos eventos Fidelity (`fd:${hash}`).
- Para tickers NÃO cobertos por Fidelity: busca `chart?events=div` via Yahoo para cada ticker (mesmo host de `perf-history.js`), concorrencia 3
- **Fallback Finnhub:** quando Yahoo retorna null ou objeto vazio (`{}`), chama `fetchFinnhubDividends(ticker, apiKey)` via Finnhub `/stock/dividend`. Finnhub inclui `payDate` diretamente — lookup Polygon e pulado para esses eventos. Reutiliza `FINNHUB_API_KEY`. Confirmado necessario para ADRs US-listados como VALE (NYSE). (PR #94)
- Calcula `qtyHeld` na pay-date cruzando com transactions; ignora eventos com qty <= 0
- Retorna `{ events: [{ date, ticker, assetClass, incomeType: "dividend", amountPerShare, qtyHeld, totalReceived, currency: "USD", source: "api"|"fidelity" }], foreignTax: [{ date, ticker, assetClass, incomeType: "tax", totalReceived (negativo), currency: "USD", source: "fidelity" }], meta }` (campo `payDateUncertain` removido do shape em jul/2026 — ver fix abaixo)
- **Per-(ticker, month) dedup de Fidelity (jun/2026):** Antes, qualquer import Fidelity que cobrisse um ticker o excluia completamente do fetch Yahoo para todos os meses. Corrigido: dedup usa Set `fidelityCoveredMonths` com chave `ticker|YYYY-MM`. Apenas os meses realmente cobertos pelo import ignoram o Yahoo; demais meses do mesmo ticker continuam buscando historico normal.
- **Fix pay-date de ADRs sem cobertura Polygon — caso TSM (jul/2026, merge `d0054d4`):** quando um evento vindo do Yahoo (ex-date + amount) nao resolve pay-date via Polygon, um segundo lookup lazy-por-ticker e disparado via Finnhub `/stock/dividend` (cache Redis dedicado `dividends:paydates:finnhub:v1:{TICKER}`, TTL 7 dias, separado do cache Polygon `dividends:paydates:v1:{TICKER}`) — caminho ADICIONAL que coexiste com o fallback Finnhub do PR #94 sem duplicar eventos. Se nem Polygon nem Finnhub resolvem o pay-date, o evento **nao e descartado**: a ex-date continua sendo usada como `date` (comportamento anterior preservado), mas o evento `source: "api"` ganha `payDateUncertain: true` — requisito nao-negociavel do usuario de nunca mais ter um fallback silencioso pra ex-date. Eventos `source: "fidelity"` e `source: "estimated"` (accrual de Bank Bonds) nao recebem esse campo (nao se aplica). Novo contador `meta.payDatesResolvedViaFinnhub`. Sem `FINNHUB_API_KEY`, degrada graciosamente pra `payDateUncertain: true` sem quebrar. `CACHE_VERSION` `v7 → v8` (shape do evento mudou). **Revertido em jul/2026 (merge `77b4186`, v1.16.3) — ver bug fix abaixo:** o `payDateUncertain: true` acabou virando o proprio bug que a decisao original tentava evitar (fallback silencioso contado como recebido); o campo foi removido e o evento passou a ser descartado nesse caso.
- **$/share e qty derivados tambem para eventos Fidelity (jul/2026, `v8 → v9`):** antes sempre `null` (exibido "—"). Agora `qty = qtyAtDate(transactions, ticker, date)` (mesmo helper dos eventos API) e `amountPerShare = fe.amount / qty` — aproximacao (entitlement e tecnicamente na ex-date, que o export da Fidelity nao da; usamos a data de credito), mas correta no caso comum.
- **Foreign tax withheld em dividendos de ADR — caso TSM/VALE (jul/2026, `v9 → v10`):** linhas `"FOREIGN TAX PAID"` do extrato Fidelity (antes descartadas silenciosamente pelo parser) agora sao capturadas como `bondIncome` `kind: "tax"` e retornadas num array `foreignTax` **separado** de `events` — a linha de dividendo continua com o valor bruto exatamente como a Fidelity reportou (nunca subtraido no proprio endpoint). API mantem a separacao por design (evento de dividendo = fato bruto, imutavel); quem decide onde/como netear e a UI.
  - **Correcao (jul/2026, mesmo dia):** a primeira versao do frontend mergeava `foreignTax` **so** na tabela Dividend History, sob a suposicao errada de que o valor do dividendo ja vinha liquido. Conferido contra um export real da Fidelity: o valor **e bruto** (ex: TSM $8.45 bate exatamente com a taxa oficial $/ADS × qty). Fix: `foreignTax` agora e mergeado direto no `allEvents` de `Dividends.jsx` e `Performance.jsx` (nao mais so na tabela de auditoria) — abate automaticamente de KPIs (All Time/YTD/Month), Income History chart, Position Dividends, Y/Y, Total Return e Div TTM/Total/YoC de Position Performance. `AporteQuinzenal.jsx` (KPI "dividends last month") tambem passou a netear. **Fora do escopo:** o painel de Alerts em `App.jsx` (badge "Dividend paid: $X" de hoje) usa `api/events.js`, um pipeline separado que nao consome `bondIncome`/dados da Fidelity — continua mostrando o valor ao vivo do Yahoo/Polygon, sem tax.
- **Fix — "hoje" usava UTC do servidor em vez do dia local do usuario (jul/2026, `v10 → v11`):** `api/dividends.js` computava `todayISO` via `new Date().toISOString().slice(0,10)` (relogio UTC do Vercel), usado no guard `if (date > todayISO) continue` que exclui dividendos ainda nao pagos. Pra timezones de offset negativo (US Central, Brasil, etc), o UTC vira o dia seguinte horas antes da meia-noite local — caso real confirmado: as 22h50 CDT de 14/jul (UTC ja em 15/jul), a Tab Dividends inteira ja contava um dividendo datado 15/jul como recebido, um dia inteiro adiantado pro usuario. Fix: endpoint agora aceita `body.todayISO` opcional (valida formato `YYYY-MM-DD`) e usa no lugar do UTC do servidor quando presente; sem fallback quebrado (usa UTC se o cliente nao mandar). Os 3 callers (`Dividends.jsx`, `Performance.jsx`, `AporteQuinzenal.jsx`) passaram a enviar `localTodayISO()` — mesmo helper/padrao ja usado em `App.jsx` (Alerts) e `Events.jsx` (agrupamento cronologico, PR #128). `CACHE_VERSION` `v10 → v11` pra invalidar respostas cacheadas com o corte errado.
- **Bug fix — dividendos fantasmas quando o pay date fica incerto (jul/2026, merge `77b4186`, v1.16.3, `v11 → v12`):** o fallback `payDateUncertain: true` (jul/2026, merge `d0054d4`, ver acima) continuava usando a ex-date como `date` do evento e o evento entrava normalmente em `events`/totais — o guard `if (date > todayISO) continue` nunca disparava porque a ex-date quase sempre ja passou (so a pay-date real, desconhecida, estaria no futuro). Confirmado linha a linha contra um extrato real da Fidelity (Accounts History CSV, jun/2026, conta Individual TOD): todo dividendo com pay date resolvido bateu centavo a centavo; 4 eventos com `payDateUncertain=true` (REXR $118.76, STAG $84.20, NKE $22.14, TSM $8.59, total $233.69) nao existiam no extrato porque o pagamento real cai num mes posterior (TSM e ADR e paga em outubro; os demais tinham ex-date em 30/06 ou 01/06 com pagamento real em julho). Fix: novo guard `if (payDateUncertain) { payDateUncertainSkipped++; continue; }` no loop principal — esses eventos sao excluidos de `events`/totais em vez de contados contra a ex-date. Novo `meta.payDateUncertainSkipped` para telemetria. Campo `payDateUncertain` removido do shape do evento (seria sempre `false` agora). Badge visual "EX-DATE" removido de `src/Dividends.jsx` (codigo morto, a condicao nunca mais e truthy). Efeito colateral positivo: evita um bug futuro de double-count — o de-dupe contra Fidelity e chaveado por `ticker|mes do pay date`; um evento fantasma registrado no mes da ex-date nao seria removido quando o CSV do mes certo importasse depois. **Nao investigado nesta sessao:** o valor por acao do STAG no evento fantasma parecia suspeito ($0.388 vs. ~$0.124/mes esperado) — pode ser bug de agregacao separado, mas como o evento inteiro foi excluido pela correcao, nao foi aprofundado (ver Pendentes no roadmap).
- Cache Redis versionado (`:dividends:v12:<txHash>`), TTL ate proximo fechamento do mercado US (parcial: `PARTIAL_CACHE_TTL_SECONDS = 300` quando nem todos os tickers estao com pay-date quente — ver "Cache compartilhado" abaixo)

### Cache compartilhado entre Dividends/Performance/AporteQuinzenal (set/2026, merge `d818dd5`, v1.18.0)

Antes desta entrega, `POST /api/dividends` tinha 4 pontos de chamada independentes sem cache compartilhado: `Dividends.jsx` e `Performance.jsx` mantinham cada um seu proprio `Map` de sessao (morria no reload, e as duas hasheavam o mesmo payload com formatos de objeto diferentes, entao nunca colidiam mesmo entre si); `AporteQuinzenal.jsx` nao tinha cache nenhum (refazia o fetch toda vez que a tab montava); `warmUpTabCaches` (`App.jsx`) disparava o fetch de warm-up mas descartava o resultado (`.catch(() => {})`) — so aquecia o Redis, nunca o cliente. Isso deixava a linha "Dividends (last month)" do card Monthly Plan (tab Contributions) em "Loading..." por muito tempo mesmo com o resto do card ja preenchido.

Adicionalmente, `api/dividends.js` so gravava o cache Redis quando `allWarm` (todos os tickers do request com pay-date resolvido e quente). Com `MAX_FRESH_PAYDATE_FETCHES = 5` (throttle do Polygon free tier) e TTL de pay-date de 7 dias, um portfolio com 15-20 tickers pagadores em cache frio nunca conseguia cachear — cada request refazia o pipeline inteiro (Yahoo + Polygon + Finnhub).

**Fix:**
- Novo modulo `src/lib/dividendsCache.js` (sem dependencia de React/DOM): hash FNV-1a sobre um payload **normalizado** `{ transactions, bondIncome, day }` (o objeto e reconstruido na mesma ordem de chaves internamente — a ordem dos argumentos no call site nao importa mais). Cache em 2 camadas: `Map` em module scope (sobrevive a remounts de tab, morre no reload) + `localStorage` (chave `divCache:v1:<hash>` → `{ data, cachedAt }`), tudo em try/catch com degradacao silenciosa. API exportada: `fetchDividendsCached({ auth, transactions, bondIncome, todayISO })` → `{ cached, fresh }`, mais `setDivCacheEntry`/`getDivCacheEntry`/`divCacheHash`. Poda lazy (1x por sessao) de entradas de dias anteriores no `localStorage`, tocando so o prefixo `divCache:v1:`.
- Render otimista nos 3 call sites (`Dividends.jsx`, `Performance.jsx`, `AporteQuinzenal.jsx`): aplica `cached` imediatamente quando existe, dispara `fresh` **sempre** em background e sobrescreve silenciosamente quando chega. Falha do `fresh` so cai para estado de erro visivel quando nao havia `cached` — nunca substitui dado bom ja em tela por mensagem de erro.
- `App.jsx`: `warmUpTabCaches` agora grava o resultado do warm-up no cache compartilhado via `setDivCacheEntry`/`divCacheHash`, em vez de descarta-lo.
- `api/dividends.js`: nova constante `PARTIAL_CACHE_TTL_SECONDS = 300`; o cache Redis **sempre** grava agora — TTL cheio (`secondsUntilNextMarketClose()`) quando `allWarm`, 5 min quando parcial. Concorrencia do fetch Yahoo/Finnhub subida de 3 para 6. `CACHE_VERSION` mantido em `v12` (o shape do JSON nao mudou, so a politica de cache).

Build verde (`✓ 2312 modules transformed`) na branch e novamente apos o merge; `node test/perf-history.test.mjs` 11/11. Confirmado que os early-returns de erro (400/401/503/405) acontecem antes da geracao da `key` em `api/dividends.js`, entao respostas de erro nunca sao cacheadas. Nenhuma dependencia nova.

### UI (`src/Dividends.jsx`)

- **Income History card** (mesmo design do "Portfolio Performance & Net Worth"): titulo + KPIs (All Time / YTD / This Month) **dentro** do card. Bar chart com views `Month | Quarter | Half | Year`.
  - **Filtro por ano** (PR #62): dropdown `<select>` com "All years" + anos presentes nos dados (ordem decrescente). Substituiu os inputs de date range From/To.
  - **Filtros de ticker e asset class no bar chart** (PR #89): originalmente dois dropdowns single-select acima do bar chart (opcoes derivadas dos eventos carregados, indicador de borda dourada quando filtro ativo). **Evoluidos para multi-select via popover custom no PR #124 — ver abaixo.**
  - **Redesign visual do bloco de filtros do grafico (PR #119, jul/2026):** so reorganizacao de layout, sem mudanca de logica/dados. Seletor de granularidade (era botoes "Month"/"Quarter"/"Half"/"Year") agora mostra labels curtos **M / Q / H / Y** (texto completo continua acessivel via `title` no hover/long-press) e foi movido para ficar colado imediatamente acima do grafico. Ordem final das secoes de filtro: Year filter -> Ticker/Asset Class filter (selects) -> seletor M/Q/H/Y. O bloco de texto descritivo ("US dividends only...") e o espacamento abaixo do grafico foram removidos.
  - **Filtros Year/Ticker/Asset Class viram multi-select com popover custom (PR #121-#124, jul/2026):** continuacao do PR #119, mesmo arquivo. **PR #121:** Year virou multi-select via `<select multiple>` nativo. **PR #122:** opcao "All years" removida; botao "Clear" dedicado adicionado. **PR #123:** botao Clear movido para um "x" sobreposto no canto superior direito de cada seletor. **PR #124 (final):** `<select multiple>` nativo abre um bottom-sheet OS-controlado no iOS/WebKit sem hooks de customizacao (sem como injetar um botao Clear no header nativo, que so tem setas de navegacao + um X que apenas fecha, sem resetar selecao) — os 3 selects nativos (Year, Ticker, Asset Class) foram substituidos por um componente proprio `FilterMultiSelect`: chip-trigger que abre um popover proprio (nao nativo) com checkboxes e header "Clear" + "x" lado a lado, controle total do visual. Ticker e Asset Class tambem viraram multi-select (antes single-select com opcao "All ..."). Labels dos triggers mostram "Years"/"Tickers"/"Classes" quando nada esta selecionado (antes "All tickers"/"All asset classes"). Resultado: tres chips lado a lado acima do grafico, cada um abrindo popover custom de checkboxes; seletor M/Q/H/Y (PR #119) permanece colado ao grafico logo abaixo. Ver Decisoes Tecnicas e Licoes Aprendidas para o motivo tecnico da migracao.
  - **Y/Y nos KPIs YTD e This Month** (PR #62): variacao percentual ano-a-ano exibida abaixo do valor principal. `priorYtd` e `priorMonth` calculados no useMemo `kpis`.
  - **Comparador M/M e Y/Y com MTD como ancora** (out/2026, v1.20.3; refinamento do item 19): o bloco no topo mostra MTD uma unica vez. A caixa M/M exibe o mes anterior completo + delta contra MTD; a caixa Y/Y exibe o mes equivalente do ano anterior completo + delta contra MTD. O KPI "This Month", que duplicava MTD, foi removido. O gate existente foi preservado: o comparador fica oculto quando o filtro seleciona apenas anos historicos. Tudo deriva do `useMemo kpis`, sem novo fetch ou mudanca de API.
  - **Bank Bonds interest em todos os cards — accrual estimado REMOVIDO (PR #86 + #87 + #88, item 36; bugfix jul/2026 — commit d93cd87, merge b96922a; remocao definitiva jul/2026 — merge `00988bc`, v1.14.1):** `buildBondEvents(transactions, bondIncome, todayISO)` no frontend gera eventos no **mesmo shape** dos dividendos de acoes, mas agora **so a partir de pagamentos reais** (`source: "fidelity"`, do campo `bondIncome` importado do Fidelity "INTEREST"/"CASH DIV"). O array `allEvents` (acoes + bonds) alimenta **todos** os cards: KPIs (All Time/YTD/This Month), bar chart, Position Dividends (YoC/Recovered de CUSIPs via cost basis), Dividend History e tabela Y/Y — todos passam a refletir **so dado real**; os valores CAEM para usuarios com Bank Bonds sem cobertura completa de pagamentos reais importados (comportamento desejado, decisao explicita do usuario). `bondLabel` virou a constante fixa `"bond interest"` (antes variava conforme havia mistura real/estimado). Badge "EST" e tooltip removidos do `DividendHistoryTable`. O guard `if (e.source !== "estimated")` no `useMemo kpis` (comparacao Y/Y) foi removido junto — nao tinha outra semantica alem de excluir estimados, que ja nao existem mais.
    - **O que foi deletado:** o step 3 (estimated accrual) de `buildBondEvents`, a funcao `accrueByFreqAsEvents`, e os helpers orfaos `minISO`/`addDaysISO` em `src/Dividends.jsx`. Em `src/Performance.jsx`, `buildBondEvents` foi reduzida ao "step 1" (so pagamentos reais) — assinatura `buildBondEvents(bondIncome)`, ja que `freqByCusip` nunca era consumido nesse arquivo; deletados como codigo morto `parseBondNotes`, `daysBetweenISO`, `minISO`, `freqFromDays`, `FREQ_DAYS`, `addDaysISO`, `accrueByFreqAsEvents`. **A assinatura de `buildBondEvents` agora DIFERE entre os dois arquivos** (`Dividends.jsx`: `(transactions, bondIncome, todayISO)`; `Performance.jsx`: `(bondIncome)`) — consequencia aceita da duplicacao por convencao do projeto (arquivos separados, ver Decisoes Tecnicas), coerente com o que cada call site de fato usa.
    - **Cards afetados em `Performance.jsx`:** `Div TTM`, `Total Div`, `YoC %` e o `totalReturn` do grafico de comparacao tambem paravam de contar accrual estimado — esse era o consumidor **sem nenhum badge visivel**, entao os numeros vinham inflados silenciosamente ali (ver Licoes Aprendidas).
    - **Historico do que existia antes (contexto para git blame):** entre PR #86/#87/#88 e o bugfix do commit d93cd87, o accrual coexistia com pagamentos reais — dimensionado pela frequencia calibrada (`freqByCusip[cusip]` -> `couponFreq` -> `"monthly"`), so emitido para periodos inteiramente decorridos, com `accrueFrom = ultimoPagamentoReal + 1 dia`. Essa mecanica inteira foi descontinuada nesta sessao; ficou preservada so no card Bond Projections (ver abaixo), que sempre foi forward-looking e sempre teve badge proprio.
    - **Nao tocados de proposito (v1.14.1):** `src/lib/bankBonds.js`, `src/AporteQuinzenal.jsx`, `api/dividends.js`, `src/Events.jsx`. Sem mudanca de backend, sem bump de cache Redis, sem migracao — os eventos estimados eram 100% client-side (recomputados a cada load), nunca persistidos.
- **Dividends Monthly Map** (jul/2026, merge `bfe852c`): card colapsavel (fechado por default, `mapOpen` state), posicionado logo apos "Income History" e antes de "Position Dividends". Heatmap ano x mes do total de dividendos recebidos por mes — soma de `totalReceived` de `allEvents` (mesmo dado ja usado pelos KPIs: stock dividends + bond interest + foreign tax negativo, valor liquido). Escala de cor single-hue dourada (`heatColorAmount`, baseada em `T.gold`), intensidade proporcional ao valor do mes. Coluna "Total" por ano = soma simples dos 12 meses (nao TWR/compounding). Meses sem eventos ficam com celula transparente, sem "0". Anos em ordem decrescente. 100% derivado de dados ja carregados no client — sem chamada de API nova.
- **Position Dividends** (card no padrao de "Position Performance"): colunas Ticker (sticky) · Total · YTD · Y/Y YTD · YoC · Recovered. Sortavel, linha TOTAL no topo. **YoC** = dividendos TTM / cost basis (yield on cost convencional). **Recovered** = dividendos acumulados / cost basis (quanto do custo ja voltou via proventos). Y/Y YTD = este ano vs mesmo periodo ano anterior.
  - **Toggle By Ticker / By Asset Class** (PR #62, movido para header PR #93): toggle posicionado no header do card, alinhado a direita; `e.stopPropagation()` impede colapso acidental. Quando "By Asset Class", agrega dividendos por classe derivando a classe das transactions. Header sticky muda de "Ticker" para "Class".
  - **By Class colapsavel com chevron (PR #92):** modo "By Asset Class" agora exibe grupos colapsaveis identico ao `YearVsYearTable`. `buildClassGroups()` computa subtotais; `collapsedClasses` state (Set) + `toggleClass()` handler; `renderGroupHeaderRow()` com ChevronDown rotacionado -90deg quando collapsed. Default: todos os grupos fechados ao montar com `groupMode === "class"` (via `useEffect`). Ao expandir, exibe tickers individuais ordenados por total desc. Funcao `buildAssetClassRows` (modo flat legado) foi removida.
  - **Filtro multi-select de ticker (PR #126, draft):** mesmo padrao de `TickerFilterPopover` da Position Performance (icone `Filter` no header Ticker, popover custom com checkboxes) — componente duplicado localmente neste arquivo, state independente. Aplicado em `displayRows`, na linha TOTAL (`aggPositions`) e em `buildClassGroups`.
- **Dividend History** (auditoria): tabela colapsavel com todo historico de pagamentos (Date · Ticker · $/Share · Qty · Total), ordenada por data desc, scroll vertical. Quarto card — apos "Dividends Monthly Y/Y".
  - **Badge "EX-DATE" — REMOVIDO (jul/2026, merge `77b4186`, v1.16.3):** existia desde `d0054d4`, exibido na coluna Ticker quando `e.payDateUncertain === true` — cor ambar `#e0a458`. Removido como codigo morto junto com o bug fix que passou a descartar esses eventos inteiramente em `api/dividends.js` (o campo `payDateUncertain` nunca mais chega truthy do backend) — ver "Bug fix — dividendos fantasmas quando o pay date fica incerto" acima. Antes disso o badge era a UNICA sinalizacao visual do caso; nenhum calculo/KPI a consumia, o que e justamente a raiz do bug (fallback silencioso pros agregados).
  - **Foreign tax withheld — badge "TAX" + breakdown gross/tax/net (jul/2026):** o array `foreignTax` retornado por `api/dividends.js` e mergeado direto no `allEvents` (ver acima) — visivel em toda a tab, nao so aqui. Nesta tabela, linhas de imposto aparecem com badge vermelho "TAX", `$/Share`/`Qty` = "—", `Total` negativo em vermelho. Quando ha ao menos uma linha de imposto visivel, uma barra de resumo Gross/Foreign Tax/Net aparece acima da tabela — o `TOTAL` row ja soma tudo automaticamente (dividendos + impostos negativos = liquido), sem calculo extra.

### Dividends Monthly Y/Y (ex-"Year vs Year Table", itens 29/41/42/43 — jun/2026)

- `buildYoyData(events)` — funcao pura fora do componente, chamada via `useMemo`. Agrupa eventos por ticker e mes para o ano corrente vs ano anterior.
- **Card "Dividends Monthly Y/Y"** (renomeado de "Year vs Year"): colapsavel, posicionado na ordem (1) Income History, (2) Position Dividends, (3) Dividends Monthly Y/Y, (4) Dividend History.
- **Month selector:** dropdown com todos os meses com dados (CY ou PY). Default = mes corrente (`new Date().getMonth() + 1`) se presente nos dados; caso contrario, ultimo mes com dados.
- **Tabela:** linhas = assets, colunas = PY (muted) · CY · Delta $ · Delta %. Linha TOTAL fixa no topo. Scroll horizontal no mobile. Empty state por mes.
- **Headers sortaveis (jul/2026 — commit `0ecde97`):** click no header de qualquer coluna ordenavel alterna asc/desc (`sortCol`/`sortDir` state), com indicador visual `↕` (inativo) / `↑`/`↓` (ativo) — mesmo padrao do `PositionDividendsTable` no mesmo arquivo. Default `sortCol: "cy"`, `sortDir: "desc"` (antes: sort fixo por `cy+py` combinado, sem toggle). Ordenaveis: nome (string, `localeCompare`), PY, CY, Delta $ (`cy-py`), Delta % (`py>0 ? (cy/py-1)*100 : null`, nulls sempre no fim). Aplicado nos 3 niveis (classGroups, tickers dentro de grupo, tickerRows flat); linha TOTAL fica fora do sort.
- **Group by Asset Class colapsavel (item 43):** state `collapsedClasses` (Set), `toggleClass`, `classGroups` useMemo, `renderGroupHeaderRow` com ChevronDown rotacionado. Default collapsed ao ativar "By Class" — todos os grupos fechados, mostrando so a linha de subtotal do grupo. `useEffect` com `[groupMode]` dep re-colapsa grupos ao trocar para "By Class" (PR #93). Ao expandir, exibe tickers individuais da classe. Toggle "By Ticker" retorna para view flat. Toggle posicionado no header do card, alinhado a direita (PR #93). Mesmo padrao visual do Position Performance.
- Nota de UX: quando um ticker pagou no ano anterior mas nao pagou no mes do ano atual, o indicador "tri 100%" nao e exibido — aceitavel para agora, pendente de polish futuro.

### Card Bond Projections — REMOVIDO (jul/2026, merge `038d6fa`, v1.14.2)

Card colapsavel que projetava cupons futuros de bonds em aberto (`buildBondProjections`, commit d6dc43b, estendido PR #107), com badge "EST" proprio. **Removido a pedido explicito do usuario**, logo apos a remocao do accrual estimado dos demais cards (v1.14.1): a decisao final foi que o app nao exibe nenhuma estimativa de juros de bond, nem retroativa nem forward-looking — so dado real vindo do SimpleFin (`bondIncome`) ou do import da Fidelity.

Removidos junto com o card (todos em `src/Dividends.jsx`, ninguem mais os consumia): `buildBondProjections`, o state `bondProjOpen`, o useMemo `bondProjections`, os helpers `parseBondNotes` / `daysBetweenISO` / `freqFromDays` / `FREQ_DAYS`, o step 2 de `buildBondEvents` (calibracao de `freqByCusip`, que existia so para alimentar as projecoes) e o `const todayISO`. `buildBondEvents` ficou com assinatura `buildBondEvents(bondIncome)`, agora identica a copia em `src/Performance.jsx`. Diff liquido: 388 linhas removidas, 10 adicionadas.

As notas historicas abaixo descrevem o card enquanto existia, preservadas para git blame (`FREQ_DAYS` module-level, frequencia calibrada via `freqByCusip`, intervalDays fixo por frequencia, valor `principal x couponPct/100 x intervalDays/365`) — nada disso existe mais no codigo.


-----

## 📅 Feature: Events (commit aecef28 — jun/2026)

Tab nova, arquivo separado (`src/Events.jsx`), lazy-loaded como Performance e Dividends. **US tickers only** — BRA Stocks excluidos (sem API gratuita de earnings/splits para B3). Apenas tickers US (non-B3, non-CUSIP, non-tesouro-*) extraidos das Transactions do usuario sao enviados ao endpoint.

### Endpoint `api/events.js`

- `POST { tickers }`, auth obrigatoria (mesmo padrao de `api/dividends.js`)
- Janela server-side: `hoje-30d` a `hoje+90d`, resultados ordenados por data asc
- Cache Redis **GLOBAL** (sem storageKey): chave `events:v1:{hash(tickers_ordenados)}`, TTL ate proximo fechamento do mercado US — eventos de calendario sao fatos publicos; usuarios com os mesmos tickers compartilham cache
- Falhas por ticker/fonte sao silenciosas: campo `meta.tickersFailed` acumula erros; resposta nunca derruba por falha parcial

### Tipos de evento

| Tipo | Fonte primaria | Fallback |
|---|---|---|
| `ex_dividend` | Yahoo `chart?events=div` | Finnhub `/stock/dividend` (para ADRs) |
| `payout` | Gerado quando payDate (Polygon cache) difere da ex-date | — |
| `split` / `reverse_split` | Yahoo `chart?events=split` | Polygon `v3/reference/splits` |
| `earnings` | Finnhub `/calendar/earnings` | Yahoo `chart?events=earn` |

- `payout` reutiliza o cache Polygon de pay dates ja warm pela Tab Dividends (`dividends:paydates:v1:{ticker}`) — sem custo adicional de API
- `meta.earningsSource` reporta de onde vieram os earnings (`finnhub` | `yahoo`)
- Eventos `split` com `denominator > numerator` = reverse split

### UI `src/Events.jsx`

- Export default `EventsView({ auth, onAuthFail, valuesHidden })` — `valuesHidden` mascara os valores em $ de dividendo (jul/2026; antes recebido mas nao usado, ver item abaixo)
- Busca `GET /api/transactions` ao montar (tambem le `bondIncome`, jul/2026), extrai tickers US elegiveis (exclui B3 via `isBrazilianTicker`, CUSIPs, `tesouro-*`), entao `POST /api/events`
- Filtro client-side por tipo: pills All | Ex-Div | Payout | Earnings | Split — sem novo fetch ao mudar o filtro
- Agrupamento cronologico: "Last 7 Days", "Last Month", "Today", "This Week", "Next Week", depois buckets mensais "Mon YYYY"
- Eventos passados com `opacity: 0.55`; eventos futuros em destaque normal
- Badges: ex_dividend/payout dourado, earnings `#60a5fa`, split `#a978a9`
- Estados: loading / erro / vazio com mensagens especificas
- Sem recharts; inline styles com tokens `T` e `FONT_*` (mesmo padrao das outras tabs)
- **Earnings beat/miss (jun/2026):** `EventDetail` para tipo `earnings` exibe, quando `epsActual` esta disponivel: "Est: $X -> Reported: $Y" com indicador colorido beat (verde) / miss (vermelho) / in-line (neutro). Eventos futuros (so `epsEstimate`) continuam inalterados — sem regressao.
- **Beat/miss vira badge colorido + valor $ de dividendo pago/estimado (jul/2026):** duas mudancas. **(1)** O indicador beat/miss deixou de ser texto inline e virou um pill colorido (`BeatMissPill`, mesmo padrao visual do `TypeBadge`) — mais proximo do peso visual do painel de Alerts. **(2)** Cards `ex_dividend`/`payout` ganharam uma linha de valor em $ (nao so $/share): usa o valor exato importado da Fidelity (`bondIncome`, `kind:"dividend"`, ja liquido de `kind:"tax"` do mesmo ticker+data — mesma fonte/netting do badge de Alerts e da Tab Dividends) quando disponivel; senao estima via `qty atual do ticker × $/share`. Rotulo "Dividend paid: $X" pra eventos passados/hoje (`ev.date <= todayISO`), "Estimated dividend to be paid: $X" pra eventos futuros; quando a estimativa nao vem de import real, ganha sufixo "(est.)". `ex_dividend` so mostra essa linha quando nao ha `payDate` conhecido (i.e., nao existira um card `payout` separado pra carregar o valor) — evita duplicar o valor nos dois cards do mesmo dividendo. `netQty` (qty atual, mesma simplificacao do Alerts — nao qty-na-ex-date) e `fidelityAmountByKey` (Map `TICKER|YYYY-MM-DD` -> valor liquido) calculados via `useMemo` no componente principal. `valuesHidden` (recebido mas nunca usado antes) agora mascara esses valores em $.
- **Bug fix — timezone incorreto no agrupamento cronologico (PR #128, jul/2026):** o calculo de "hoje" usava `new Date().toISOString().slice(0,10)` (UTC), classificando eventos errado no agrupamento Today/Last 7 Days e no `isPast` (opacity de eventos passados) para usuarios em timezone negativo (Brasil, UTC-3) perto da virada do dia UTC. Substituido por `localTodayISO(d)` (ajusta pelo offset de timezone do browser). Mesmo helper duplicado em `src/App.jsx` para o painel de Alerts — ver "Painel de Alerts".

### Limitacoes conhecidas / pendencias de validacao em producao

- **Yahoo `events=earn`** pode retornar apenas earnings passados dependendo do ticker/janela — se confirmado, earnings futuros dependem exclusivamente de `FINNHUB_API_KEY`. Comportamento nao validado em producao (hosts bloqueados no sandbox de implementacao).
- **Splits sem Polygon:** se `POLYGON_API_KEY` estiver ausente, o fallback de splits nao funciona — apenas o Yahoo e suficiente para a maioria dos casos.
- **BRA Stocks fora do escopo:** sem API gratuita de earnings/splits para tickers B3.
- **Filtro net qty > 0:** `extractEligibleTickers` exclui tickers com posição líquida ≤ 0 — sells totais ou posições zeradas não geram chamadas à API. (commit d6dc43b)

-----

## 🔔 Feature: Split Detection & Approval (commit 4e66bd9 — jun/2026)

Sistema que detecta automaticamente splits/groupings ja ocorridos (dados Yahoo/Polygon) ainda **nao refletidos** no historico de transacoes, sinaliza com icone de sino (Bell) + badge no header do app, e oferece um fluxo de aprovacao. Estende o item 35 (SplitModal manual) com deteccao automatica.

### Endpoint `api/split-detect.js`

- `POST { tickers }`, auth obrigatoria.
- Busca **TODOS** os splits historicos (Yahoo `chart?events=split` com `range=10y`, **sem** filtro de janela; fallback Polygon `v3/reference/splits`), concorrencia 3.
- Cache Redis **GLOBAL** proprio: chave `splitdetect:v1:{hash(tickers)}`, TTL ate o fechamento do mercado US.
- **Endpoint separado de `api/events.js`** (que filtra janela -30d/+90d) porque a deteccao precisa do historico completo de splits desde a 1a transacao — ver Decisoes Tecnicas.

### Modelo de dados `splitEvents`

Array no blob de `/api/transactions` (espelha `bondIncome`):

```js
{ ticker, date, numerator, denominator, status: "applied" | "dismissed", appliedAt }
```

- `PUT /api/transactions` agora faz **uma unica leitura read-modify-write** que preserva `bondIncome` E `splitEvents` quando o body os omite. Payload final: `{ transactions, bondIncome, splitEvents, savedAt }`.

### Helper `applySplitToTransactions` (exportado, `src/Transactions.jsx`)

`applySplitToTransactions(transactions, { ticker, date, numerator, denominator })` — module-level, ajusta `qty × (num/den)`, `price × (den/num)`, grava audit trail (`splitAdjusted`, `originalQty`, `originalPrice`, `splitDate`), guard rigoroso `tx.date < splitDate`. `SplitModal.handleApply` foi refatorado para usa-lo (o caminho manual agora tambem grava `splitDate`). `saveTransactionsToServer` ganhou 4o arg opcional `splitEvents`.

### UI e fluxo (atualizado nos PRs #105/#106)

- Funcao pura `detectPendingSplits(transactions, detectedSplits, splitEvents)` (idempotente via decided-set + guard `splitAdjusted && splitDate`). `refreshPendingSplits` (POST nao-bloqueante, failure-silent) dispara no load e apos `handleTransactionsChange`.
- **Revisao de splits vive na Tab Transactions** (PR #105): card colapsavel "Splits / Groupings" (`src/Transactions.jsx`, abaixo da toolbar, acima do form de nova tx) com seção **Pending** (preview por split: qty→nova, preco→novo, total invariante; botoes Approve/Dismiss) e seção **History** colapsavel (`splitEvents` decididos). `TransactionsView` recebe `pendingSplits`, `splitEvents`, `splitActionInFlight`, `onApproveSplit`, `onDismissSplit` como props de `App.jsx`. O botão "Split" manual antigo foi removido da toolbar (`SplitModal` permanece no arquivo só para exportar `applySplitToTransactions`).
- **Approve** (`approveSplit` em `App.jsx`): aplica o ajuste via `applySplitToTransactions`, grava entry `status: "applied"` + data do split, persiste (omite `bondIncome` → servidor preserva), dispara cascade via `handleTransactionsChange` → `applyTxQty` → cache perf-history v12 invalidado. `splitActionInFlight` (key do split) desabilita os botoes + mostra spinner enquanto in-flight.
- **Dismiss** (`dismissSplit`): grava `status: "dismissed"`, persiste, some da lista. Importante porque dados Fidelity geralmente ja vem split-adjusted — o usuario decide por split.

### Painel de Alerts (Bell no header — PRs #105/#106)

O icone Bell deixou de ser especifico de splits e virou um **painel de Alerts** multi-propósito. Tipos de alerta:
- **Split/Grouping pendente** → linha clicável que navega para a Tab Transactions (onde fica o card de revisão).
- **Dividend paid today** → evento `payout` de `/api/events` do dia; calcula o valor pago `qtyHeld × $/share` (`computeNetQty` + `ev.amount`), exibe "Dividend paid: $X" + detalhe "N sh × $Y/sh", respeitando `valuesHidden`. **Override Fidelity (jul/2026):** quando ha um import Fidelity (`bondIncome`, `kind: "dividend"`) para o mesmo ticker+data de hoje, o valor exato substitui a estimativa Yahoo/Finnhub (caso real: badge da AMT mostrava $91.29 de uma estimativa Yahoo desatualizada — $1.79/sh — enquanto o import real da Fidelity, e a Tab Dividends, tinham $71.60). `$/share` do detalhe e re-derivado do valor real (`total ÷ qty`) pra ficar consistente. Foreign tax retido no mesmo dia (`kind: "tax"`) tambem e abatido, mesmo padrao do resto do app — mas so contra um ticker que ja tem linha de dividendo hoje (duas passadas, order-independent, pra uma linha de tax isolada nunca virar override negativo sozinha). `refreshAlerts(txs, bondIncome)` — `bondIncome` agora tambem retornado por `fetchTransactionsForSync(auth, true)`.
- **Earnings released today** → evento `earnings` de `/api/events` do dia.
- **Bond maturity em ≤7 dias** → derivado localmente das transactions (sem API).

`refreshAlerts(txs, bondIncome)` faz merge dos alertas detectados num **log rolante persistido em `localStorage`** (`alertLog`, cap `MAX_ALERT_LOG=50`, exibe os últimos `ALERT_DISPLAY_COUNT=10`). Cada alerta tem `id` estável (`tipo|ticker|data`), `sentDate` (data de detecção) e `read`. O painel agrupa os 10 últimos por `sentDate` via `groupAlertsByDate()` + `formatAlertDate()` ("Today"/"Yesterday"/"Mon D, YYYY"). Read state: `markAlertRead(id)` (botão check por alerta) + `markAllAlertsRead()` (botão no header); lidos ficam dimmed. Badge do Bell = `pendingSplits + alertas nao lidos`.

**`mergeAlerts` atualiza entradas existentes, nao so adiciona novas (jul/2026):** antes, dedup era so por `id` — um alerta ja gravado no `alertLog` (localStorage) nunca era atualizado, mesmo que uma correcao de fonte de dado (ex: o fix acima, Yahoo estimate → valor real Fidelity) mudasse o valor calculado. Caso real: o badge da AMT continuou preso em $91.29 mesmo apos o fix do valor, porque o alerta do dia ja existia no log com o numero antigo. Fix: ao reprocessar, se um alerta detectado tem o mesmo `id` de um ja existente mas payload diferente (`message`/`detail`/`total`/`amount`/etc.), o conteudo e atualizado in-place — preservando `sentDate` original e `read` state (nao reaparece como nao-lido).

**Reconciliacao de alertas de dividendo independente de data (jul/2026):** o fix acima nao bastou sozinho — `mergeAlerts` so recebe alertas *recem-detectados*, e o loop de deteccao em `refreshAlerts` so processa eventos de `/api/events` com `ev.date === todayISO` (evento de hoje). Um alerta gravado no dia em que o dividendo pagou fica fora desse loop em qualquer carregamento posterior (a data ja nao e mais "hoje"), entao nunca mais era reprocessado — mesmo apos importar o extrato real da Fidelity depois. Caso real: badge da AMT continuou em $91.29 mesmo apos os dois fixes anteriores, porque na hora do fix o pay date de 13/jul ja nao era mais "hoje". Fix: `refreshAlerts` ganhou um segundo passo, independente do loop de deteccao — a cada carregamento, reconcilia **todos** os alertas `type:"dividend"` ja gravados (qualquer data, extraida do proprio `id`) contra um mapa completo `bondIncome` (ticker+data → dividendo liquido de tax), corrigindo `total`/`amount`/`message`/`detail` in-place sempre que o valor real disponivel divergir do que esta salvo.

**alertLog scoped por usuario (PR #109):** a chave do localStorage e derivada por `alertLogKey(auth)` — `alertLog:g:<email>` para Google ou `alertLog:p:<senha[:8]>` para password auth. Migra one-time da chave legada `"alertLog"` no mount para preservar historico existente. Sem scoping, dois usuarios no mesmo browser contaminavam os estados de leitura um do outro.

**Bug fix — dep array do useEffect de persistencia do alertLog (jun/2026):** `auth` adicionado ao dependency array do `useEffect` que escreve `alertLog` no localStorage em `src/App.jsx`. Sem `auth` no array, a closure capturava a chave de armazenamento do mount inicial; se `auth` mudasse (ex: refresh de token Google), a escrita continuava usando a chave antiga enquanto a leitura ja usava a nova, causando alertas re-aparecendo como nao lidos.

**Sincronizacao cross-device do estado "lido" via servidor (PR #128, jul/2026):** `alertLog` continua a fonte primaria em `localStorage` (scoped por usuario, PR #109), mas o campo `read` agora tambem e sincronizado com o servidor para cobrir o caso de dois devices (ex: marcar como lido no PC, abrir 1h depois no iPhone). Rota `?resource=alerts-read` dentro de `api/contributions-history.js` (GET/PUT), chave Redis `portfolio:email:<hash>:alerts-read`. No load inicial, `fetchAlertsReadFromServer` busca `readIds` do servidor e sobrescreve `read: true` nos alertas ja carregados do localStorage; `markAlertRead`/`markAllAlertsRead` continuam com update local otimista, mas agora tambem disparam `saveAlertsReadToServer` (fire-and-forget) em background.

**Fix de timezone no calculo de "hoje" (PR #128, jul/2026):** `new Date().toISOString().slice(0,10)` usa UTC, nao a data local do device — em qualquer timezone negativo (ex: usuario reportou o bug estando em Austin, TX — US Central, UTC-5/-6), a noite de domingo local ja e segunda-feira em UTC, podendo marcar um dividendo como "pago hoje" incorretamente. Helper `localTodayISO(d)` le o offset de timezone do proprio browser/device (`getTimezoneOffset()`, nao hardcoded a nenhum fuso especifico) antes de fatiar a data — substitui as comparacoes de "hoje" no painel de Alerts. Ver tambem "Feature: Events" (mesmo fix aplicado la). **Nao assumir que o usuario esta no Brasil so porque o app tem features BRL/B3** — confirmado que ele usa o app de fora do Brasil tambem (Austin, TX).

### Fora do escopo

- B3/CUSIP (sem API gratuita de splits), undo de approve, validacao de ticker.

### Pendencia de validacao em producao

- Reachability Yahoo/Polygon do `api/split-detect.js` **nao validada em producao** (hosts externos bloqueados no sandbox de implementacao).

-----

## 🖱️ Feature: Scroll Hint (indicador de swipe horizontal em tabelas — jul/2026, commit `cfb5d3b`, merge `0e4f9b0`, merged em main)

Feature puramente visual/client-side, inspirada no statusinvest.com.br: tabelas cujo conteudo nao cabe na tela do iPhone (scroll horizontal necessario) ganham um indicador ensinando que da pra arrastar.

### Componente `ScrollHintTable`

Duplicado module-level (sem shared module entre arquivos `src/`, mesma convencao ja adotada por `TickerFilterPopover`/`FilterMultiSelect`/`cardHeaderStyle`/`CardTitle`) em 5 arquivos: `src/Transactions.jsx`, `src/Performance.jsx`, `src/Dividends.jsx`, `src/AporteQuinzenal.jsx`, `src/App.jsx`.

Dois elementos visuais independentes:

1. **Fade de borda persistente** (esquerda/direita) — gradiente sutil sinalizando conteudo cortado. Sempre visivel quando `scrollWidth > clientWidth` (checado via `ResizeObserver`), **independente** de qualquer flag de dismiss. Prop `fadeBg` ajusta a cor do gradiente para bater com o fundo real de cada card (`T.bg`/`T.card`/`T.cardElev`). Prop `leftFadeOffset` (usa a constante `TICKER_COL_WIDTH = 92px`) evita que o fade esquerdo fique escondido atras de colunas `Ticker` com `position: sticky`.
2. **Pill "Swipe" animado, one-shot** — texto + 2 icones `ChevronRight` (lucide-react) com oscilacao `translateX` em loop continuo (via `setInterval` + `transition` inline, sem `@keyframes` novo) **enquanto o usuario nao interagir** — chama atencao indefinidamente ate o gesto acontecer (ajuste jul/2026: removido o timeout automatico de ~4s da v1, que fazia o hint sumir sozinho antes do usuario notar). Dispensado **somente** por scroll horizontal real (`scrollLeft > 4`), com fade-out suave. Persistencia via `localStorage.setItem("scrollHintSeen", "1")` — **flag global**, sem escopo por usuario/conta: uma vez dispensado em qualquer tabela, nao aparece mais em nenhuma tabela/sessao futura. Respeita `prefers-reduced-motion` (desativa so a animacao, mantem o pill visivel estatico ate o dismiss por scroll).

### Call sites (11)

Tabela principal de Transactions, Position Performance, Position Dividends, Contribution Capacity History, Dividends Monthly Y/Y, Dividend History, Bond Income Audit Panel, Fidelity Import staged review, Splits/Groupings preview, Bond Projections payments, preview do modal "Import Allocation Targets" (`App.jsx`).

### Fora de escopo (por pedido explicito do usuario)

Graficos (`recharts`), tab bar do view switcher (`App.jsx`), pills de filtro de Events (`Events.jsx`), `SplitModal` (componente morto, nunca renderizado).

### Notas

100% client-side/visual — nenhuma mudanca em `api/`, `lib/`, contratos de dados, cache ou Redis. Auditoria aprovou sem bloqueadores; 2 achados cosmeticos de baixissima severidade registrados como nao-bloqueantes (ver "Lições Aprendidas"). Pendencia: validacao visual em iPhone real ainda nao feita (ver "Estado Externo" abaixo).

-----

### SimpleFin Feed — Fidelity automation, Fase 1 (jul/2026)

Plano completo em [`docs/plans/simplefin-fidelity-feed.md`](./plans/simplefin-fidelity-feed.md) (ver §6 pra fases, §2 pro shape do payload real). Fase 0 (probe) entregou o dump do payload real; esta fase entrega o mapper + staging + UI.

- **`lib/simplefin-map.js` (módulo puro, novo arquivo em `lib/` — não `src/lib/`):** `mapSimplefinPayload(payload)` filtra por `isFidelityOrg` (org.name/domain contendo "fidelity" — obrigatório, uma conexão SimpleFin traz todas as instituições linkadas) e retorna `{ transactions, bondIncome, balanceCandidates, unmapped }`. Reconhece por regex sobre `description`, na ordem: ciclo INTEREST EARNED CASH/REINVESTMENT CASH (excluído), DISTRIBUTION (excluído), FOREIGN TAX (checado antes de DIVIDEND), DIVIDEND (exceto REINVEST), INTEREST (bond/CD — vira `bondIncome`), REDEMPTION PAYOUT (vira `sell` de Bank Bonds, qty=amount/1000, price=1000, ticker = texto da description já que o feed não traz CUSIP), YOU BOUGHT/SOLD (heurística, mas SimpleFin só reporta `amount` total sem qty/price estruturados — vai pra `unmapped`, nunca inventa números), qualquer outra coisa → `unmapped`. `balanceCandidates`: Cash de `account['available-balance']` (fallback pro holding sintético `CASH`); Bank Bonds soma `market_value` de holdings com `symbol === "" && description !== "CASH"`. 16 testes em `test/simplefin-map.test.mjs` (fixtures sintéticas, sem dados reais do usuário).
- **`api/fidelity-pending.js` estendido** (sem arquivo novo — limite de 12 functions do Vercel Hobby): `POST ?resource=sync` (admin-only) faz o fetch real, mapeia, e faz merge/dedupe no `:fidelity-pending` — dedupe forte por `simplefinId` nativo + fallback `dupKey`/`bondKey` contra live (`:transactions`) e o que já está staged; throttle de 6h via `lastSyncAttempt` gravado no próprio blob (aplica mesmo em falha, pra nunca martelar o Bridge). `GET ?resource=status` expõe `{ connected, lastSync, lastError, nextSyncAt }` sem fazer fetch. Novo `PUT` (parcial — só substitui os arrays presentes no body, preserva `lastSync`/`lastError`) é como o client remove linhas aprovadas/dispensadas do staging sem zerar o resto.
- **Card "Fidelity Import" (`src/Transactions.jsx`) virou um grupo de 4 seções:** Trades (já existia), **Income** (dividend/interest/tax — ganhou checkboxes + Approve/Discard própria; antes era aprovado junto com trades sem listagem visível), **Balance Updates** (Cash/Bank Bonds propostos vs atuais, Approve/Dismiss por linha), **Unmapped** (somente leitura — nunca descartado silenciosamente). Botão "Sync Fidelity" + "Last sync" só pra admin (`isUserAdmin`, mesmo gate do card "SimpleFin Probe" da Fase 0).
- **Balance Updates:** Approve de Cash grava direto em `manualValue` do holding `cash-permanent` (efeito imediato no Dashboard). Approve de Bank Bonds grava `marketValueOverride`/`marketValueOverrideAsOf` no holding `bank-bonds-aggregate` — campo aditivo, porque `manualValue` daquele holding é recalculado a cada mudança de transação por `applyBankBondsHolding` (App.jsx) a partir do principal derivado das transações, e sobrescreveria qualquer valor de mercado gravado ali. **Atualizado (v1.16.4):** `applyBankBondsHolding` foi extraída de `App.jsx` para `src/lib/bankBonds.js`; `marketValueOverride` virou só referência/back-compat — `bondMarketValues` (por bond) é a fonte real de current value. Ver "Bank Bonds — bugfix Holdings vs Position Performance divergindo" mais abaixo.
- **`src/App.jsx`:** `TransactionsView` ganhou os props `holdings`, `onApproveFidelityBalance`, `onDismissFidelityBalance`. Nova função `applyFidelityBalanceUpdate(candidate)` aplica Cash/Bank Bonds aprovados ao state `holdings` (que já auto-salva via o efeito debounced existente).
- Build + as 4 suites de teste (analytics + fidelity-parser + perf-history + simplefin-map, 70/70) verdes.
- **Superseded (jul/2026, commit `62161f1`):** a secao "Balance Updates" (Approve/Dismiss por linha, descrita acima) foi removida — Cash e Bank Bonds agora sao aplicados automaticamente, sem revisao manual. Ver "SimpleFin Feed — Auto-apply de Cash e Bank Bonds" mais abaixo.

-----

### SimpleFin Feed — Fidelity automation, Fase 2: exibicao do `marketValueOverride` (jul/2026, merge `eecf52c`, v1.3.1)

Fecha a lacuna deixada pela Fase 1: o campo `marketValueOverride`/`marketValueOverrideAsOf` (gravado no holding `bank-bonds-aggregate` quando o usuario faz Approve de um Balance Update de Bank Bonds no card "Fidelity Import") era persistido mas nao lido em lugar nenhum. Agora e exibido.

- **`src/App.jsx`, componente `ManualHoldingRow`:** novas variaveis derivadas (~linha 5978-5997) — `hasMarketValueOverride` (`holding.marketValueOverride != null`), `marketValueDelta` (`marketValueOverride - value`, onde `value` e o principal derivado de transacoes), `marketValueDeltaColor` (verde/vermelho por sinal, mesmo padrao visual de `dayColor`) e `marketValueAsOf` (parse robusto de `marketValueOverrideAsOf`, aceita `YYYY-MM-DD` ou ISO timestamp completo).
- **Decisao de UX:** exibicao vive dentro do accordion expandido do holding (`driftOpen`, ~linha 6198-6221) — "Market Value (SimpleFin)" + valor mascaravel (`valuesHidden`/`maskMoney`) + delta colorido + data "as of" — nao no card compacto/fechado. Escolhido por ser informacao secundaria de reconciliacao, nao um numero primario do Dashboard; so aparece quando o campo esta setado (hoje so `bank-bonds-aggregate` grava).
- **Decisao tecnica:** o delta **nao reusa o prop `deltaColor`** ja existente no componente (usado pro drift de rebalanceamento) — semantica diferente ("valor de mercado SimpleFin vs. principal" vs. "peso atual vs. peso alvo"). `marketValueDeltaColor` e uma variavel local nova, mesmo padrao visual (verde/vermelho por sinal) mas calculo e fonte de dado independentes, evitando acoplar dois conceitos nao relacionados.
- Escopo puramente de exibicao — sem endpoint/schema/cache novo, `package.json` bumpado `1.3.0 -> 1.3.1` (patch).
- Fora do escopo (permanece pendente): resolucao de CUSIP individual por bond (feed SimpleFin nao traz CUSIP — reconciliacao agregada e decisao de design permanente, nao uma limitacao temporaria); Fase 4 (multi-usuario / claim de setup token).

-----

### SimpleFin Feed — Fidelity automation, Fase 3: hardening + limpeza (jul/2026, commit `fbc9a15`, merged em main)

Ultima fase planejada antes da Fase 4 (multi-usuario, ainda pendente). Fecha o plano [`docs/plans/simplefin-fidelity-feed.md`](./plans/simplefin-fidelity-feed.md) (ver §6).

- **Heartbeat de sync no painel de Alerts (Bell):** nova funcao `refreshSimplefinHeartbeat()` em `src/App.jsx`, admin-only (reusa `isAdmin`, ja existente via `useMemo`), chamada no load effect logo apos `refreshAlerts(txs, loadedBondIncome)`. Busca `GET /api/fidelity-pending?resource=status`, cujo shape real e `{ ok, connected, lastSync, lastError, nextSyncAt }` (sem `simplefinErrors`). Threshold: dispara alerta se `lastError` esta presente na ultima tentativa, OU se `lastSync` e nulo/mais antigo que 48h. Tres mensagens possiveis: erro real (`"SimpleFin: falha ao sincronizar — <erro>"`), nunca sincronizado (`"SimpleFin: nunca sincronizado"`), ou stale com contagem de dias (`"SimpleFin: sem sincronizar ha N dia(s)"`). Reusa o padrao `mergeAlerts`/`setAlertLog` ja existente (mesmo usado por split, dividendo, earnings, bond maturity) — novo `type: "simplefin_heartbeat"`, sem componente de UI novo. **Diferenca importante:** o `id` e estavel (`"simplefin_heartbeat"`, sem data embutida), entao quando o sync volta a ficar saudavel o alerta precisa de remocao **explicita** via `setAlertLog(prev => prev.filter(a => a.id !== HEARTBEAT_ID))` — os outros tipos de alerta "somem" implicitamente porque o id embute a data e nunca mais bate.
- **Remocao do caminho scraper obsoleto (nunca ativado em producao):** deletado `api/ingest-fidelity.js` — libera 1 slot de Serverless Function do Vercel Hobby (de 12/12 para 11/12). Deletado o diretorio `docs/plans/scraper/` inteiro (README.md, parse-fidelity.mjs, scrape.mjs, package.json, workflow-sync.yml). `api/fidelity-pending.js`: comentario de cabecalho atualizado — nao referencia mais `ingest-fidelity.js` como endpoint companheiro ativo; documenta que o staging e populado so via `?resource=sync`. Confirmado por grep full-repo: nenhuma referencia restante a `ingest-fidelity` em `api/`, `lib/`, `src/`, `vercel.json` — so em docs historicos (`docs/plans/item-38-fidelity-export-automation.md` e `docs/plans/item-38-activation-runbook.md`, mantidos intencionalmente por documentarem decisao historica). `constantTimeEqual` (usado por `ingest-fidelity.js`) ja vivia em `lib/auth.js` desde o hardening batch — nada ficou orfao.
- `package.json` `1.3.1 -> 1.4.0` (minor). Build (`npm run build`, vite, 2309 modulos) e suite completa `test/*.test.mjs` (70 casos) verdes.
- Pendente: Fase 4 (multi-usuario / claim de setup token) — ver `docs/plans/simplefin-fidelity-feed.md` §6.

-----

### SimpleFin Feed — Auto-apply de Cash e Bank Bonds + Cash read-only em Holdings (jul/2026, commit `62161f1`, merged em main, v1.7.0)

Extensao pontual sobre as Fases 1-3 (nao uma nova fase do plano `docs/plans/simplefin-fidelity-feed.md`): decisao explicita do usuario de abrir mao da revisao manual (Approve/Dismiss) especificamente para os dois Balance Updates do SimpleFin — Cash e Bank Bonds. Trades e Income do card "Fidelity Import" continuam 100% manuais, intocados.

- **Auto-apply em `src/Transactions.jsx`:** os dois pontos que antes so computavam `freshBalance` e enfileiravam para aprovacao (`setPendingBalance`) — effect de load on-mount e dentro de `runFidelitySync()` (disparado pelo botao "Sync Fidelity") — agora chamam `onApproveFidelityBalance?.(c)` automaticamente para cada candidate fresco, e sempre limpam `balanceCandidates` no staging remoto (`patchPendingFidelity`). Secao "Balance Updates" (Approve/Dismiss por linha) removida inteiramente do card "Fidelity Import" — nao sobra nada para aprovar. Codigo morto removido junto: `approveBalanceCandidate`, `dismissBalanceCandidate`, estado `pendingBalance`/`balanceActionId`, prop `onDismissFidelityBalance`/`fidelityBalanceActionInFlight`. Badges de contagem do card "Sync & Automation" ajustados.
- **Protecao contra double-apply:** novo `appliedBalanceIdsRef` (`useRef(new Set())`), chave composta `` `${candidate.id}:${candidate.proposed}` `` — nao so `candidate.id`. O `id` e deterministico por conta+tipo (`lib/simplefin-map.js`/`computeBalanceCandidates`) e nunca muda entre syncs; so a chave composta com o valor proposto permite reaplicar quando o saldo real muda, e ainda bloqueia reprocessamento do mesmo valor numa janela de corrida antes do `holdings` prop atualizar.
- **Fix em `pruneUnchangedBalanceCandidates`:** candidate de Bank Bonds agora compara contra `holding.marketValueOverride` (era `manualValue`, campo errado — `manualValue` de Bank Bonds e derivado das transacoes, nao o valor de mercado).
- **`src/App.jsx`:** novo campo `simplefinSyncedAt`, gravado por `applyFidelityBalanceUpdate` (branch `kind === "cash"`) — timestamp dedicado do ultimo sync bem-sucedido, separado de `lastUpdated` (generico, bumpado por qualquer edicao inclusive Target%). Novo bloco "Last Synced (SimpleFin)" no accordion expandido (`driftOpen`) do holding Cash, espelhando o bloco ja existente de Bank Bonds (`marketValueOverrideAsOf`). Nova prop `valueLocked` em `ManualHoldingRow`, calculada como `h.id === CASH_ID && isAdmin` — gate por admin, nao global: usuario nao-admin (sem SimpleFin conectado) nunca tem Cash travado, senao perderia a unica forma de manter o saldo atualizado. Quando `valueLocked`, o form de edicao mostra "Synced automatically via SimpleFin" em vez de input, e `saveEdit()` pula a escrita de `manualValue`/`qty`/`price` (guard `!isBankBonds && !valueLocked`) — Target% continua editavel normalmente. Bank Bonds **nao mudou de comportamento** — ja era read-only desde o PR #93 (`isBankBonds` guard), independente da nova prop `valueLocked`.
- **Decisao de design (usuario, consciente):** Cash fica sempre travado para o admin na Tab Holdings, independente da saude do sync SimpleFin (erro, sem conexao configurada, ou stale >48h) — sem destrava condicional automatica. Se o sync quebrar por dias, a correcao do valor de Cash exigiria intervencao fora do app (Redis direto/chat), nao pelo app. Trade-off aceito conscientemente em troca de simplicidade. O heartbeat de Alerts (`refreshSimplefinHeartbeat`) ja avisa sobre erro/staleness do sync, mas isso e so notificacao — nao desbloqueia o campo.
- Backend `api/fidelity-pending.js` intocado; sem bump de `CACHE_VERSION`; sem mudanca de shape no Redis `:fidelity-pending`. `package.json` `1.6.0 -> 1.7.0` (minor).
- **Auditoria (2 rodadas):** rodada 1 reprovou por bug bloqueante — `appliedBalanceIdsRef` usava so `c.id` como chave (sem o valor), travando o candidate permanentemente apos a primeira aplicacao; atualizacoes reais de saldo em syncs seguintes eram descartadas silenciosamente apesar do toast de sync reportar sucesso. Fix (chave composta `id:proposed`) aplicado e aprovado na rodada 2. Merge direto em `main` via `git merge --no-ff`, sem PR — commit `62161f1`.
- Pendente: Fase 4 (multi-usuario / claim de setup token).

-----

### SimpleFin Feed — Auto-discard silencioso de "Electronic Funds Transfer Received" (jul/2026, sha `7a11f40`, merged em main, v1.7.1)

Transacoes Fidelity com description "Electronic Funds Transfer Received" caiam em `unmapped` (reason "unrecognized description") a cada sync. Como a dedupe em `api/fidelity-pending.js` so compara contra o staging atual, nao contra o historico de decisoes ja tomadas (dentro da janela de 44 dias, `SIMPLEFIN_WINDOW_DAYS`), o mesmo item reaparecia sync apos sync exigindo Dismiss manual repetido.

- **`lib/simplefin-map.js`:** terceiro padrao de exclusao silenciosa, `EXCLUDE_EFT_RECEIVED_RX = /^ELECTRONIC FUNDS TRANSFER RECEIVED/i`, aplicado em `mapOneTransaction()` no mesmo bloco de excludes ja existente (`EXCLUDE_CASH_CYCLE_RX` para EARNED CASH/REINVESTMENT CASH, `DISTRIBUTION_RX`), antes de qualquer classificacao (foreign tax, dividend, interest, redemption, trade) e antes do fallback `unmapped`. `{ excluded: true }` — nunca chega a `unmapped`, nunca aparece na UI.
- **Escopo:** so "Received", nao "Sent" — decisao explicita do usuario. Um EFT enviado pode representar saida real de capital que vale rastrear; um EFT recebido ja e capturado pelo balance update de Cash (auto-apply, ver secao acima), entao e puro ruido de staging.
- Teste novo em `test/simplefin-map.test.mjs` (bloco "excluded cycles"), cobrindo o caso real `'Electronic Funds Transfer Received (Cash)'`.
- Sem mudanca em `api/fidelity-pending.js`, sem bump de cache.

**Observacoes levantadas na mesma sessao (pesquisa, sem mudanca de codigo — ver detalhes em `docs/Features_Roadmap.md`, secao Pendentes/SimpleFin):**
1. Bank Bonds na tab Holdings e derivado do replay de transacoes (`computeBankBondsPrincipal`), independente do valor de mercado real do SimpleFin (`marketValueOverride`, so exibido como referencia). Ponto cego identificado e nunca testado: multiplas contas Fidelity gerando `balanceCandidate` de bank-bonds cada uma escrevem no mesmo holding agregado, sem somar.
2. Matching de bonds por CUSIP individual permanece fora de escopo — decisao de design permanente ja documentada (Fase 2), nao um gap novo.
3. Inferir trades via diff pre/pos-sync do SimpleFin nao existe hoje (sem mecanismo de snapshot/diff de holdings) — seria feature nova, nao mapeada; SimpleFin nao expoe cost basis por holding individual.

-----

### Bank Bonds — Consolidacao Holdings vs Position Performance (jul/2026, sha `400568e`, merged em main, v1.8.0)

Fecha o "ponto cego" #1 levantado na sessao anterior (ver acima): o usuario via 4 numeros divergentes para o mesmo holding Bank Bonds (Total Cost e Current Value diferentes entre a tab Holdings e o card Position Performance). Objetivo: 2 valores canonicos — **Custo** (das transacoes, identico nas duas telas) e **Current Value** (do SimpleFin quando disponivel, senao igual ao custo).

- **Causa raiz:** duas implementacoes divergentes do mesmo replay de transacoes Bank Bonds coexistiam — `computeBankBondsPrincipal` (ticker-agnostica, `App.jsx`) e `computeBankBondsValueAt` (agrupada por ticker/CUSIP, `Performance.jsx`). Quando um bond vencia, a redemption vinda do SimpleFin usava o texto da `description` como pseudo-ticker (o feed nao traz CUSIP) — se esse texto nao batia com o ticker da compra original, o agrupamento por ticker criava uma posicao orfa de venda que nunca baixava o custo da compra real, inflando o Total Cost agregado no Performance. O "Current Value" do Performance tambem nunca usava o dado real do SimpleFin — era uma projecao sintetica (custo + juros lineares a partir de coupon%/maturity extraidos de `notes`).
- **Novo modulo compartilhado `src/lib/bankBonds.js`:** move `computeBankBondsPrincipal` (de `App.jsx`) e `computeBankBondsValueAt` (de `Performance.jsx`) para uma unica fonte de verdade. `computeBankBondsValueAt` ganhou uma pre-passagem de resolucao de ticker: para redemptions do SimpleFin (`tx.redemption === true`) cujo ticker bruto nao bate com nenhuma compra conhecida, tenta resolver via `extractBondMeta` (`src/lib/parsing.js`, ja usado pelo import CSV) comparando `descKey` (issuer+coupon%+maturity) contra as compras Bank Bonds que tem `couponRate`/`maturityDate`/`shortName` preenchidos — mesmo padrao ja usado por `src/Transactions.jsx` para resolver CUSIP faltante no CSV. Corrige o matching retroativamente para bonds importados via CSV; bonds inseridos manualmente (sem esses campos) continuam sem match — comportamento antigo preservado, degrada sem quebrar.
- Novo helper `listBankBondsTickers` — evita que o grafico Composition Evolution por Ticker perca a linha "decaindo a zero" de um bond ja resgatado.
- **`src/Performance.jsx`, `positionRows`:** Current Value de Bank Bonds agora le `marketValueOverride` da holding `bank-bonds-aggregate` (via prop `holdings`, ja recebida) em vez da projecao de juros. Sem override disponivel: `Current Value = Total Cost` (gain/loss zero — decisao explicita do usuario). Com override: distribuicao proporcional do valor real do SimpleFin entre os tickers Bank Bonds visiveis, por peso de `totalCost`.
- **Safety-net:** `console.warn` se a soma pos-fix divergir do valor canonico (`computeBankBondsPrincipal`) por mais de 1 centavo — sinaliza redemptions nao resolvidas sem tentar uma segunda correcao automatica.
- A projecao de juros linear foi mantida INTACTA dentro de `computeBankBondsValueAt` — ainda e a unica fonte de dado para a serie historica do grafico Composition Evolution (nao ha snapshot real do SimpleFin para datas passadas). So o consumidor Position Performance parou de usa-la.
- `BANK_BONDS_ID` (`"bank-bonds-aggregate"`) ficou duplicado como string constante em `App.jsx` e `Performance.jsx` (comentado, para evitar import circular — `Performance.jsx` e lazy-loaded a partir de `App.jsx`) — decisao consciente do auditor, baixo risco. **Atualizado (v1.16.4):** a copia em `App.jsx` foi eliminada — `BANK_BONDS_ID` e `applyBankBondsHolding` (tambem antes em `App.jsx`) agora vivem em `src/lib/bankBonds.js`. A copia em `Performance.jsx` permanece (mesmo motivo de import circular).
- Novo `test/bank-bonds.test.mjs` (5 testes): match exato, resolucao via `descKey`, redemption orfa sem match, `computeBankBondsPrincipal` como referencia canonica.
- 100% client-side — sem mudanca em `api/fidelity-pending.js`, sem bump de cache de `perf-history`.

**Limitacao conhecida, documentada explicitamente:** a resolucao de ticker so funciona para bonds importados via CSV Fidelity (unicos com `couponRate`/`maturityDate`/`shortName` gravados). Bonds inseridos manualmente continuam sem matching individual — o SimpleFin nao retorna CUSIP, decisao de design permanente ja documentada (Fase 2 do SimpleFin Feed). **Nao validado empiricamente:** se a `description` do SimpleFin e byte-identica a "Symbol Description" do CSV Fidelity para o mesmo bond — forte probabilidade (mesma instituicao, mesmo texto fonte), mas sem confirmacao por par real observado ainda. Validar apos o primeiro sync real pos-deploy: Holdings "valor principal" deve bater com Position Performance "Total Cost" (linha resumo Bank Bonds), e "Market Value (SimpleFin)" deve bater com "Current Value" (mesma linha).

-----

### SimpleFin Feed — Bank Bonds "sumindo" do fluxo: diagnostico + fixes (jul/2026, sha `fe72fbe`, merged em main, v1.8.1)

Item 3 da sessao de continuacao SimpleFin (escopo: "matching de bonds — alguns nao estao retornando"). Uma investigacao dentro da mesma sessao levantou 4 causas tecnicas candidatas para Bank Bonds "sumirem"/nao aparecerem no fluxo SimpleFin; esta entrega endereca 2 delas como bugs reais, resolve 1 como falso-alarme (so copy), e deixa 1 documentada como decisao de produto (nao mexida).

**Diagnostico das 4 causas:**

1. **Falso alarme, resolvido so via copy:** compra de bond nunca vira transacao automatica do SimpleFin (o feed nao estrutura trades) — mas isso ja cai corretamente no bucket `unmapped` existente (nunca era descartado silenciosamente). O problema era so falta de comunicacao clara. Fix: copy da secao "Unmapped — needs review" em `src/Transactions.jsx` agora menciona explicitamente compra de bond/CD novo como um dos motivos de uma linha aparecer ali.
2. **Decisao de produto, nao implementada:** janela fixa de 44 dias do sync (`SIMPLEFIN_WINDOW_DAYS`, `api/fidelity-pending.js`) — eventos (interest/redemption) mais antigos que isso nunca sao buscados. Aumentar tem trade-off (mais chamadas a Bridge do SimpleFin, risco de acionar advisory de cap). Fica documentada como limitacao conhecida, nao mexida.
3. **Bug real, corrigido:** `computeBalanceCandidates` (`lib/simplefin-map.js`) tinha dois filtros silenciosos no loop de holdings ao somar Bank Bonds — um pra excluir acoes/ETFs (`symbol !== ""`, comportamento correto, mantido intacto) e outro pra excluir `market_value` invalido (`!isFinite(mv)`, esse SIM era um bug — holding de bond valido podia sumir da soma sem nenhum sinal). Fix: `computeBalanceCandidates` agora retorna `{ candidates, skipped }`; holdings com `market_value` invalido entram em `skipped` (mesmo shape de `unmappedItem`) e sao mesclados no array `unmapped` ja exposto na UI — aparecem em "Unmapped — needs review" em vez de desaparecer silenciosamente.
4. **Bug real, corrigido (o mais arriscado dos quatro):** `applyFidelityBalanceUpdate` (`src/App.jsx`), branch `kind === "bank-bonds"`, descartava o update do SimpleFin com um toast de erro invisivel (roda em background, sem o usuario olhando) quando a holding agregada `bank-bonds-aggregate` ainda nao existia (so e criada hoje quando o usuario cadastra a primeira transacao Bank Bonds manualmente). Ou seja: usuario conecta o SimpleFin, tem bonds na Fidelity, mas nunca cadastrou nenhuma transacao Bank Bonds ainda -> o valor do SimpleFin era calculado e descartado, sem holding, sem alerta.

**Mudanca tecnica do fix da causa 4 (a parte mais delicada):**

- `applyFidelityBalanceUpdate` agora AUTO-CRIA a holding `bank-bonds-aggregate` quando ela nao existe, com `manualValue: candidate.proposed` (precisa ser o valor real, nao 0 — um filtro existente esconde holdings com valor zero do Dashboard, ver "Auto-hide de holdings zerados"), `marketValueOverride`/`marketValueOverrideAsOf`, e um novo campo `derivedFromTransactions: false`.
- Sem esse novo campo, o holding recem-criado seria zerado de volta no proximo load da pagina: `applyBankBondsHolding` roda em todo load/refresh e recalcula `manualValue` a partir de `computeBankBondsPrincipal(transactions)` — que e sempre 0 sem nenhuma transacao Bank Bonds real. Fix: novo guard em `applyBankBondsHolding` — se a holding existe, nao ha transacao Bank Bonds ainda (`hasBankBondTx === false`), e `derivedFromTransactions === false` (checagem estrita, nao afeta holdings antigas com o campo `undefined` — essas continuam reconciliando normalmente), a funcao retorna `null` (nao reconcilia, nao sobrescreve).
- Quando o usuario finalmente cadastra a primeira transacao Bank Bonds real (`hasBankBondTx` vira `true`), o holding e "graduado": o patch normal passa a setar `derivedFromTransactions: true` tambem, inclusive num caso-limite (`needsGraduation`) onde o `manualValue` ja coincidia com o `principal` recem-computado no momento exato da graduacao — sem esse tratamento a holding ficaria presa em `derivedFromTransactions: false` para sempre nesse cenario especifico.
- **Comportamento resultante documentado (nao e bug):** depois de auto-criada, syncs subsequentes do SimpleFin so atualizam `marketValueOverride`/`marketValueOverrideAsOf` (a referencia de mercado) — o `manualValue`/"Total Cost" fica congelado no valor do primeiro sync ate o usuario lancar a transacao real de compra, que e quando a reconciliacao por transacoes assume de vez.
- Testado via 2 novos casos em `test/simplefin-map.test.mjs` (a mudanca em `App.jsx` nao e testavel via harness — validada por leitura/rastreamento manual de codigo pelo coder e revisao linha a linha pelo auditor, confirmando que os 3 call sites de `applyBankBondsHolding` tratam retorno `null` como "nada mudou", sem risco de apagar holdings do usuario).
- 100% client-side (exceto o pequeno ajuste de shape de retorno em `lib/simplefin-map.js`) — sem mudanca em endpoints, sem bump de cache.

-----

### SimpleFin Feed — Resolucao de ticker em transacoes de INTEREST (jul/2026, sha `747fcc2`, merged em main, v1.9.0)

Fecha a segunda metade do item 3 da sessao de continuacao SimpleFin ("interests nao estao batendo" — a primeira metade, "matching de bonds — alguns nao estao retornando", ja foi resolvida em `fe72fbe`/v1.8.1, ver secao acima).

**Causa raiz:** diferente de REDEMPTION (ja corrigido via `descKey`, sha `400568e`), acreditava-se nesta sessao que a `description` de uma transacao INTEREST do SimpleFin so carrega o nome do issuer — sem coupon%/maturity. **Essa premissa se revelou falsa (ou o formato mudou desde entao) — corrigida na v1.16.2, ver secao dedicada mais abaixo.** Na epoca desta entrega (v1.9.0), o tratamento era: o `ticker` extraido era so texto de issuer solto, sem CUSIP, que nao batia com o ticker real da posicao — causando linha orfa em `Dividends.jsx`, dado desaparecendo em `Performance.jsx`, e reestimativa de accrual duplicada/inflada em `buildBondProjections`.

**Solucao em duas camadas:**

1. **Auto-resolucao no backend**, cruzando o issuer do interest contra os HOLDINGS retornados pelo SimpleFin no mesmo sync (que tem description COMPLETA, com coupon%+maturity — confirmado em fixture de teste). Quando exatamente 1 holding da conta bate com o issuer (apos normalizacao de espacos/caixa), e esse holding resolve para um CUSIP conhecido do usuario (via `descKey`, mesma tecnica ja usada pra redemption), o ticker do interest e sobrescrito com o CUSIP real automaticamente. Se o match e unico mas o usuario ainda nao tem essa compra cadastrada (sem CUSIP conhecido), o ticker fica como o issuer (status quo) mas o evento carrega um campo `descKey` como dica. Se ha 0 ou 2+ matches (ambiguo — ex: duas contas com bonds do mesmo emissor), nada e resolvido automaticamente — comportamento estritamente conservador, nunca resolve por aproximacao.
2. **Dropdown editavel no card "Fidelity Income"** (`src/Transactions.jsx`), pra quando a resolucao automatica falha/fica ambigua — usuario escolhe manualmente entre os CUSIPs de Bank Bonds ja conhecidos (dropdown, nao texto livre, pra evitar erro de digitacao) antes de aprovar. A escolha e aplicada em `approvePendingFidBond()` antes do calculo de dedupe e do push final.

**Mudanca tecnica:**

- **Novo modulo compartilhado `lib/bond-meta.js`** (raiz do repo, sem dependencias de frontend/papaparse, importavel tanto do client quanto de funcoes serverless): `extractBondMeta` (movida de `src/lib/parsing.js`, que agora importa e re-exporta com o mesmo nome — zero mudanca de contrato) + `buildKnownBondsByDescKey(transactions)` (nova, consolida 2 implementacoes que ja existiam duplicadas: uma privada em `src/lib/bankBonds.js`, outra inline em `src/Transactions.jsx`'s `ImportModal`).
- `lib/simplefin-map.js`: novo helper `bankBondHoldings(account)` (extrai o filtro `symbol === "" && description !== "CASH"` que ja existia inline em `computeBalanceCandidates`, agora reaproveitado tambem pela logica de interest); `mapOneTransaction`/`mapSimplefinPayload` ganham um parametro opcional `knownBondsByDescKey` (default Map vazio — comportamento identico ao anterior se omitido).
- `api/fidelity-pending.js`: reordena a leitura de `live`/`liveTx` para antes da chamada de `mapSimplefinPayload`, construindo `knownBondsByDescKey` a partir das transacoes ja salvas do usuario e passando pro mapper.
- `src/Transactions.jsx`: novo `knownBankBondTickers` (Set de CUSIPs conhecidos) e state `bondTickerEdits`; dropdown na tabela Fidelity Income so para linhas `kind === "interest"` (dividend/tax continuam texto puro, ja resolvem corretamente); `approvePendingFidBond()` aplica o override escolhido antes de dedupe/push, limpa o state apos aprovacao.
- **Confirmado que nenhuma mudanca foi necessaria em `src/Dividends.jsx`/`src/Performance.jsx`** — esses consumidores ja indexam por igualdade exata de string contra o `ticker`; como o ticker chega resolvido (CUSIP real) ou e corrigido manualmente antes da aprovacao, eles ja casam corretamente sem qualquer alteracao.
- 5 novos testes em `test/simplefin-map.test.mjs`: match unico + CUSIP conhecido resolve; match unico sem CUSIP conhecido (descKey vira hint); 0 matches; 2+ matches (ambiguo); normalizacao de espacos/caixa. Suite completa: 83/83 passando.
- **Nota de processo:** a implementacao foi interrompida no meio por um limite de sessao da API (Claude Code), retomada pela sessao principal que corrigiu 1 bug real encontrado num teste (chave `descKey` esperada no teste de normalizacao tinha um trecho " CD" a mais, inconsistente com o que `extractBondMeta` realmente extrai da description do holding usado no mesmo teste) antes de mandar para auditoria.

**Fora de escopo (decisao ja tomada):**

- Correcao retroativa de `bondIncome` ja aprovado no passado com ticker errado (dado ja persistido) — nao foi feita nesta rodada.
- Edicao de ticker para linhas `dividend`/`tax` no card Fidelity Income — ja resolvem corretamente hoje, fora de escopo.

-----

### SimpleFin Feed — Matching de Bank Bonds sem CUSIP/descKey conhecido, Fatia 1 de 3 (jul/2026, sha `27cff99`, merged em main, v1.10.0)

Item 3 ("matching de bonds") de uma sessao de continuacao SimpleFin, fatiado em 3 entregas planejadas. Contexto real levantado com o usuario: ele tem 11 Bank Bonds em carteira, mas so 4 tem cupom%/vencimento salvos nas transacoes. Os 7 mais antigos nao tem essa metadata porque foram cadastrados numa epoca em que a Fidelity ainda incluia CUSIP no CSV Accounts History — o usuario nunca precisou digitar cupom/vencimento a mao pra esses. Dois fatos confirmados pelo usuario (conhecimento de uso real, nao pesquisa de API): **(1)** o SimpleFin nao retorna CUSIP em nenhum campo do payload; **(2)** a Fidelity recentemente parou de incluir CUSIP no CSV. As duas ancoras automaticas de que o mecanismo `descKey` ja existente dependia desapareceram as duas ao mesmo tempo, tornando-o incapaz de resolver 7 dos 11 bonds reais do usuario.

**Solucao (Fatia 1):** a unica coisa que os dois lados (SimpleFin e o usuario) compartilham de forma estavel e o par (cupom%, vencimento) — o SimpleFin traz isso completo na description dos holdings de bond (mesmo formato ja usado pra resolver REDEMPTION em `400568e`/v1.8.0).

- **(1) Persistencia da lista individual de holdings do SimpleFin:** `computeBalanceCandidates` so somava o `market_value` de todos os bonds num agregado, descartando a lista individual. Nova funcao `extractBondHoldingsList(account)` (`lib/simplefin-map.js`) extrai `{ accountId, accountName, description, marketValue, descKey, couponRate, maturityDate, shortName }` de cada holding (via `extractBondMeta`, ja existente); propagado como `bondHoldings` no retorno de `mapSimplefinPayload`.
- **(2) Auto-bind automatico:** em `handleSync` (`api/fidelity-pending.js`), quando o `descKey` de um holding staged ja resolve via `knownBondsByDescKey` (cobre os 4 bonds ja cadastrados com metadata), o par e gravado automaticamente num novo campo `bondBindings` (objeto `descKey -> CUSIP`), sem exigir acao do usuario.
- **(3) Nova secao "Bond Matching"** no card Fidelity Import (`src/Transactions.jsx`, irma de "Fidelity Income"/"Unmapped — needs review"): lista os holdings do SimpleFin ainda sem bind (os 7 sem metadata), mostra a description + cupom/vencimento quando parseavel, e um dropdown com os CUSIPs de Bank Bonds ja conhecidos do usuario pra confirmar manualmente. Botao "Confirm" grava o par em `bondBindings` via PATCH.
- **(4) `bondBindings` tratado como dado confirmado, nao staging descartavel:** sobrevive ao `DELETE /api/fidelity-pending` (que zera o resto do blob normalmente); no `PUT`, e sempre merge raso (nunca replace) — protege contra um PATCH parcial apagar bindings ja confirmados.
- **(5) `src/lib/bankBonds.js`** (`resolvedTickerFor`, `computeBankBondsValueAt`, `listBankBondsTickers`) ganhou parametro opcional `bondBindings = {}` como fonte adicional de resolucao de ticker (fallback quando `knownBondsByDescKey` nao resolve) — default preserva 100% do comportamento anterior; `src/Performance.jsx` nao precisou de nenhuma mudanca.
- **(6) Chave de fallback** quando `descKey` e null (description nao parseavel pelo `extractBondMeta`): `raw:${description normalizada}` — duplicada server + client, seguindo o precedente ja existente de pequenos helpers duplicados na fronteira API/client do projeto.
- **Testes novos:** 7 casos em `test/simplefin-map.test.mjs` (extracao de `bondHoldings`, auto-bind resolve/nao-resolve/skip), 2 casos em `test/bank-bonds.test.mjs` (resolucao via `bondBindings`, compatibilidade retroativa). Suite completa (83+ testes) verde.

**Decisoes confirmadas com o usuario nesta sessao:**

- A secao de reconciliacao fica DENTRO do card Fidelity Import (nao na tab Holdings) — mantem o padrao ja estabelecido de "todo staging fica no Fidelity Import".
- **Fatia 2 (futura, nao codada):** backfill de metadata (preencher cupom/vencimento do bond do usuario a partir de um bind confirmado) — regra ja decidida: "nunca sobrescrever, so preencher quando vazio".
- **Fatia 3 (futura, nao codada):** desambiguacao de INTEREST por valor esperado quando 2+ holdings batem o mesmo emissor — depende de `freqByCusip` (frequencia calibrada), que so existe depois que ja ha historico real; faz mais sentido apos a Fatia 1 ja ter gerado binds suficientes.

**Nota de UX (auditoria, nao bloqueante):** `bondMatchingOpen` (estado de abertura da nova secao) inicia `true` por default, diferente do padrao fechado-por-default das outras secoes do Fidelity Import (Income, Unmapped) — decisao deliberada pra dar visibilidade imediata aos 7 bonds pendentes reais do usuario na primeira visita pos-deploy. Aceito pelo auditor como razoavel, revisavel numa fatia futura se incomodar na pratica.

**Hotfix critico (jul/2026, sha `8255619`, v1.10.1):** o merge da Fatia 1 (v1.10.0) quebrou a tab Transactions inteira — tela preta ao clicar, reportado pelo usuario minutos apos o deploy. Causa: `unboundBondHoldings` (`useMemo`, `src/Transactions.jsx`) referenciava `pendingBondHoldings`/`bondBindings` (ambos `useState`) declarados MAIS ABAIXO no corpo do componente — violacao de temporal dead zone (`const`/`let` no mesmo escopo de funcao nao sao utilizaveis antes da propria linha de declaracao), gerando `ReferenceError` em todo render de `TransactionsView`. Sem error boundary pra conter, o React desmonta a arvore inteira — tela preta. **Passou pela auditoria porque o ambiente de implementacao nao tem browser** (`npm run build`/testes de logica nao pegam erro de ordem de execucao em runtime — TDZ e sintaticamente valido, so quebra quando o codigo roda). Fix: mover as duas declaracoes de `useState` pra antes do `useMemo` que as consome. Corrigido fora do pipeline de 4 agentes (planner/coder/auditor/docs) — dado producao quebrada, a sessao principal diagnosticou e aplicou o fix diretamente, validou build (verde) + suite completa (90/90) antes do push direto pra `main`.

**Hotfix de persistencia (jul/2026, sha `8fc95b5`, v1.10.2):** usuario reportou que binds manuais confirmados na tela "Bond Matching" voltavam a pedir selecao apos um refresh. Diagnostico: `confirmBondMatch` fazia update OTIMISTA do estado local (marcava vinculado na hora) enquanto `patchPendingFidelity` engolia qualquer erro (`catch {}`) e nunca checava `res.ok` — uma gravacao que falhasse no servidor parecia confirmada ate o proximo refresh. Fix: `patchPendingFidelity` passou a retornar `res.ok` (nao-throwing, callers fire-and-forget ignoram o retorno); `confirmBondMatch` RELÊ `bondBindings`/`bondHoldings` do servidor apos o PATCH e so remove a linha da lista pendente quando o bind de fato persistiu, com mensagem de erro visivel se a gravacao falhar ou nao persistir. Licao: **UI otimista que nao verifica a gravacao mente pro usuario** — para acoes que precisam persistir, checar `res.ok` e/ou reler o estado real do servidor, especialmente quando o helper de escrita e fire-and-forget silencioso.

### SimpleFin Feed — Matching de Bank Bonds, Fatia 2 de 3: backfill de metadata (jul/2026, sha `faca800`, merged em main, v1.11.0)

Continuacao direta da Fatia 1. Quando existe um bind confirmado (`descKey -> CUSIP`) na tela "Bond Matching", preenche automaticamente `couponRate`/`maturityDate`/`shortName` E o campo de texto `notes` nas transacoes Bank Bonds do usuario com aquele CUSIP, a partir da description do holding do SimpleFin. Resolve o caso real do usuario: 7 dos seus 11 bonds nao tinham cupom/vencimento salvos, e depois do bind manual ele queria que os notes atualizassem como os outros 4.

- **Regras (confirmadas com o usuario):** nunca sobrescreve, so preenche campo vazio/null; roda **retroativo e automatico** (cobre binds ja confirmados antes desta fatia, sem botao); preenche **`notes` tambem** porque `computeBankBondsValueAt` (`src/lib/bankBonds.js`) le o accrual de juros de `tx.notes` via regex — sem `notes`, os 7 bonds ficariam "achatados" (sem projecao de juros) no grafico Composition Evolution. Formato `"4.20% | 07/08/2030"` (mesmo dos bonds existentes, casa o regex de accrual).
- **`lib/bond-meta.js`:** nova funcao pura `backfillBondMetadata(transactions, cusip, holdingDescription)` — usa `extractBondMeta` pra extrair a metadata; preenche so campos vazios em toda tx Bank Bonds com ticker == cusip (buy e sell); **retorna a mesma referencia de array quando nada muda** (base da deteccao de mudanca e da prevencao de loop de efeito).
- **`src/Transactions.jsx`:** novo `useEffect` de reconciliacao sobre todas as entradas de `bondBindings` (deps incluem `transactions`/`bondBindings`/`pendingBondHoldings`), chama `persist(next)` so se `next !== transactions`. Cobre binds novos e retroativos num unico codigo. Guards anti-loop: deteccao por identidade de referencia + `backfillContentSigRef` (assinatura de conteudo) + `backfillInFlightRef`. Auditor validou manualmente que o ciclo converge em 2 disparos / 1 unico PUT ao servidor — critico porque build+testes nao pegam loop de efeito React sem browser (mesma licao do hotfix de TDZ v1.10.1).
- **Limitacao conhecida:** so funciona pra holdings cuja description do SimpleFin parseia via `extractBondMeta` (formato `EMISSOR CD X.XXXXX% MM/DD/YYYY`); Treasuries/formatos diferentes ficam no-op (comportamento correto, nao bug). Sem mudanca em `handleSync` (mantem a garantia de nunca modificar `:transactions`), sem efeito em `computeBankBondsPrincipal`/calculo de valor. 7 novos testes em `test/bond-meta.test.mjs`; suite completa 97/97.
- **Nota do auditor (nao bloqueante):** o `useEffect` de load de staging Fidelity tambem depende de `transactions`, entao cada persist do backfill dispara 1-2 GETs extras a `/api/fidelity-pending` por convergencia — pre-existente, so amplificado.

**Fatia 3 (desambiguacao de INTEREST por valor esperado) foi avaliada e descartada na forma original nesta mesma sessao** — ver `docs/Features_Roadmap.md` § Pendentes. Achado-chave: o match de INTEREST hoje e por nome do emissor (`shortName`), nao pelo `descKey` completo, entao a ambiguidade ocorre sempre que ha 2+ bonds do mesmo emissor (nao so em casos raros); mas resolver por valor esperado dependeria de uma frequencia de pagamento confiavel que nao existe antes da 1a atribuicao (galinha-e-ovo), e resolver por aproximacao contraria a regra do projeto ("match errado silencioso e pior que nenhum"). O dropdown manual do card Fidelity Income (v1.9.0) ja cobre o caso com fricao baixa.

**Superada em grande parte pelo self-parse da v1.16.2 (ver secao dedicada mais abaixo):** a premissa desta avaliacao — que a `description` de INTEREST so traz o nome do issuer — era falsa (ou o formato mudou). Quando a description carrega cupom%+vencimento (Path 1 da v1.16.2), o `descKey` extraido direto dela ja e a identidade exata do bond, sem cruzar com holdings nem com o `shortName` do emissor — dois bonds do MESMO emissor com cupom/vencimento diferentes resolvem para CUSIPs distintos sem ambiguidade nenhuma. A motivacao original da Fatia 3 (ambiguidade por emissor) deixa de existir para esse formato. Condicao residual em que a Fatia 3 ainda faria sentido: descriptions genuinamente issuer-only (sem cupom/vencimento — Path 2 da v1.16.2) com 2+ bonds do mesmo emissor em aberto — cenario que so se confirma observando dados reais, nao presumindo o formato.

### Bank Bonds — ID sintetico para bonds sem CUSIP (jul/2026, sha `8b05eed`, merged em main, v1.12.0)

Continuacao da linha de trabalho de Bank Bonds SimpleFin (Fatias 1 e 2 + hotfixes acima). Nem o import CSV da Fidelity nem o sync do SimpleFin trazem mais CUSIP (a Fidelity parou de incluir CUSIP no Accounts History recentemente) — em vez de exigir que o usuario digite CUSIP manualmente, o app gera um identificador sintetico determinístico derivado de cupom+vencimento.

**Formato do ID** (decidido com o usuario): `<YYYYMMDD><cupom em pontos-base>`, sem prefixo, sem separador. Ex: cupom 3,95% vencendo 2029-05-08 -> `20290508395`; cupom 3,80% mesmo vencimento -> `20290508380`. O vencimento tem sempre 8 digitos fixos (YYYYMMDD), o que garante que nao ha colisao por concatenacao (os 8 primeiros chars sao sempre o vencimento, o resto e o cupom). O cupom era obrigatorio no ID porque so o vencimento colidiria nos dados reais do usuario (dois bonds vencendo em 05/08/2029). Cupons quebrados (ex: 4,125%) usam `x1000` como fallback determinístico (`202905084125`), sem ponto decimal.

**Por que isso funciona / o que destrava:** a resolucao de INTEREST/REDEMPTION do SimpleFin (mecanismos das v1.9.0/v1.10.0) depende so de `couponRate`/`maturityDate`/`shortName` estarem na transacao, NAO do formato do `ticker` (e ticker-agnostica). Bonds cadastrados com ID sintetico **auto-resolvem** contra eventos futuros do SimpleFin sem precisar da tela "Bond Matching". O CUSIP real deixa de ser necessario como identidade.

**Mudanca tecnica:**

- **`lib/bond-meta.js`** — novo helper puro `generateSyntheticBondTicker(couponRate, maturityDate)`: encoding `Math.round(couponRate*100)` (basis points) quando inteiro, fallback `x1000` pra cupom quebrado; valida `maturityDate` (`YYYY-MM-DD` + data real); retorna falsy se inputs invalidos.
- **`src/lib/parsing.js` (`parseFidelityCSV`)** — linha de compra Bank Bond sem CUSIP com description parseavel (cupom+vencimento) e sem match em `knownBondsByDescKey` -> gera o ticker sintetico automaticamente (zero digitacao — a metadata ja vem do CSV), em vez de marcar `needsTicker`. Como o ticker sintetico e so-digitos e NAO casa `CUSIP_RX` (9 chars) nem `inferAssetClass`, forca `assetClass="Bank Bonds"` explicitamente (senao cairia em "Stocks").
- **`src/Transactions.jsx` (`TransactionForm`)** — link opt-in "Don't have a CUSIP? Generate ID from coupon + maturity" (so quando `assetClass==="Bank Bonds"` e ticker vazio) que expande mini-form (Coupon %, Maturity, Issuer/Short Name opcional) + botao Generate (funcao pura por clique, sem `useEffect`). `handleSubmit` passou a incluir `couponRate`/`maturityDate`/`shortName`/`notes` no tx (antes o form de criacao nunca incluia esses campos — so o parser CSV e a edicao inline). O ticker gerado fica editavel.

**Correcao de 2 bugs bloqueantes na auditoria (rodada 1 reprovou, rodada 2 aprovou):** os guards de REDEMPTION (`src/lib/parsing.js`) e de INTEREST exigiam que o ticker recuperado casasse `CUSIP_RX` (9 chars). Quando um bond com ticker sintetico (11 chars) recebe, num reimport de CSV, uma linha REDEMPTION/INTEREST com Symbol em branco (comportamento padrao da Fidelity), o symbol e recuperado via `knownBondsByDescKey` como o ticker sintetico — e era descartado silenciosamente pelo `CUSIP_RX`. Resultado seria: juros nunca contabilizados, posicao nunca zerada no vencimento — quebrando exatamente o caso de uso da feature. **Fix:** flag `symbolFromHistory`/`symbolIFromHistory` setada so quando o symbol vem do lookup por descKey; os guards passam a aceitar ticker recuperado do historico (CUSIP real OU sintetico) mas ainda rejeitam Symbol cru invalido. Tambem removido um filtro redundante de `CUSIP_RX` no alerta de vencimento de bond (`src/App.jsx` `refreshAlerts`) que silenciaria o alerta "vence em N dias" pra bonds com ID sintetico (`assetClass="Bank Bonds"` + `maturityDate` ja basta). 4 testes novos em `test/fidelity-parser.test.mjs` cobrindo os 2 repros + 2 de nao-regressao.

**Limitacoes conhecidas:**

- Nao migra os 11 bonds legados (decisao do usuario: continuam com CUSIP real + tela Bond Matching).
- Colisao de ticker aceita como limitacao: dois bonds com mesmo cupom+vencimento e emissores diferentes gerariam o mesmo ticker sintetico (o emissor e capturado em `shortName` pra o match com SimpleFin, mas nao entra no ticker). Nao existe nos dados atuais do usuario; ticker e editavel como escape manual.
- So funciona pra bonds cuja description parseia via `extractBondMeta`; caso residual (Treasury em formato diferente) continua caindo no comportamento pre-existente (drop/entrada manual).
- Gerador nao existe na edicao inline da tabela (so no form de criacao e no CSV).

-----

### Bank Bonds — sync cria compras + current value por bond do SimpleFin (jul/2026, v1.13.0)

Quatro mudancas pedidas pelo usuario, fechando o ciclo de Bank Bonds/SimpleFin. A "tela Bond Matching" foi **removida** — nao e mais necessaria porque o sync agora cria as transacoes de compra direto e a resolucao e automatica por `descKey`.

**(1) Sync do SimpleFin cria compras de bonds novos** — terceira forma de entrada, junto de manual + CSV import. `lib/simplefin-map.js` ganhou `bondBuyTransactions(account, knownBondsByDescKey)`: pra cada holding de bond do snapshot cujo `descKey` (cupom+vencimento+emissor) **nao** esta em `knownBondsByDescKey` (bond que o usuario ainda nao tem), gera uma transacao `buy` Bank Bonds. Ticker = ID sintetico (`generateSyntheticBondTicker`). **Custo = `purchase_price x shares`** (o feed do SimpleFin traz esses campos — correcao do usuario sobre a suposicao inicial de que o feed nao tinha custo), com `cost_basis` como alternativa ja multiplicada e o `market_value` como ultimo fallback (`bondCostBasis(h)`). Representado a par: `price=1000`, `qty = cost/1000`, entao `qty*price === cost` (consistente com a representacao de Bank Bonds do import CSV). O gain/loss real cai naturalmente de (market value por bond − esse custo); so o fallback pra market value comeca o gain/loss em ~0. `simplefinId` estavel (`sfbond-buy:<descKey>`) pro dedup server-side. As compras vao pra `pendingFid` (staging normal) — o usuario aprova como qualquer trade sincronizado; nada e escrito silenciosamente. Bonds ja possuidos (descKey conhecido) nunca sao recriados; bonds cuja description nao parseia sao pulados (nao chuta).

**(2) Card "Bond Matching" removido** (`src/Transactions.jsx`) — junto de `confirmBondMatch`, `unboundBondHoldings`/`boundBondHoldingsCount`, e o estado de UI (`bondMatchingOpen`/`bondMatchPicks`/`bondMatchConfirmingKey`). Mantidos: `pendingBondHoldings` (carrega os market values por bond, threaded pro approve) e `bondBindings` (ainda alimenta o backfill de metadata; agora populado so pelo auto-bind server-side).

**(3) Position Performance casa o current value individualmente por bond** — novo helper puro `computeBankBondsMarketValue(transactions, bondMarketValuesByDescKey)` em `src/lib/bankBonds.js`: agrupa por ticker resolvido, deriva o `descKey` de cada posicao a partir do `couponRate`/`maturityDate`/`shortName` da compra, e usa o market value que o SimpleFin reportou pra aquele bond (`bondMarketValues[descKey]`). Bond que o SimpleFin **nao** retornou cai pro proprio custo (gain/loss 0, `marketValueSource: "cost"`) — nunca some do total, so nao mostra ganho. Substitui a distribuicao proporcional-por-custo do `marketValueOverride` agregado (v1.8.0). `positionRows` (`src/Performance.jsx`) passou a ler desse helper.

**(4) Holdings mostra current value, nao cost** — o holding agregado `bank-bonds-aggregate` agora exibe o current value do SimpleFin como valor principal (`manualValue`), com o **cost** (`costBasis`) no bloco de referencia expandido e o **gain/loss (market value − cost)** ao lado do valor principal (na linha 1, estilo day-change dos tickers auto — v1.13.1). `applyFidelityBalanceUpdate(candidate, bondHoldings)` grava `bondMarketValues` (descKey->mv), `marketValueOverride` (soma) e `manualValue` (= soma). `applyBankBondsHolding` mantem `manualValue = marketValueOverride ?? cost` e `costBasis = cost`. `pruneUnchangedBalanceCandidates` reaplica o candidate de Bank Bonds enquanto `bondMarketValues` estiver vazio no holding (garante que o mapa por-bond popule no primeiro sync pos-deploy mesmo se a soma nao mudou).

**Custo do agregado alinhado ao Position Performance (v1.13.1):** o `costBasis` do holding usava `computeBankBondsPrincipal` (ticker-agnostico, subtrai cada resgate ao preco de venda) — divergia do Total Cost da tab Position Performance ($10.453 vs $10.504 no caso do usuario) porque a Position Performance soma o `totalCost` por-ticker (subtrai resgate ao custo MEDIO). Novo helper `computeBankBondsCost` (`src/lib/bankBonds.js`) = soma de `computeBankBondsMarketValue(...).byTicker[*].totalCost` (mesma fonte que a Position Performance usa), agora passado como `principal` nos 3 call sites de `applyBankBondsHolding` — os dois numeros batem. As duas funcoes divergem so quando um bond comprado fora do par e parcialmente resgatado.

**Delta padronizado como os tickers auto (v1.13.2):** o delta ao lado do valor no card "US Bank Bonds" mostrava `+$XXX (+X.XX%)`; padronizado pro mesmo tratamento que o day-change dos tickers `auto` (linha ~5286 de `ManualHoldingRow`'s irmao no mesmo arquivo) — so `+X.XX%`, sem valor em `$`, sem parenteses, sempre visivel (nao respeita `valuesHidden`, igual ao day-change). O `$` bruto (`bondGainLoss`) continua calculado internamente so pra decidir a cor (verde/vermelho/neutro).

**Card "US Bank Bonds" padronizado como um ticker auto (ex: IVV) + Refresh price/Refresh all puxam do SimpleFin + Cash tambem atualiza via Refresh all (v1.13.3):** removida a linha "Cost" e "As of (SimpleFin)" do card expandido (o `costBasis` continua calculado internamente so pra derivar o delta % da linha 1, ja existente desde v1.13.1/v1.13.2 — nao aparece mais como linha propria). Adicionado o botao "Refresh price" no accordion, **reusando o mesmo bloco/estilo** do botao de `HoldingRow` (tickers auto) — `RefreshCw` + label, full-width, borda, spinner via `busy` — so que agora renderizado condicionalmente em `ManualHoldingRow` quando o pai passa a prop `onRefresh` (so a holding `bank-bonds-aggregate` recebe; Cash e outras holdings manuais nao).

- **Novo helper de modulo `syncFidelityAndFetchCandidates(auth)`** (`src/App.jsx`, perto de `fetchPrice`): dispara `POST /api/fidelity-pending?resource=sync` (admin-only no servidor — `fetch()` nao lanca em 403, entao uma chamada nao-admin so resolve com o que ja estiver staged, sem erro) e le de volta `GET /api/fidelity-pending` pra pegar `balanceCandidates`/`bondHoldings` mais recentes. Sujeito ao throttle server-side de 6h (`SYNC_THROTTLE_MS`) — chamadas dentro da janela so retornam o staging atual, sem novo fetch real no SimpleFin.
- **Nova funcao `refreshFromSimplefin()`** (`src/App.jsx`, componente `PortfolioTracker`): chama o helper acima e aplica cada `balanceCandidate` de kind `cash`/`bank-bonds` via `applyFidelityBalanceUpdate` (a mesma funcao que ja existia, antes so chamada pelo fluxo de staging do Transactions.jsx). Silenciosa em qualquer falha (nao-admin, sync nao configurado, erro de rede) — e um enhancement de fundo, nunca deve virar erro visivel na tab Holdings.
- **`refreshAll()`** agora chama `refreshFromSimplefin()` logo apos `refreshUsdBrlRate()`, ANTES do early-return por zero holdings auto — Cash/Bank Bonds sao holdings manuais e nao seriam tocadas por essa funcao senao. Chamada nao-blocking (aplica seu proprio `setHoldings` de forma independente); os dois fluxos (preco de tickers auto + SimpleFin) compoem sem conflito porque cada um so escreve campos proprios (`applyFidelityBalanceUpdate` nunca toca `costBasis`; `applyBankBondsHolding` le `existing.marketValueOverride` pra decidir `manualValue`, entao a ordem de resolucao das duas promises nao importa).
- **`refreshBankBondsFromSimplefin()`**: wrapper dedicado que liga/desliga `busyIds[BANK_BONDS_ID]` (o MESMO mapa que `HoldingRow` ja usa pra tickers auto) ao redor de `refreshFromSimplefin()`, pra alimentar o spinner do botao "Refresh price" do card Bank Bonds.
- **Cash agora atualiza via Refresh all** (nao tinha botao dedicado antes nem depois — so pelo Refresh all, como pedido) — `applyFidelityBalanceUpdate`'s branch `kind === "cash"` ja existia e ja gravava `simplefinSyncedAt`; so faltava ser chamada fora do fluxo de staging do Transactions.jsx.

**Limitacao:** como o sync real e throttled a 1x/6h no servidor, tanto "Refresh price" quanto "Refresh all" dentro da janela de 6h so re-leem o staging existente (nao buscam dado novo do SimpleFin) — mesmo comportamento de throttle que ja existia pro "Sync Fidelity" da tab Transactions, agora so exposto tambem pela tab Holdings.

Testes novos: 4 em `test/simplefin-map.test.mjs` (criacao/skip de bond buys) + 3 em `test/bank-bonds.test.mjs` (`computeBankBondsMarketValue`: match por descKey, fallback pra custo, sem metadata).

**Limitacoes:** um bond manual sem metadata cujo holding do SimpleFin parseia pra descKey geraria uma compra sintetica duplicada — mas fica em staging (visivel/descartavel), nao e escrito silenciosamente. Se a soma total do SimpleFin nao mudar entre dois syncs, o mapa por-bond nao reaplica (aceitavel — proximo sync com soma diferente reaplica).

-----

### SimpleFin Feed — Sync Fidelity movido pro Bulk Import + deteccao de delta de posicao para acoes/ETFs (jul/2026, PR #138, sha `803c694`, merged em main, v1.14.0)

**Atualizacao (jul/2026):** esta feature foi mergeada em `main` como v1.14.0 (sha `803c694`) — o texto abaixo, escrito quando ainda era um PR draft, ficou desatualizado nessa parte; o resto do conteudo tecnico permanece valido. **Superseded parcialmente na v1.16.0** (merge `be462ee`): a tab "Sync" descrita no item (1) abaixo deixou de ser admin-only e o card standalone "Fidelity Import" foi removido — ver "SimpleFin Feed — Consolidacao do fluxo de Sync dentro do ImportModal" mais abaixo para o estado atual.

**REMOVIDO na v1.20.0 (set/2026, main `0b11ab1`):** todo o item (2) abaixo (`stockPositionDeltas`, `avgCostPerShare`, `simplefinId: sfstock-delta:...`, `consumedTickers`) foi deletado por decisao do usuario — nada de estimativa por diferenca de cotas, so dado factual do SimpleFin/CSV. O texto abaixo permanece so como historico do que existiu entre jul/2026 e set/2026; ver "Fidelity Sync — remocao de `stockPositionDeltas`..." no fim deste documento para o estado atual.

**(1) UI — botao "Sync Fidelity" movido para dentro do Bulk Import:** saiu do card "Sync & Automation" (tab Transactions) e passou a viver numa nova aba "Sync" (admin-only) dentro do modal de Bulk Import (`src/Transactions.jsx`, `ImportModal`). As filas de aprovacao ja existentes (Trades/Income/Unmapped) permaneceram no mesmo lugar de sempre — so o gatilho do sync mudou de posicao.

**(2) Deteccao de delta de posicao para acoes/ETFs (feature nova):** nova funcao `stockPositionDeltas(account, netQtyByTicker)` em `lib/simplefin-map.js` — irma de `bondBuyTransactions` (v1.13.0), mas para holdings com `symbol !== ""` (acoes/ETFs, nao bonds). A cada sync, faz diff das `shares` reportadas pelo SimpleFin contra o net qty conhecido (`computeNetQty`, agora **exportada** de `lib/simplefin-map.js` — antes existia so como helper module-level em `src/App.jsx`, duplicada linha 395-405) e sintetiza candidatos `buy`/`sell` na MESMA fila "Trades" ja existente (reaproveita `approvePendingFid`/`discardPendingFid` — sem UI de aprovacao nova). `api/fidelity-pending.js` `handleSync` calcula `netQtyByTicker = computeNetQty(liveTx)` e passa pra `mapSimplefinPayload`.

**Regras de delta (decisoes de produto do usuario):**
- Ticker novo ou shares aumentaram -> `buy`, preco = custo medio do snapshot (`purchase_price`, fallback `cost_basis/shares`), com nota explicita de que e custo medio aproximado, **nao** o preco real da compra incremental.
- Shares diminuiram -> `sell`, preco = `market_value` como proxy, com nota de que e estimativa (o feed nao traz preco de venda real).
- Falta de preco/`market_value`, ou liquidacao total sem valor -> vao pra `unmapped` (needs review) — nunca chuta um numero.

**Idempotencia (licao tecnica importante — foi o motivo da reprovacao na rodada 1 da auditoria):** `simplefinId` durável = `sfstock-delta:<accountId>:<ticker>:<sharesNew>` — ancorado na posicao-ALVO do snapshot, **NAO** no `asOf`/balance-date. A primeira tentativa amarrava o id ao `asOf`, o que quebrava a idempotencia: o balance-date avanca a cada dia de sync mesmo sem o usuario agir, entao o mesmo delta nao resolvido ganhava id novo a cada ~6h e duplicava na fila — risco de contar posicao em dobro. Segue o mesmo padrao ja usado por `bondBuyTransactions` (`sfbond-buy:<descKey>`, tambem sem data na identidade). Usa `sharesNew` (nao `qtyDelta`) pra evitar colisao entre deltas de mesmo tamanho. Os `unmapped` derivados do delta tambem recebem esse `simplefinId` (antes ficavam `undefined` e furavam o dedupe).

**Fase 2 (objetivo final do usuario — automacao 100% sem aprovacao humana):** NAO implementada nesta feature, deliberadamente. A deteccao e pura (sem side-effect no ato de detectar; aplicacao so via aprovacao manual ja existente), deixando o caminho preparado. Orientacao do usuario: criar confianca no processo manual primeiro, so depois automatizar (mesmo padrao ja seguido por Cash/Bank Bonds no v1.7.0/commit `62161f1`).

**Limitacao conhecida documentada:** liquidacao total onde o ticker desaparece INTEIRAMENTE dos holdings de UMA conta nao e detectada como venda, porque `netQtyByTicker` e agregado entre contas e a funcao nao trackeia posicao por conta — status quo, sem regressao, documentado em comentario no codigo.

**Badges na UI:** tabela de staged Trades ganhou coluna "Notes" com badges `DELTA` (delta derivado) e `BOND BUY` (bond sintetizado, v1.13.0) pra diferenciar de trades reais do feed (que continuam sem badge).

**Testes:** `test/simplefin-map.test.mjs` ganhou 12 testes novos (total 51 passando), incluindo idempotencia cross-day. `test/perf-history.test.mjs` 11/11 sem regressao.

-----

### SimpleFin Feed — A escolha de CUSIP no dropdown de INTEREST vira bind persistente (jul/2026, v1.15.0)

**Sintoma reportado pelo usuario:** "estao aparecendo uns interests pra eu aprovar; ja selecionei os bonds equivalentes no dropdown e aprovei 2x, mas quando roda o sync ele pede novamente".

**Causa raiz (diagnostico completo antes de qualquer codigo):** a escolha do dropdown vivia so em `bondTickerEdits` (state local de `src/Transactions.jsx`), era aplicada ao `ticker` de UM evento no `approvePendingFidBond()` e em seguida **apagada**. Nao existia nenhum store "issuer -> CUSIP" — entao o proximo cupom do MESMO bond (transacao SimpleFin nova, `simplefinId` novo, data nova) chegava tao nao-resolvido quanto o anterior. Aprovar 2x nao podia ensinar nada ao app.

E o motivo de eles nunca resolverem sozinhos: a auto-resolucao do branch INTEREST (v1.9.0) exige `knownBondsByDescKey.get(descKey)`, que por sua vez exige `couponRate` + `maturityDate` + `shortName` na transacao de **compra** (`buildKnownBondsByDescKey`, `lib/bond-meta.js`). Os 7 bonds antigos do usuario (cadastrados quando a Fidelity ainda mandava CUSIP no CSV) nao tem essa metadata e **nunca** podem entrar nesse Map. O unico mecanismo que quebrava o circulo era o bind manual da UI "Bond Matching" — **removida na v1.13.0** (`0e3da48`). Desde entao `bondBindings` so era populado pelo auto-bind do servidor, que deriva de `knownBondsByDescKey` — subconjunto estrito, informacao nova zero. Circulo fechado: nada no app conseguia aprender esses 7 bonds.

**Fix (fecha o circulo reusando o que ja existia, sem UI nova):**

- **`lib/simplefin-map.js`:** `mapOneTransaction` ganhou 4o parametro `bondBindings = {}` e `mapSimplefinPayload` a opcao `bondBindings` — **segunda fonte** de resolucao do branch INTEREST, consultada depois de `knownBondsByDescKey` (que continua tendo precedencia; valor normalizado com trim+uppercase). Ambiguidade continua intocada: 0 ou 2+ holdings casando com o issuer nao resolve nem com bind (o bind e por `descKey`, que so existe quando o match e unico).
- **`api/fidelity-pending.js`:** `handleSync` passa `bondBindings: pending.bondBindings` pro mapper — e o que faz a decisao do usuario valer nos syncs seguintes. `pending` ja era lido antes do map, sem reordenacao necessaria.
- **`src/Transactions.jsx` (`approvePendingFidBond`):** quando a linha aprovada e `kind === "interest"`, tem `descKey` e o usuario escolheu explicitamente um CUSIP que esta em `knownBankBondTickers`, o par `descKey -> CUSIP` vai junto no PATCH (`bondBindings`, merge raso server-side) e no state local. Pick sem `descKey` continua one-off **de proposito** — bindar por nome de emissor sozinho colaria o bond errado quando o mesmo emissor tem varios CDs.
- **Aplicacao imediata no resto do lote:** as linhas que sobram em staging para o MESMO `descKey` (nao marcadas, ou cupons posteriores do mesmo CD) recebem o CUSIP na hora, sem exigir que o usuario repita o pick linha a linha. Um pick explicito na linha sempre vence o bind.
- **Feedback visual (constraint iPhone — `title` de hover nao serve):** legenda de 9px abaixo do dropdown, "your pick is saved for this bond" quando ha `descKey`, "one-off — this pick can't be saved" quando nao ha, nada quando o ticker ja esta resolvido.

**Efeito cascata (a parte que realmente encerra o problema):** o bind gravado reativa o `backfillBondMetadata` (v1.11.0, ja existente e ate agora ocioso justamente para esses bonds) — ele copia cupom/vencimento/shortName/notes da description do holding do SimpleFin para as transacoes de compra daquele CUSIP. A partir dai o bond entra em `knownBondsByDescKey` sozinho e passa a resolver pelo caminho automatico: INTEREST, REDEMPTION e o accrual do Composition Evolution, todos de uma vez. O bind vira uma rede de seguranca, nao a dependencia permanente.

**Testes:** 6 casos novos em `test/simplefin-map.test.mjs` (bind resolve o que `knownBondsByDescKey` nao resolve; normalizacao trim/uppercase; precedencia de `knownBondsByDescKey` sobre bind conflitante; bind de outro bond nao vaza; ambiguidade 2+ holdings continua nao resolvendo; omitir `bondBindings` preserva comportamento anterior). Suite completa verde: 57 + 34 + 14 + 12 + 11 = 128 testes. Build verde.

**Diagnosticado e NAO corrigido nesta rodada (fora do escopo pedido, vale como divida tecnica conhecida):**

- `persist()` engole erro (nao re-lanca) e `approvePendingFidBond` segue em frente removendo as linhas do staging mesmo quando o `PUT /api/transactions` falhou (409 de concorrencia ou rede) — o evento fica nem no live nem no staging, e volta no proximo sync. Vale fazer o approve abortar quando o save falha.
- O filtro cliente de "ja esta no live" usa `${date}|${ticker}|${amount}`; como o approve TROCA o ticker pelo CUSIP, o staged (nome do issuer) nunca casa com o live. O dedupe do servidor cobre isso via `simplefinId`, o do cliente nao — deveria casar tambem por `simplefinId`.

-----

### SimpleFin Feed — Consolidacao do fluxo de Sync dentro do ImportModal (jul/2026, v1.16.0, merge `be462ee`)

A pedido do usuario, **reverte** a decisao registrada em `docs/plans/simplefin-fidelity-feed.md` §4.1 ("Nao usar o ImportModal... plano: estender esse card") e ajusta o resultado da v1.14.0 (PR #138): o card standalone "Fidelity Import" (Trades/Income/Unmapped) foi **removido** de `src/Transactions.jsx`; seu conteudo passou a viver dentro do `ImportModal`, tab "Sync".

- **Tab Sync vira primeira e default:** ordem final `sync | upload | fidelity` (era `upload | fidelity` na v1.14.0, com Sync como 3a aba); o reset do modal ao fechar tambem volta pra "sync". Nomenclatura pra nao confundir em sessoes futuras: "Fidelity" = upload do CSV exportado da Fidelity; "Sync" = staging do feed SimpleFin.
- **Tab Sync deixa de ser admin-gated:** as filas de aprovacao (Trades/Income/Unmapped) ficam visiveis a qualquer usuario com itens staged — preserva o comportamento do card antigo, que nunca checava `isAdmin`. So o botao "Sync Fidelity" (dispara o pull do SimpleFin) continua atras de `isAdmin`.
- Texto explicativo da tab Sync removido ("Pulls trades, bond interest/dividends, and position changes…").
- Botao de bulk import renomeado "Bulk Import" -> **"Sync & Import"** (`textTransform: uppercase`).
- Accordions individuais de Trades/Income/Unmapped (`pendingFidOpen`, `pendingFidBondOpen`, `pendingUnmappedOpen`) removidos — dentro do modal as secoes ficam sempre expandidas quando ha itens, com fallback "Nothing staged for review." quando vazias.
- **Migracao so de JSX, sem lift-up de estado:** toda a logica de handlers permanece em `TransactionsView` (approve/discard/toggle/dismiss, auto-apply de Balance Updates via `appliedBalanceIdsRef`/`pruneUnchangedBalanceCandidates`/`runFidelitySync`) — o `ImportModal` recebe tudo via props (`pendingFid*`, `pendingFidBond*`, `pendingUnmapped*`, `valuesHidden`, handlers). Os handlers dependem de closures com `persist()`, entao mover o estado pra cima do componente exigiria refatorar esse acoplamento — a rota escolhida evita esse risco.
- `const EMPTY_SET = new Set()` module-level, default estavel de leitura pros props de `Set` (evita recriar um Set novo a cada render quando o pai nao passa nenhum).
- Wrapper "Sync & Automation" simplificado pra so envolver Splits/Groupings: condicao `(isAdmin || pendingSplits.length > 0 || splitEvents.length > 0)`, badge contando so `pendingSplits.length`. **Heading mantido "Sync & Automation"** mesmo so contendo Splits/Groupings — decisao consciente de nao extrapolar o escopo pedido; candidato a rename numa proxima sessao.
- **Splits/Groupings intocado** (guard rail explicito do usuario, verificado byte-a-byte na auditoria).
- Auto-apply de Balance Updates (Cash/Bank Bonds) inalterado.
- `package.json` `1.15.0 -> 1.16.0`. Build verde; suite `test/*.test.mjs` (6 arquivos, 146 asserts) 0 falhas. Merge direto no `main`, sem PR (padrao do projeto).

-----

### SimpleFin Feed — INTEREST reaparecendo indefinidamente: self-parse da description resolve bonds do mesmo emissor (jul/2026, merge `39f1c65`, v1.16.2)

**Sintoma:** os mesmos 3 pagamentos de interest de bonds reapareciam no card Fidelity Income pedindo escolha manual de ticker, sync apos sync (4 syncs consecutivos, inclusive de outro dispositivo) — mesmo apos o usuario escolher e aprovar o CUSIP repetidas vezes.

**Causa raiz:** a premissa documentada desde a v1.9.0 (`docs/CONTEXT.md` § v1.9.0), de que a `description` de uma transacao INTEREST do SimpleFin so carrega o nome do issuer (sem coupon%/maturity), **era falsa** (ou o formato mudou desde jul/2026). Evidencia real: print do app do usuario mostrando a opcao do dropdown como `WELLS FARGO BANK NATL ASSN CD 3.95000% 05/08/2029 (unresolved)` — como `src/Transactions.jsx` renderiza `{e.ticker} (unresolved)`, isso prova que a description completa (issuer+cupom%+vencimento) ja chegava ate o ticker extraido.

Cadeia do bug: `extractTicker` (via `INTEREST_PREFIX_RX`) capturava a string inteira → era comparada contra `meta.shortName` dos holdings (so o texto antes do `%`, `lib/bond-meta.js`) → nunca eram iguais → `matches.length === 0` → `ev.descKey` nunca era setado → `approvePendingFidBond` (que exige `descKey` pra gravar bind) nunca conseguia persistir a escolha → UI mostrava "one-off — this pick can't be saved" → a mesma pergunta repetia pra sempre. O mecanismo de bind persistente da v1.15.0 estava correto, mas era **inalcancavel** pra essas linhas.

**Diagnostico inicial desta sessao errou:** atribuiu o sintoma a ambiguidade "2+ bonds do mesmo emissor" (a "Fatia 3" reavaliada, ver secao acima). Era o ramo oposto — **0 matches**, nao 2+. Os dois cenarios (0 matches por description issuer-only real vs. 0 matches porque a description completa nunca bate contra `shortName`) caem no mesmo ramo morto do codigo e produzem sintoma identico na UI, o que fez o primeiro diagnostico passar batido. Foi o proprio usuario questionando a premissa ("a descricao do simplefin possui tudo") que destravou a causa real.

**Fix (`lib/simplefin-map.js`):** o branch INTEREST de `mapOneTransaction` ganhou dois caminhos:
- **Path 1 (novo):** `extractBondMeta` roda sobre o proprio texto extraido da description. Se parseia (tem `%` + data `MM/DD/YYYY` no fim), o `descKey` resultante e a identidade exata do bond — resolvido contra `knownBondsByDescKey` → `bondBindings` (mesma precedencia de sempre). Sem cross-reference contra holdings, sem ambiguidade possivel entre bonds do mesmo emissor. Se nao resolve, seta `ev.descKey` mesmo assim pra que o pick do usuario vire bind persistente.
- **Path 2 (fallback, comportamento anterior intacto):** o cross-reference original por `shortName` contra `bankBondHoldings(account)`, pra descriptions genuinamente issuer-only. Regra conservadora de 0/2+ matches mantida.
- Helper `resolveDescKey` extraido, compartilhado pelos dois paths (preserva precedencia + normalizacao trim+uppercase).
- `api/fidelity-pending.js`: sem mudancas.
- 5 testes novos em `test/simplefin-map.test.mjs` (62/62 verde), incluindo o caso real de dois bonds do mesmo emissor com cupons/vencimentos diferentes resolvendo pra CUSIPs distintos. Fixtures antigas issuer-only preservadas como cobertura do Path 2.

**Limitacao conhecida, nao corrigida nesta rodada:** os 3 pagamentos ja travados em `pending.bondIncome` no Redis nao sao migrados retroativamente — o dedupe por `simplefinId` (`api/fidelity-pending.js`) impede que o proximo sync os substitua por versoes corrigidas automaticamente. O fix vale para todo pagamento futuro; essas 3 linhas especificas exigem que o usuario as descarte (`discardPendingFidBond`, que limpa `bondIncome` inteiro — sem ledger de descartados) e rode o sync de novo, desde que ainda dentro da janela de `SIMPLEFIN_WINDOW_DAYS` (44 dias).

Ver Licoes Aprendidas abaixo — fixtures de teste escritas a partir de uma premissa sobre formato de dado externo nao sao evidencia independente.

-----

### Bank Bonds — bugfix Holdings vs Position Performance divergindo $999,82 (ago/2026, merge `916084c`, v1.16.4)

**Sintoma:** tab Holdings mostrava "US Bank Bonds" = $10.320,18 enquanto o card Position Performance mostrava $11.320,00 para o mesmo agregado. Position Performance estava correto.

**Causa raiz:** desde a v1.13.0, Position Performance usa `computeBankBondsMarketValue(transactions, bondMarketValues)` (`src/lib/bankBonds.js`) — replay por bond que cai no custo daquele bond quando o SimpleFin nao retorna market value pra ele, sem descartar nenhuma posicao aberta. A tab Holdings, porem, continuava usando `marketValueOverride`, o flat sum do ultimo snapshot do SimpleFin (`computeBalanceCandidates`, `lib/simplefin-map.js`) — bonds ausentes do snapshot (ou com `market_value` nao-numerico) eram omitidos silenciosamente da soma, sem fallback pelo custo. A diferenca de ~$1.000 era um CD que nao veio no feed daquele sync. Sinal revelador: `computeBankBondsMarketValue` estava **importado em `src/App.jsx` mas nunca chamado** — o refactor da v1.8.0 ("Bank Bonds — Consolidacao Holdings vs Position Performance", que criou `src/lib/bankBonds.js` "para os dois consumidores compartilharem uma fonte de verdade") tinha migrado so o Performance; o Holdings ficou preso na logica antiga (refactor pela metade).

**Fix:**
- `applyBankBondsHolding` e `BANK_BONDS_ID` **extraidos de `src/App.jsx` para `src/lib/bankBonds.js`** como exports puros e testaveis — fecha a duplicacao de `BANK_BONDS_ID` deixada como decisao consciente na v1.8.0 (ver Decisoes Tecnicas). `applyBankBondsHolding` passou a receber `transactions` (nao mais um `principal` pre-calculado) e usa `computeBankBondsMarketValue(transactions, existing?.bondMarketValues || {})` para o valor exibido e `computeBankBondsCost(transactions)` para o cost basis — a MESMA resolucao por bond que o Performance ja usava. Os 3 call sites em `App.jsx` (load inicial, Refresh All, `handleTransactionsChange`) passam agora o array de transacoes.
- `applyFidelityBalanceUpdate` (branch "holding existente") deixou de escrever o flat sum `candidate.proposed` direto em `manualValue`; passa a usar `computeBankBondsMarketValue(...).total` quando ha transacoes de Bank Bonds. Isso tambem corrigiu uma corrida real: `refreshFromSimplefin()` roda nao-bloqueante em paralelo com o resto de `refreshAll()` (que tambem chama `applyBankBondsHolding` via `setHoldings` funcional, v1.13.0) — sem ordem garantida entre as duas, o flat sum podia sobrescrever o valor correto e reintroduzir o bug.
- `marketValueOverride`/`marketValueOverrideAsOf` continuam sendo gravados, mas sao agora explicitamente so referencia/back-compat — `bondMarketValues` (por bond) e a fonte real de current value, tanto para Holdings quanto para Position Performance.
- `test/bank-bonds.test.mjs` ganhou 6 testes novos de `applyBankBondsHolding`, incluindo regressao explicita deste bug (bond nas transacoes mas ausente de `bondMarketValues` entra pelo custo; total do Holdings bate exatamente com `computeBankBondsMarketValue`). Suite: 18 passed / 0 failed (bank-bonds), 11 passed / 0 failed (perf-history). `npm run build` verde.

**Nao tocado:** `lib/simplefin-map.js` (o flat sum segue existindo, so nao e mais o driver do valor exibido); `src/Performance.jsx` (ja correto — mantem sua propria copia local de `BANK_BONDS_ID`, import circular, decisao da v1.8.0, ainda intacta); o branch "holding nao existe ainda" de `applyFidelityBalanceUpdate` (so alcancavel sem nenhuma transacao Bank Bonds, corrigido pela proxima reconciliacao).

-----

### UI cleanup — remocao de textos instrucionais de 5 cards (ago/2026, merge `2c5d719`, feature commit `c564cdc`, v1.16.5)

Mudanca cosmetica pura a pedido do usuario, sem alteracao de logica/dados. Cinco blocos de texto descritivo/instrucional removidos:
- `src/AporteQuinzenal.jsx` — card "Contribution History": `sub` reduzido de "All buy transactions · DELL excluded · converted to USD" para so "DELL excluded".
- `src/AporteQuinzenal.jsx` — card "Contribution Capacity History": prop `sub` ("Planned capacity vs invested · per month · stored in Redis") removida inteiramente.
- `src/Performance.jsx` — card "Portfolio Performance & Net Worth": removida a frase "Excludes Cash and Unallocated BRL assets. Updated daily after US market close." do disclaimer (mantida a frase sobre Total Return — ver secao "UI (`Performance.jsx`)" acima, ja atualizada).
- `src/TreemapCard.jsx` — card "Portfolio Map": removida a legenda "Tile size = current value · color = today's change (gray = no live price: manual assets, cash, bonds)."
- `src/App.jsx` — removido o footer global "Prices via web search · Not investment advice".

Sem mudanca de backend, sem bump de cache, sem novo teste (nao ha logica coberta).

-----

### SimpleFin Feed — Bug fix: delta de posicao mostrava compra ja lançada como venda fantasma (ago/2026, merge `de5338f`, v1.16.7)

**Sintoma reportado pelo usuario:** "O import do SimpleFin esta pegando as compras e vendas ao contrario. Essas 'vendas' que ele identificou na verdade sao compras e ja estao nas transactions." Concretamente: 12 linhas staged no Fidelity Import, todas side `S` (sell), data `2026-08-21` — mesmos 12 tickers, mesma qty, mesma data das 12 compras `B` ja existentes no log de transactions.

**Causa raiz (nao era inversao de sinal):** o sinal do delta em `stockPositionDeltas()` (`lib/simplefin-map.js`) sempre esteve correto desde a v1.14.0 (`delta = sharesNew - knownQty`; `>0` → buy, `<0` → sell), e o render da coluna B/S e `approvePendingFid()` preservam o `side` corretamente. O problema era **defasagem do snapshot**: `computeNetQty(liveTx)` em `api/fidelity-pending.js` somava TODAS as transactions do usuario sem filtro de data — incluindo compras ja lançadas no mesmo dia do `balance-date` do snapshot — enquanto `holdings[].shares` do SimpleFin ainda nao refletia essas compras (mesmo com o `balance-date` carimbado no dia certo). Resultado: `knownQty > sharesNew` → `delta < 0` → venda fantasma com qty exatamente igual a compra real, dando a impressao de "compra e venda invertidas".

**Fix:**
- `computeNetQty(transactions, beforeDate)` — 2o parametro opcional; quando presente, soma so tx com `typeof tx.date === "string" && tx.date < beforeDate` (comparacao lexicografica ISO, **estritamente** menor: transacoes do proprio dia do `balance-date` contam como "ainda nao assentadas"). Omitir preserva o comportamento anterior.
- `stockPositionDeltas(account, netQtyByTicker, liveTransactions = null)` — 3o parametro com o array bruto de transactions. Calcula `settledQtyByTicker = computeNetQty(liveTransactions, asOf)` uma vez fora do loop de holdings. Dentro do loop, logo apos o guard "unchanged" pre-existente (`Math.abs(delta) < 1e-9`) e antes de qualquer staging, faz **skip silencioso** quando `Math.abs(sharesNew - settledQty) < 1e-9` — o snapshot simplesmente ainda nao absorveu transacoes datadas em `asOf` ou depois. Skip silencioso, e nao `unmapped`, porque nao ha nada acionavel a mostrar: a compra ja esta no log do usuario.
- `mapSimplefinPayload` desestrutura e repassa `liveTransactions`; `api/fidelity-pending.js` `handleSync` passa `liveTransactions: liveTx` (ja lido antes, sem I/O novo).

**Trade-off deliberado:** uma venda legitima feita no mesmo dia do `balance-date` so e detectada quando o snapshot alcancar o log. Consistente com a convencao "never invent" do projeto — falso-negativo temporario e preferivel a um falso-positivo que suja o log do usuario.

**Degradacao fail-safe:** se `tx.date` nao for string ISO, a tx e excluida do somatorio "settled", o que so reduz a chance do guard disparar — nunca esconde uma venda real. Confirmado que todos os writers de `tx.date` (`src/Transactions.jsx` `todayISO()` e `<input type="date">`, `src/lib/parsing.js` `parseDate()`) normalizam para `"YYYY-MM-DD"`.

**Testes:** `test/simplefin-map.test.mjs` 62 → 68 (6 novos — 2 para `computeNetQty(beforeDate)`, 4 no bloco do novo guard: regressao central do bug relatado, retrocompatibilidade sem `liveTransactions`, venda genuina nao suprimida, venda same-day ja refletida caindo no guard "unchanged" pre-existente). Suite completa verde: analytics 18/18, bank-bonds 18/18, bond-meta 14/14, fidelity-parser 34/34, perf-history 11/11 (1 skip esperado por falta de `REDIS_URL`).

**Sem PR** (Deploy Pattern do projeto — merge direto no `main`, sha `de5338f`, feature commit `6c612a5`). Sem env var nova. Sem bump de cache-version (nao e `perf-history`; o shape do blob de staging nao mudou).

**Follow-ups deliberadamente fora de escopo:** (1) hardening multi-conta — `settledQtyByTicker` (assim como `netQtyByTicker`) e global entre contas, nao por conta; nao e a causa deste bug (usuario tem 1 conta Fidelity) e nao ha dado real para testar. (2) poda de candidatos staged obsoletos — o dedupe em `handleSync` so adiciona, nunca remove um candidato que o sync parou de regenerar; os 12 fantasmas ja staged nao sao limpos retroativamente pelo fix, exigindo Discard manual do usuario. Ver `docs/Features_Roadmap.md` para os follow-ups completos.

-----

### SimpleFin Feed — Fidelity trades reais: reconciliacao automatica + fee-as-tax + exclusao de cash sweep (set/2026, merge `e250acd`, feature commit `e68c30f`, v1.19.0)

**Atualizacao (set/2026, v1.20.0):** a Camada 1 (qty/price especulativos), o rateio proporcional da Camada 2 e `consumedTickers` (guard de supressao do candidato de `stockPositionDeltas`) descritos abaixo foram **removidos** — `stockPositionDeltas` deixou de existir e `reconcileTrades` nao rateia mais entre 2+ trades nao resolvidos do mesmo ticker (vao inteiros pra Unmapped). A Camada 3 (`rawFields`) permanece, agora anexada a TODA linha de trade, nao so as residuais. Ver "Fidelity Sync — remocao de `stockPositionDeltas`..." no fim deste documento para o detalhe completo; o texto abaixo fica como historico do desenho original.

**Motivacao:** o feed SimpleFin da Fidelity passou a trazer linhas reais de compra/venda e de fees, acumulando 26 linhas em "Unmapped — needs review" no Fidelity Import. O usuario forneceu a lista real de producao, que caiu em 3 categorias, todas resolvidas nesta entrega.

**(1) Cash sweep do core account -> excluido.** `PURCHASE INTO CORE ACCOUNT ...` e `REDEMPTION FROM CORE ACCOUNT ...` sao o Fidelity varrendo caixa para/do money market do core account — nao sao eventos de portfolio: o efeito liquido ja esta no `available-balance`, que vira o balance candidate de Cash; mapear seria double-count. Novo regex `EXCLUDE_CORE_SWEEP_RX` em `lib/simplefin-map.js`, **ancorado em `^`** — load-bearing: um "REDEMPTION" solto (sem ancora) engoliria tambem os `REDEMPTION PAYOUT` reais de bond/CD, que ja tinham resolucao propria desde a v1.8.0 (sha `400568e`).

**(2) `FEE CHARGED ... (TICKER)` -> `bondIncome` com `kind: "tax"`.** Sao ADR custody fees (casos reais: ITUB, NVO) — economicamente equivalentes a uma deducao por ticker, igual ao foreign tax withheld ja tratado desde a merge `1cde08f` (jul/2026). Novo regex `FEE_CHARGED_RX` extrai o ticker do sufixo entre parenteses; `amount` emitido POSITIVO porque `api/dividends.js` e quem aplica o sinal (`totalReceived: -amount`, ja existente para `kind: "tax"`) — nenhuma mudanca em `api/dividends.js` nem em `src/Dividends.jsx`, o slot ja existia.

**(3) Reconciliacao de trades reais — o nucleo da entrega.** Antes, toda linha `YOU BOUGHT`/`YOU SOLD` do feed SimpleFin ia direto pra `unmapped`, com a justificativa "SimpleFin nao traz qty/price estruturados".

**Achado desta sessao, nao so mudanca de codigo:** essa justificativa nunca tinha sido verificada contra um trade real. O probe da Fase 0 (`docs/plans/simplefin-fidelity-feed.md:88-99`) nao observou nenhum trade em ~90 dias de amostra e ja recomendava tratar trades como heuristica, nao fato — mas a afirmacao virou comentario fixo no `lib/simplefin-map.js` e texto de UI como se fosse observacao confirmada. Quando os trades reais chegaram, dois pontos da Fase 0 nao se sustentaram: **(a)** o `amount` documentado como "negativo = saida" vem POSITIVO em compras reais — por isso o `side` de um trade agora e derivado SEMPRE do texto da `description`, nunca do sinal do `amount`; **(b)** a existencia de qty/price estruturados no payload continua nao confirmada (ver camadas abaixo). Mesma classe de erro ja registrada no CONTEXT sobre a premissa falsa do formato de INTEREST (v1.9.0/v1.16.2, sha `747fcc2`/merge `39f1c65`): conclusao de um probe extrapolada pra um caso que o probe nao cobriu.

Resolucao de um trade em 3 camadas (`lib/simplefin-map.js`):
- **Camada 1 (especulativa, nao verificada):** `extractTradeQtyPrice` le qty/price direto da propria transaction — `tx.extra` e topo de `tx`, tolerando varias grafias (`shares`/`quantity`/`qty`/`units`, `price`/`unit_price`/`share_price`/...). Se a Fidelity mandar esses campos, o resultado e exato; degrada em silencio se nao existirem (nunca observado em producao ate agora).
- **Camada 2 (fallback, a que resolve na pratica hoje):** `reconcileTrades` cruza o delta do snapshot de holdings da MESMA conta contra o feed. Da a data REAL do trade (nao a data do snapshot) e `price = |amount| / qty` exato. Para N>=2 trades do mesmo ticker no periodo (caso real: XLRE comprado em 08-21 e 09-04), a qty e rateada proporcionalmente a `|amount|` de cada linha, com o residuo de arredondamento absorvido pelo ultimo item — a soma reproduz o delta do snapshot exatamente, entao a posicao final e o custo total ficam exatos mesmo com o rateio.
- **Camada 3 (diagnostico, nao resolucao):** o que sobra vai pra `unmapped` como antes, mas agora carrega `rawFields` (via `collectRawFields`) — as chaves da transaction que o mapper nao reconhece (incluindo `extra` achatado), primitivos, valores truncados em 200 chars, teto de 20 chaves. Substitui, a custo quase zero, o `?resource=probe` removido na limpeza da Fase 3 — e o que torna a Camada 1 falsificavel na proxima sync em vez de permanecer suposicao pra sempre.

**Efeito colateral valioso:** fecha o buraco documentado de liquidacao total (`stockPositionDeltas` mandava pra `unmapped` por nao ter `market_value` pra estimar preco quando o ticker sai inteiramente da conta). Com a transaction `YOU SOLD` em maos, `qty = knownQty` e o preco vem do `amount` real — exato, sem estimativa. Caso real: `YOU SOLD DELL $12.119,75`.

**Dois invariantes de seguranca (armadilhas registradas):**
- **Supressao obrigatoria do candidato de delta.** O `dupKey` do servidor e `ticker|side|qty|date` (`api/fidelity-pending.js:140`); um trade reconciliado tem a data REAL enquanto o candidato de `stockPositionDeltas` tem a data do SNAPSHOT — o dedupe do servidor NAO pega essa duplicata sozinho. Um ticker reconciliado precisa suprimir explicitamente seu candidato de delta via novo parametro `consumedTickers`.
- **Guard anti-regressao pos-aprovacao.** Depois que o trade e aprovado, ele entra em `liveTransactions`, `knownQty` alcanca o snapshot e o delta desaparece por conta propria — sem guard, a MESMA linha voltaria pra `unmapped` pra sempre (o feed continuaria trazendo a mesma transaction). Trades cujo `simplefinId` ja esta em `liveTransactions` sao pulados por inteiro (nem viram transaction candidata nem `unmapped`) via novo parametro `tradesHandledElsewhere` em `mapOneTransaction`.

**Compat retroativa:** sem `netQtyByTicker` (chamada legada de `stockPositionDeltas`/`mapOneTransaction`), `TRADE_RX` cai em `unmapped` exatamente como antes — nenhum caller existente quebra.

**Arquivos:** `lib/simplefin-map.js` (+571 linhas: `EXCLUDE_CORE_SWEEP_RX`, `FEE_CHARGED_RX`, `extractTradeQtyPrice`, `collectRawFields`, `isTradeDescription`, `tradeSide`, `reconcileTrades`; `stockPositionDeltas` ganhou parametro `consumedTickers`; `mapOneTransaction` ganhou parametro `tradesHandledElsewhere`; header do arquivo corrigido — a afirmacao sobre qty/price agora e declarada como extrapolacao nao verificada, nao como fato observado). `test/simplefin-map.test.mjs` (+628 linhas, zero delecoes: 68 -> 91 testes). `src/Transactions.jsx` (+9 linhas: `title`/tooltip na celula Reason da tabela Unmapped mostrando `rawFields`). `package.json` 1.18.0 -> 1.19.0. 186 testes verdes nas 6 suites; `npm run build` verde.

**Nao corrigido nesta rodada (ver `docs/Features_Roadmap.md`, secao Pendentes):** as 26 linhas ja persistidas em `pending.unmapped` no Redis nao somem sozinhas (o sync so faz append, nunca poda — `api/fidelity-pending.js:350-356`); `TFLO`/`TIP` classificados como `Stocks` em vez de renda fixa (bug pre-existente, nao regressao); `isTradeDescription()` duplica a precedencia de branches de `mapOneTransaction` (hoje identicas, risco de divergencia futura); falta teste do caminho misto Camada 1 + Camada 2 no mesmo ticker; trade lancado manualmente antes da sync ainda volta pra `unmapped` (delta 0 -> bail, sem `simplefinId` pra casar).

### SimpleFin Feed — botao "Sync Fidelity" isento do throttle de 6h (set/2026, commit `f13c3c6`, v1.19.1)

**Motivacao:** pedido do usuario logo apos a v1.19.0. O throttle de 6h (`SYNC_THROTTLE_MS`, `api/fidelity-pending.js`) existe pra proteger o Bridge do SimpleFin dos callers de FUNDO — "Refresh all" e o botao "Refresh price" do card Bank Bonds, ambos via `syncFidelityAndFetchCandidates` (`src/App.jsx`), que disparam a cada interacao de pagina e muito mais vezes do que uma sync real se justifica.

**Problema:** o mesmo throttle tambem silenciava o botao EXPLICITO "Sync Fidelity", que e justamente o unico caso em que o usuario esta pedindo dado fresco de proposito — depois de fazer um trade, ou depois de um deploy que muda como as linhas sao mapeadas (exatamente o cenario da v1.19.0). Receber "throttled to once per 6h" ali e a resposta errada pra pergunta certa.

**Fix:** `?resource=sync` agora aceita `&force=1`, que pula o throttle. **Somente** `runFidelitySync` (`src/Transactions.jsx`, o botao explicito) manda esse parametro; todo caminho de fundo mantem a janela de 6h intacta. O endpoint ja era admin-only (`handleSync` checa `auth.admin` antes de qualquer coisa), entao `force` herda esse gate e nao abre nenhum gatilho novo de fetch.

**Trade-off aceito conscientemente:** sem throttle, o botao fica sem protecao contra clique repetido alem do `disabled` durante o request em voo. Se o Bridge do SimpleFin passar a devolver rate limit, o conserto e um piso curto (~30s) no caminho `force`, nao a volta dos 6h — a decisao do usuario foi remover o limite do botao manual, nao troca-lo por outro numero.

**Arquivos:** `api/fidelity-pending.js` (leitura do `force`, guard `!force && pending.lastSyncAttempt`, comentarios de header), `src/Transactions.jsx` (URL com `&force=1`; a mensagem de "throttled" virou fallback inalcancavel mas honesto), `src/App.jsx` (comentario explicitando por que este caminho NAO manda `force`). `package.json` 1.19.0 -> 1.19.1. Build verde, 186 testes passam (nenhuma logica coberta por teste mudou).

-----

-----

## 🎯 Decisões Técnicas + POR QUÊ

|Decisão|Razão|
|---|---|
|Renda recebida acumulada antes da janela no Invested vs Growth (out/2026, v1.22.0)|Preserva renda anterior ao periodo e de posicoes vendidas; reaproveitar eventos deduplicados evita contagem dupla e nao inventa reinvestimento nem cambio historico.|
|Exclusao DELL compartilhada; demais filtros locais preservados (v1.21.5)|Uma regra comum evita divergencia entre os cards sem alterar seus escopos existentes; snapshots mensais agregados ficam indisponiveis nesse filtro por nao conterem valores por ticker.|
|**Accumulated Investment usa serie mensal de Contribution History (out/2026, v1.21.0)**|Acumular os aportes mensais antes de agrupar e filtrar preserva o capital anterior e os comparativos, evitando somar saldos ou mudar o total ao trocar periodo. Bank Bonds seguem o net mensal do historico, nao o clamp quinzenal da capacidade.|
|**SimpleFin restrito a Fidelity, inclusive avisos (out/2026, v1.20.7)**|Descartar contas de outras instituicoes antes do mapper e ocultar somente avisos de autenticacao com formato reconhecido e alvo nao Fidelity; erros globais, desconhecidos e da Fidelity permanecem visiveis para nao mascarar falhas relevantes.|
|Redis em vez de DB relacional|~5KB por usuário, suficiente|
|`ioredis` em vez de `@upstash/redis`|Integração Vercel Marketplace só dá `REDIS_URL` TCP, não REST|
|Profile cache 30 dias (server + client)|Reduz drasticamente chamadas Finnhub (free tier 60 req/min)|
|Refresh em batches de 3, delay 800ms|Evita 429 do Finnhub|
|**Yahoo para B3 rejeitado**|429 frequente vindos dos IPs do Vercel|
|**Frankfurter para USD/BRL real-time rejeitado**|BCE atualiza 1x/dia (EOD), parecia travado|
|Tab Sync do ImportModal nao e admin-gated (so o botao "Sync Fidelity" e)|v1.16.0 — preserva o comportamento do card standalone removido, que nunca checava `isAdmin`; qualquer usuario com itens staged precisa poder aprovar/descartar|
|**INTEREST resolve por self-parse da propria description antes de cruzar com holdings (v1.16.2)**|A description do SimpleFin pode carregar issuer+cupom%+vencimento completos (premissa anterior de "so issuer" era falsa/desatualizada). `extractBondMeta` sobre o texto extraido gera o `descKey` exato sem cross-reference — impossivel de ser ambiguo entre bonds do mesmo emissor. Fallback por `shortName` (Path 2) preservado pra descriptions genuinamente issuer-only.|
|**SnapTrade/Plaid/Yodlee rejeitados**|Custo alto, complexidade, risco de credenciais|
|Cash em seção separada|Manual asset com class "Cash" → fora de rebalance/sort|
|Cash permanente (`CASH_ID`)|Holding sempre presente via `ensureCashAccount()`|
|Default sort = Underweight → Overweight|Alinha com lógica do Rebalance|
|Auth dupla (Google + password)|Google primary, password backup; storage isolado por método|
|Allowlist em camadas|`ALLOWED_EMAILS` env + Redis set + `ADMIN_EMAILS`|
|**Transactions em arquivo separado**|Reduz risco de deploy parcial em App.jsx|
|**Performance em arquivo separado**|Mesma razão de Transactions|
|**Holdings ↔ Transactions paralelos**|Zero refator do existente; pode divergir — assumido|
|**Performance lê de Transactions, não de Holdings**|Performance histórica precisa de log de eventos|
|**recharts em vez de Chart.js**|API React-friendly, menos boilerplate|
|**TWR em vez de MWR**|Comparação justa contra benchmark|
|**Cache versionado em `perf-history`**|Permite invalidar formato antigo silenciosamente|
|**TTL alinhado ao fechamento do mercado (PR #38)**|Cache expira ~21:00 UTC (16h ET) — dados sempre refletem último pregão|
|**Net Worth usa soma live de positionRows (PR #39)**|KPI e Position Performance usam mesma fonte (Finnhub live); elimina inconsistência com série histórica cacheada|
|**Cache `perf-history` usa hash das transactions (v12)**|Cache key = storageKey + FNV-1a hash de `id\|date\|side\|ticker\|qty\|price` de cada tx elegível. Qualquer mudança nas transactions invalida automaticamente o cache sem precisar de bypass manual.|
|**`inferAssetClass()` com lookup prioritário (PR #37)**|ETFs Fixed Income e Real Estate identificados antes da heurística genérica de ticker|
|**`INCLUDED_CLASSES` expandido (PR #37)**|Bonds, Bank Bonds, BRA Fixed Income agora entram no cálculo; tickers sem candles já eram ignorados silenciosamente|
|**Cache bump v10→v11 (PR #39)**|`INCLUDED_CLASSES` expandido muda o `portfolioUSD` calculado; cache antigo daria Net Worth incorreto|
|**Cards colapsáveis em Performance (PR #38)**|Mesmo padrão visual do card "Rebalance Suggestions" em Holdings — consistência visual, reduz density na tab|
|**Sonnet 4.6 como modelo default**|Gap com Opus encolheu. Sonnet resolve 95% dos casos|
|**Claude Code web como workflow de deploy**|Cria PR automático, revisão pelo GitHub mobile, merge → Vercel auto-deploya|
|**Tesouro Direto = manual em BRL (PR #49)**|Brapi `/treasury` é pago (403); tesourodireto.com.br descontinuado (410); CKAN desativado (400). Nenhuma fonte gratuita viável.|
|**BRA Fixed Income aceita `manualCurrency: "BRL"` (PR #49)**|Tesouro e CDB são mantidos no NuBank em BRL — entrada natural é BRL, conversão automática via usdBrlRate|
|**CONTEXT.md + Features_Roadmap.md em `docs/` no repo**|Docs versionados junto com código; Claude Code atualiza diretamente sem intermediário via Chat|
|**Bond matching via (cupom%, vencimento) em vez de CUSIP (jul/2026, v1.10.0)**|SimpleFin nunca retorna CUSIP e a Fidelity parou de incluir CUSIP no CSV — as duas âncoras automáticas do `descKey` desapareceram. O par (cupom%, vencimento) é o único dado estável compartilhado pelos dois lados, já usado com sucesso para REDEMPTION (v1.8.0).|
|**`bondBindings` como merge raso sempre, nunca replace, e imune ao DELETE de staging (v1.10.0)**|Diferente do resto do blob `fidelity-pending` (staging descartável), um bind confirmado é dado do usuário — perder um bind já confirmado forçaria reconfirmação manual repetida a cada sync/reset.
|**ID sintetico de Bank Bonds sem CUSIP = `<YYYYMMDD><cupom em basis points>`, sem prefixo/separador (jul/2026, sha `8b05eed`, v1.12.0)**|Formato decidido com o usuario: vencimento com 8 digitos fixos garante ausencia de colisao por concatenacao (os 8 primeiros chars sao sempre o vencimento). Cupom obrigatorio no ID porque so o vencimento colidiria nos dados reais do usuario (dois bonds vencendo em 05/08/2029) — sem o cupom, os dois bonds gerariam o mesmo ID.|
|**Resolucao INTEREST/REDEMPTION do SimpleFin depende de `couponRate`/`maturityDate`/`shortName`, nao do formato do `ticker` (aproveitado em jul/2026, sha `8b05eed`)**|Mecanismo ja existente (v1.9.0/v1.10.0) e ticker-agnostico — bonds com ID sintetico auto-resolvem contra eventos futuros do SimpleFin sem precisar da tela "Bond Matching" nem de CUSIP real, desde que a metadata (cupom/vencimento/emissor) esteja preenchida na transacao.|
|**Compra de bond criada pelo sync usa custo = `purchase_price x shares` do SimpleFin (jul/2026, v1.13.0)**|O feed do SimpleFin traz `purchase_price` e `shares` por holding (correcao do usuario sobre a suposicao inicial de que o custo nao vinha) — `bondCostBasis(h)` usa o produto, com `cost_basis` e depois `market_value` como fallbacks. Representado a par (`price=1000`/`qty=cost/1000`) pra bater com a representacao do CSV. Gain/loss real cai de (market value − custo); so o fallback pra market value comeca em ~0.|
|**Current value de Bank Bonds casado por bond, com fallback pro custo (jul/2026, v1.13.0)**|`computeBankBondsMarketValue` usa o market value por-bond do SimpleFin (keyed por descKey), nao a distribuicao proporcional-por-custo do total agregado (v1.8.0). Bond que o feed nao retorna cai pro proprio custo (gain/loss 0) em vez de sumir do total ou receber uma estimativa proporcional enganosa.|
|**Sync cria bond buys em staging, nao escreve direto (jul/2026, v1.13.0)**|As compras sintetizadas vao pra `pendingFid` e o usuario aprova como qualquer trade — mesmo padrao de redemptions/income. Serve de rede de seguranca contra duplicata (bond manual sem metadata cujo holding parseia): fica visivel e descartavel, nunca escrito silenciosamente.|
|**Delta de posicao de acoes/ETFs ancorado no `simplefinId = sfstock-delta:<accountId>:<ticker>:<sharesNew>`, nao no `asOf` (jul/2026, PR draft #138)**|Ancorar no `asOf`/balance-date (tentativa inicial, reprovada na auditoria) quebrava a idempotencia: o balance-date avanca a cada sync mesmo sem acao do usuario, entao o mesmo delta nao resolvido ganhava id novo a cada ~6h e duplicava na fila de aprovacao — risco de contar posicao em dobro. Ancorar na posicao-alvo (`sharesNew`) segue o mesmo padrao ja usado por `bondBuyTransactions` (`sfbond-buy:<descKey>`).|
|**Fase 2 (auto-aprovacao de deltas de posicao) deliberadamente adiada (jul/2026, PR draft #138)**|Orientacao explicita do usuario: criar confianca no processo manual (varias semanas de sync real aprovado a mao) antes de automatizar — mesmo caminho ja percorrido por Cash/Bank Bonds (v1.7.0) antes de virar auto-apply.|
|**Dividendos US via Yahoo `chart?events=div` (Tab Dividends)**|Finnhub `/stock/dividend` é premium (free tier retorna 403). Yahoo retorna histórico completo de dividendos keyless, mesmo endpoint já usado por `perf-history.js` para candles.|
|**Finnhub como fallback de dividendos para ADRs (PR #94)**|Yahoo retorna HTTP 200 com `dividends: {}` vazio para alguns ADRs US-listados (VALE NYSE confirmado). `fetchFinnhubDividends` usa o mesmo `FINNHUB_API_KEY` já presente; Finnhub inclui `payDate` diretamente, dispensando lookup Polygon. `CACHE_VERSION` v4→v5 para invalidar caches vazios anteriores.|
|**brapi `dividends=true` rejeitado para BRA Stocks (Tab Dividends)**|HTTP 403 `FEATURE_NOT_AVAILABLE` — dados de dividendos são feature paga na brapi. VALE3 funciona só por ser ação de teste com acesso irrestrito.|
|**BRA Stocks dividendos = manual (Tab Dividends)**|Sem API gratuita confirmada. Entrada manual no form da Tab Dividends, mesmo padrão de Tesouro/CDB nos Holdings.|
|**Income model: `totalReceived` direto (Tab Dividends)**|Tesouro IPCA e Bank Bonds pagam cupom cujo valor depende do PU corrigido — mais natural lançar o total recebido do que qty × amountPerUnit.|
|**Snapshot Redis de Contributions restaura `extras` no localStorage (PR #118)**|`localStorage["aporteConfig"]` era a unica fonte de verdade e podia ser perdido (Safari iOS). Restore one-time a partir de `capacityHistory[currentMonthKey()]` (guard `seededExtras`, mesmo padrao de `seededFixed`) torna o auto-snapshot uma rede de seguranca de leitura tambem, nao so write-only.|
|**`Promise.allSettled` para fetch secundario em Performance (PR #67)**|Dividends fetch e perf-history fetch rodam em paralelo; falha no dividends nao deve derrubar a tab. `allSettled` garante degradacao silenciosa — a tab carrega mesmo sem dados de dividendos.|
|**YoC% agregado = media ponderada, nao media aritmetica (PR #67)**|`sum(ttm) / sum(totalCost)` e matematicamente correto pois pondera pelo custo de cada posicao. Media aritmetica dos YoC% individuais daria resultado distorcido por posicoes pequenas com alto yield.|
|**API dividends retorna `totalReceived`, nao `amount` (PR #67)**|Campo relevante para calculo de TTM e para o YoC e `e.totalReceived`. `amountPerShare` e `qtyHeld` ficam disponiveis mas nao sao usados na Performance tab.|
|**`divEvents` (array bruto) coexiste com `divByTicker` (PR #68)**|`divByTicker` tem totais agregados sem granularidade de data; para `totalReturn` por periodo, precisa de `divEvents` com `date` por evento. Guardar ambos quando o dado bruto tiver uso futuro.|
|**`undefined` em dataKey recharts para pontos sem dado (PR #68)**|`null` e renderizado como zero; `undefined` faz recharts pular o ponto silenciosamente no grafico e no tooltip. Usar `undefined` em series onde ausencia deve ser invisivel.|
|**`lastTotalReturn = null` (nao `undefined`) para KPI (PR #68)**|Helpers como `fmt(null)` retornam `"--"` corretamente. Estados que alimentam KPI cards devem ser `null` quando ausentes, nao `undefined`.|
|**Filtro de periodo em dividendos com string ISO (PR #68)**|`e.date >= startDate && e.date <= d.date` como strings ISO-8601 e order-preserving — valido sem parsear para `Date`.|
|**Dividend History: sort + filter por header + TOTAL row (PR #71, item 30)**|Mesmo padrão de HeaderPopover da tab Transactions (DivHistPopover local). Filtros: Date (date range), Ticker (checkboxes). Outras colunas: sort only. TOTAL row fixa no topo, soma só linhas visíveis pós-filtragem. Contador no header muda pra "X / Y payments" quando filtrado.|
|**Dividendos bucket por pay date via Polygon.io (PR #73)**|Yahoo `chart?events=div` retorna só a ex-dividend date — cash landing usa pay date. `api.nasdaq.com` tentado e rejeitado: Akamai bloqueia IPs de datacenter do Vercel (403). Polygon.io (`v3/reference/dividends`) é API de servidor (keyed, funciona da cloud). qtyHeld continua calculado na ex-date (entitlement correto). Rate limit (5/min free tier) resolvido com cache permanente por ticker no Redis (chave global, imutável, TTL 7 dias), warm de 5 tickers frios por request. Cache resultado por-usuário só persiste quando todos os tickers estão warm.|
|**`api.nasdaq.com` bloqueado do Vercel (Akamai)**|Mesmo com User-Agent de browser, IPs de datacenter (AWS/Vercel) são identificados e bloqueados com 403. Confirmar reachability de qualquer nova API antes de implementar a partir de IPs cloud.|
|**Dividendos com pay date futura são descartados (item 39)**|Yahoo lista dividendos recém-declarados cuja ex-date já passou (entitlement travado, qty > 0) mas cujo pay date ainda está no futuro. Esse cash não caiu — não é income recebido. Guard `if (date > todayISO) continue;` em `api/dividends.js` filtra eventos não-pagos antes de montar o array. Server-side cobre Dividend History, KPIs e Total Return da Performance num só ponto. `>` estrito: pay date de hoje continua incluído. Cache (TTL até próximo fechamento) re-inclui o evento quando a pay date chega.|
|**Import: classe do histórico tem prioridade sobre `inferAssetClass()` (item 34)**|A classe que o usuário já registrou para um ticker é fonte de verdade mais confiável que a heurística genérica. Coluna explícita do CSV ainda vence (o usuário a digitou agora). Evita conflito de classe para o mesmo ticker entre imports.|
|**Dedupe não bloqueia, só desmarca (item 34)**|Duplicata mantém `r.ok = true` e só vem desmarcada — usuário pode forçar (ex.: dois buys legítimos idênticos no mesmo dia). Marcar `ok: false` impediria o import mesmo com o checkbox marcado.|
|**Auto-detecção de formato de data no import CSV (PR #77)**|`detectDateFormat()` varre todos os valores de `date` antes de parsear: `A > 12` em `A/B/YYYY` → DMY; `B > 12` → MDY. Default MDY (US/Excel) quando ambíguo — a maioria dos CSVs processados vem de fontes US. Sem seleção manual.|
|**Datas ISO não dependem do `fmt` (PR #77)**|`parseDate` trata `YYYY-MM-DD` no primeiro ramo, antes de checar `fmt`. O parâmetro `fmt` só é consultado para datas `A/B/YYYY` ambíguas — ISO sempre correto independente do que `detectDateFormat` retornar.|
|**NET QTY row sobre linhas visíveis, não todas (PR #77)**|`tfoot` calcula `sum(buy) − sum(sell)` sobre `visible` (pós-filtro/sort). Filtrar por ticker mostra posição líquida daquele ativo especificamente.|
|**Qty de auto holdings derivada de Transactions, não editada manualmente (PR #81)**|Três helpers module-level em `App.jsx`: `fetchTransactionsForSync(auth)`, `computeNetQty(transactions)`, `applyTxQty(holdings, netQty)`. Sync em três momentos: load inicial, Refresh All (em paralelo com preços), e live via callback `onTransactionsChange` de `TransactionsView`. Holdings sem nenhuma transação ficam intactos — compatível com dados antigos.|
|**`onTransactionsChange` callback de TransactionsView → App.jsx (PR #81)**|`persist()` em `Transactions.jsx` é o único ponto de saída de todas as mutações (add, edit, delete, bulk delete, bulk class, import). Adicionar `onTransactionsChange?.(nextList)` ali cobre os 6 casos com um único hook. App.jsx passa `handleTransactionsChange` como prop — sem lifting de state, sem contexto global.|
|**`applyTxQty` usa `type !== "manual"`, não `type === "auto"` (PR #82)**|Holdings legados criados antes do campo `type` existir têm `type: undefined`. A convenção do app inteiro é `h.type === "manual"` para excluir manuais — todo o resto é tratado como auto. Usar `h.type !== "auto"` em `applyTxQty` excluía silenciosamente esses holdings legados. Regra: nunca condicionar comportamento de auto holdings em `type === "auto"`.|
|**Form "Add Live Asset" removido — auto holdings entram exclusivamente via Transactions (PR #84)**|Com item 32 concluido, o form manual de adicionar ticker + qty ficou obsoleto e era fonte potencial de inconsistencia (usuario poderia criar holding com qty errada, divergindo do saldo real em Transactions). Remover o form elimina o vetor de inconsistencia e simplifica a UX: um unico fluxo (Transactions) alimenta auto holdings.|
|**Responsividade via state + resize listener, sem CSS media queries (PR #85)**|Constraint de inline-styles-only e sem Tailwind/CSS files. Padrao adotado: `windowWidth` state com lazy init `window.innerWidth`, `useEffect` com listener de `resize` e cleanup no unmount. Dimensoes responsivas derivadas inline (ex: clamp de `donutSize` entre 140 e 220). Compativel com SSR defensivo.|
|**`maxWidth` do container expandido de 640 para 1200 (PR #85)**|640px deixava o conteudo numa faixa estreita centralizada em monitores. 1200px cobre a maioria dos monitores. Mobile (<640px) identico ao anterior. O layout de 2 colunas tentado em commit c09a595 foi revertido em commit c50fcf1 — Holdings e sempre single-column empilhado.|
|**DonutChart aceita prop `size` com geometria derivada (PR #85)**|Raios (`rOuter`, `rInner`) e font-sizes calculados proporcionalmente a partir de `size`. Permite escalar o grafico em qualquer contexto sem duplicar o componente. Default 140 preserva comportamento anterior.|
|**Qty E preco Fidelity Bank Bonds corrigidos no parser (PR #86 + PR #87, item 40)**|Fidelity reporta a Quantity de CDs/bonds como valor de face em dolares (1000 = um CD de $1.000) **e** o Price ($) como percent-of-face (100.00 = 100% de $1.000). Correcao final (PR #87): `tx.qty = qtyAbs / 1000` **e** `tx.price = priceN * 10`, ambas so quando `assetClass === "Bank Bonds"` (CUSIP). Ex: qty=1000/price=100.00 → qty=1/price=1000 → $1.000. `rawNumbers` guarda os brutos. O PR #86 aplicou so `price * 10` (incompleto) — transacoes importadas antes do PR #87 devem ser apagadas e re-importadas.|
|**Metadados de bond extraidos no parser (PR #87, item 40)**|Para Bank Bonds, `parseFidelityCSV` extrai do Symbol Description campos dedicados: `couponRate` (number), `maturityDate` (ISO), `bondType` (Treasury/Agency/CD/Corporate por keywords do issuer), `shortName`, `couponFreq` (default `monthly` para todos por decisao de produto). `parseBondNotes` (Dividends) prefere esses campos e cai de volta no formato legado `notes` "5.45% \| 03/15/2027" — transacoes antigas continuam acruando sem re-import.|
|**Income real de Bank Bonds em store separado (PR #87, item 36 follow-up)**|Pagamentos de juros detectados no import (Action contem "INTEREST" + Symbol e CUSIP) sao guardados no campo `bondIncome` do blob `/api/transactions`, **fora** do array de transacoes — nunca entram em `computeNetQty`/`dupKey` (cumpre a decisao de nao criar `side: "income"`). PUT preserva `bondIncome` quando o body o omite (read-modify-write), entao saves normais de transacao nao o apagam. `buildBondEvents(transactions, bondIncome)` (PR #88, ex-`computeBankBondsAccrual`) mescla pagamentos reais (no mes real) com accrual estimado preenchendo **so o gap apos o ultimo pagamento real** (sem double-count); calibra `couponFreq` pela cadencia (`freqByCusip`, computado mas ainda nao renderizado). Sem bump de cache (calculo no frontend).|
|**Redemption Fidelity = sell do CUSIP (PR #88)**|Linhas REDEMPTION/REDEEMED do Account History com Symbol CUSIP viram transacoes `side: "sell"` com `redemption: true` — maturity do bond devolve o principal, zerando a posicao comprada (holding agregado vai a zero; accrual para na data). Price em branco no CSV cai para `Amount/units/10` (percent-of-face), depois par (100). Quantity ausente cai para Amount (face em dolares). Redemption de symbol non-CUSIP continua skipped (acoes nao tem maturity).|
|**Bond interest como eventos unificados em allEvents (PR #88)**|Em vez de buckets mensais separados (`byMonth`), `buildBondEvents` emite eventos no shape dos dividendos da API (`{ date, ticker, assetClass: "Bank Bonds", incomeType: "interest", totalReceived, source }`). `allEvents = [...events, ...bondEvents]` alimenta todos os cards da tab Dividends sem logica separada por card. Eventos estimados: `source: "estimated"`, 1 por mes, datados no ultimo dia do mes (capado em hoje), `amountPerShare`/`qtyHeld` null (renderizam "—").|
|**Holding Bank Bonds agregado por principal liquido (PR #86, item 37)**|Um unico holding `id: "bank-bonds-aggregate"` por usuario (nao um por CUSIP). Principal = Sigma(buy qty*price) - Sigma(sell qty*price), floored em 0. Mesmo padrao de sync de 3 pontos do item 32 (load, Refresh All, onTransactionsChange). Mantido como `manualMode: "value"` + `derivedFromTransactions: true` — nao e um auto holding (sem ticker live), mas o valor e derivado automaticamente.|
|**Income Bank Bonds = accrual estimado no frontend, sem tocar endpoints (PR #86, item 36)**|Sem API gratuita de pagamentos historicos por CUSIP. Solucao: accrual pro-rata ACT/365 calculado em `src/Dividends.jsx` a partir de buy/sell + cupom%/maturidade no campo `notes`. Rotulado "est." na UI. Sem bump de cache (dividends v3, perf-history v12). KPIs Y/Y comparam so dividendos reais — accrual somado apenas nos KPIs de valor absoluto (All Time, YTD, This Month).|
|**Transacoes Bank Bonds sem notas de cupom/maturidade ignoradas no accrual (PR #86)**|Se `notes` nao tiver o padrao "X.XX% \| MM/DD/YYYY", `parseBondNotes` retorna null e a transacao e ignorada no calculo de accrual. Silencioso por design — bond sem dados de cupom nao pode contribuir com estimativa.|
|**Toggle "By Class / By Ticker" no header do card, nao no corpo (PR #93)**|Toggle no corpo do card ocupava espaco visual e ficava deslocado do contexto do header. Mover para o header (alinhado a direita, mesmo nivel do titulo) e o padrao de controle de view de cards — consistente com outros controles inline no header. `e.stopPropagation()` obrigatorio para que o click no toggle nao propague para o `<button>` do header colapsavel.|
|**`isBankBonds` guard em `ManualHoldingRow` (PR #93)**|Holdings `bank-bonds-aggregate` derivados de Transactions (item 37) nao devem ter valor/classe editados manualmente — editaria um campo que o sync de Transactions vai sobrescrever na proxima sincronizacao. Ocultar os inputs e ignorar os campos no `saveEdit` evita divergencia de dados sem precisar de logica de merge.|
|**Fidelity dividends como fonte autoritativa, pulando Yahoo/Finnhub (PR #95)**|Yahoo retorna `{}` para alguns ADRs (VALE confirmado); Finnhub funciona mas e ponto de falha. Quando o usuario ja importou dividendos reais do Fidelity CSV, esses valores sao os dados definitivos — nao ha razao para tentar reconstrui-los via API. Tickers cobertos por `bondIncome[kind=dividend]` pulam completamente o fetch externo; `totalReceived` exato e usado direto. Unico pre-requisito: usuario deve reimportar o CSV Fidelity para capturar linhas de dividendo.|
|**`CACHE_VERSION` v5→v6 em `api/dividends.js` (PR #95)**|Cache key inclui hash dos eventos Fidelity (`fd:${simpleHash(...)}`). Bump v5→v6 invalida caches anteriores que nao tinham Fidelity dividends — sem o bump, usuario veria cache vazio mesmo apos reimportar o CSV.|
|**`computeHalfInvested` derivada ao vivo de Transactions, sem persistencia (PR #98)**|Valor realizado de aporte por quinzena nao e persistido em localStorage nem em Redis — calculado no `useMemo([transactions, usdBrlRate])` a cada render. Mesmo padrao de `buildChartData` e `buildPositionRows`: funcao pura fora do componente + useMemo por dentro. Elimina o vetor de divergencia entre o dado manual salvo e o log de Transactions, que e a fonte de verdade.|
|**`POST /api/dividends` reutilizado em `AporteQuinzenal` para preencher "Dividends (last month)" automaticamente (PR #99)**|O endpoint ja era chamado por Performance e Dividends. Em `AporteQuinzenal`, apos o load das transactions, dispara o mesmo POST e filtra eventos cujo `date` cai no mes anterior, somando `totalReceived`. Falha silenciosa (catch retorna 0) — o Monthly Plan continua funcional mesmo sem dados de dividendos. O campo "DELL sale" e preenchido pela funcao pura `computeDellSale` (sells de DELL no mes corrente das transactions), seguindo o mesmo padrao de derivacao ao vivo.|
|**Cache de eventos GLOBAL por hash de tickers, sem storageKey (commit aecef28, Tab Events)**|Eventos de calendario corporativo (ex-div, earnings, splits) sao fatos publicos — nao dependem do portfolio individual do usuario. Cache `events:v1:{hash(tickers_ordenados)}` e compartilhado entre qualquer usuario que tenha os mesmos tickers. Mesmo racional do cache de pay dates Polygon (`dividends:paydates:v1:{ticker}`): dado imutavel/publico nao deve ser recomputado por usuario.|
|**Reutilizacao do cache Polygon de pay dates entre Tab Dividends e Tab Events (commit aecef28)**|`api/events.js` busca pay dates usando a chave `dividends:paydates:v1:{ticker}` — a mesma chave gerada por `api/dividends.js`. Se a Tab Dividends ja esquentou o cache para um ticker, Tab Events aproveita sem custo adicional de API. Rate limit de 5/min do Polygon free tier nao e problema quando os caches ja estao warm.|
|**Payout como evento separado do ex_dividend quando as datas diferem (commit aecef28)**|Yahoo retorna apenas ex-date; Polygon fornece pay date. Quando payDate != exDate, `api/events.js` gera dois eventos distintos: `ex_dividend` na ex-date (entitlement) e `payout` na pay date (cash landing). O usuario ve os dois momentos distintos no calendario — mais util do que colapsar em um unico evento com data ambigua.|
|**Audit trail em splits (commit d6dc43b)**|`splitAdjusted: true` + `originalQty` + `originalPrice` preservados na transaction mutada — permite implementar "Undo Split" no futuro sem re-importar o CSV.|
|**`buildBondProjections` usa intervalDays fixo por frequência (commit d6dc43b)**|30/91/182/365 dias por pagamento — aproximação suficiente para estimativa; dia exato do calendário (ex: todo dia 15) adicionaria complexidade sem ganho para uso pessoal.|
|**Endpoint `api/split-detect.js` separado de `api/events.js` (commit 4e66bd9)**|Detecção precisa de TODOS os splits históricos desde a 1ª transação; events.js filtra janela -30d/+90d em 2 pontos + cache key sem modo. Endpoint dedicado isola blast radius, tem cache próprio e só busca splits.|
|**`splitEvents` no blob de transactions, não em chave Redis separada (commit 4e66bd9)**|Acoplado às transactions (registra splits já aplicados ao histórico); approve deve gravar qtys ajustadas E o split atomicamente. Chave separada arriscaria divergência em escrita não-atômica. Read-modify-write espelha o padrão testado de bondIncome.|
|**Dismiss de split persiste (commit 4e66bd9)**|Dados Fidelity geralmente já vêm split-adjusted — split detectado pode já estar no cost basis. Persistir o dismiss evita re-sinalizar a cada load; usuário decide por split.|
|**Accrual estimado de Bank Bonds removido de todo o Income History/KPIs — so dado real conta (jul/2026, merge `00988bc`, v1.14.1)**|Decisao explicita do usuario: valores de dividendo/interest exibidos nos cards devem refletir so o que realmente foi pago e importado (SimpleFin `bondIncome` + Fidelity CSV), nunca uma projecao. `accrueByFreqAsEvents` e o step 3 de `buildBondEvents` foram deletados em `Dividends.jsx`; `Performance.jsx` teve sua copia reduzida ao mesmo criterio. Efeito aceito: valores CAEM para bonds com cobertura incompleta de pagamentos reais.|
|**Bond Projections removido — nenhuma estimativa de juros de bond permanece no app (jul/2026, merge `038d6fa`, v1.14.2)**|Na v1.14.1 o card foi mantido por ser forward-looking (cupons futuros, badge "EST" proprio, fora de qualquer total de "recebido"). O usuario reviu a decisao no mesmo dia e pediu a remocao: a regra passa a ser simples e sem excecao — o app so mostra juros de bond realmente pagos e importados (SimpleFin `bondIncome` ou CSV Fidelity). Removido o card, `buildBondProjections` e todos os helpers que ficaram orfaos; `buildBondEvents` unificou a assinatura com a copia de `Performance.jsx`.|
|**`alertLogKey(auth)` para chave localStorage do alertLog (PR #109)**|Chave `alertLog` sem sufixo de usuario causava contaminacao cruzada quando dois usuarios alternavam login no mesmo browser — alertas lidos de um reapareciam como nao lidos para o outro. Derivar a chave da identidade do usuario (`alertLog:g:<email>` / `alertLog:p:<senha[:8]>`) isola o estado de leitura por conta, replicando no frontend o padrao ja adotado nas chaves Redis do backend.|
|**Bank Bond rollovers excluídos do aporte quinzenal via net qty por período (PR #108)**|`computeHalfInvested` e `buildChartData` em `AporteQuinzenal.jsx` calculam net qty de Bank Bonds por período (compras − redemptions) em vez de somar buys brutos. Rolagem de bond vencido (redeem + recompra no mesmo período) não infla o aporte. Fix subsequente (commit fa48b02): campo "Dividends (last month)" soma também `bondIncome` com `kind: "interest"` diretamente no frontend — `POST /api/dividends` só devolve `kind: "dividend"`, omitindo juros de bonds.|
|**Evento com pay date incerto e descartado, nunca contado contra a ex-date (`api/dividends.js`, jul/2026, merge `77b4186`, v1.16.3)**|O fallback anterior (`payDateUncertain: true` + `date = exDate`, merge `d0054d4`) reintroduziu o mesmo problema que tentava evitar: a ex-date quase sempre ja passou, entao o guard de "data futura" nunca disparava e o evento contava como recebido nos totais mesmo sem o dinheiro ter caido. Validado contra extrato real da Fidelity: 4 eventos fantasmas ($233.69) nao existiam no extrato. Decisao: melhor faltar um dado incerto do app do que exibir um dado errado como se fosse confirmado — `continue` no loop principal exclui o evento por completo, telemetria via `meta.payDateUncertainSkipped`.|
|**`:contributions-history` sem versionamento `vN` (PR #112)**|E um store de upsert de dados do usuario (snapshots de capacidade de aporte), nao um cache de calculo — nunca e invalidado ou descartado. Cache de calculo (como `perf-history:vN`) precisa de versao para descartar formato antigo; dados de usuario persistidos devem ser preservados indefinidamente. PUT usa read-modify-write para mesclar o mes corrente sem apagar meses anteriores.|
|**Rollover de quinzena como calculo puro no frontend, sem backend (PR #112)**|`half2Target = halfPlanned + max(0, halfPlanned - half1Auto)` e determinístico dado `planTotal` e `half1Auto`. Nao ha ambiguidade de estado — o valor do rollover muda em tempo real a medida que Transactions mudam. Persistir no Redis introduziria complexidade de sincronizacao sem beneficio; calcular no `useMemo` e suficiente.|
|**Desktop polish: IIFE para side-by-side condicional (commit c09a595)**|Allocation + Rebalance envolvidos em IIFE que computa `sideBySide = windowWidth >= 1024 && showAlloc && showRebal` — a flag é falsa se qualquer seção não está visível, evitando coluna vazia no layout. `flex: sideBySide ? "1 1 0" : undefined` em cada seção, `marginBottom`/`marginTop` condicionais. Donut size reformulado: `allocSectionW = sideBySide ? (containerW - 20) / 2 - 32 : containerW - 32` para refletir coluna mais estreita no modo lado a lado. AporteQuinzenal segue o mesmo padrão de `windowWidth` já estabelecido em App.jsx (PR #85).|
|**Layout 2 colunas Holdings revertido para single-column (commit c50fcf1)**|`sideBySide` removido de `App.jsx`. Wrapper da seção Holdings agora sempre `display: "block"` — layout linear empilhado em qualquer largura. `marginBottom` fixo em 20px, `marginTop` fixo em 28px, sem condicionais. `allocSectionW = containerW - 32` sempre (donuts ocupam largura total). Razão: preferencia de UX — single-column e mais legivel em qualquer tamanho de tela. `windowWidth` state e `containerW` permanecem para clamp de donuts e font scaling.|
|**Merge direto no main sem PR (constraint iPhone-only)**|Usuário não tem acesso a preview funcional antes do merge — não há staging e o Vercel só deploya do main. Workflow adotado: implementar na branch de feature → build verde → `git checkout -B main origin/main` + `git merge --no-ff` + `git push origin main`. Registrado no CLAUDE.md.|
|**`SectionLabel` com acento dourado como padrao de destaque de secao (PR #113)**|Cards de destaque na tab Contributions ja usavam linha dourada no topo. Aplicar o mesmo elemento (gradiente `T.gold → transparent`, 2px, `position: absolute`) no `SectionLabel` unifica o padrao visual entre tabs sem criar um componente novo. Modificacao cirurgica: wrapper ganha `position: relative` + `overflow: hidden`, elemento absoluto inserido como primeiro filho.|
|**Auto holdings sem botao de delete na UI (PR #114)**|Holdings `type: "auto"` sao derivados de Transactions — permitir delete direto criaria divergencia entre o holding exibido e o saldo real calculado pelo sync. O fluxo correto e apagar as transacoes, que desaparecera o holding automaticamente. Holdings manuais puros continuam com delete disponivel porque nao tem contrapartida em Transactions. `ManualHoldingRow` ja bloqueava delete para `isBankBonds`/`derivedFromTransactions` (PR #93); o PR #114 cobre o caminho `HoldingRow` (`type: "auto`).|
|**Holdings criados via CSV Import com `qty: 0` e `fromCSVImport: true` (PR #115)**|CSV de asset allocation importa apenas ticker + target%; nao ha informacao de quantidade. `qty: 0` com `type` de auto-style e compativel com `applyTxQty` — quando o usuario adicionar a primeira transacao para o ticker, o sync de Transactions preenchera a qty corretamente. Flag `fromCSVImport: true` distingue holdings novos via CSV de outros auto holdings, permitindo mostrar botao delete e dropdown de asset class (que desaparecem ao ganhar transactions).|
|**`shouldSkipValidationCSV` e `validateTickerForCSV` duplicadas em `App.jsx` (PR #115)**|O projeto nao tem imports cross-src por design (App.jsx e Transactions.jsx sao arquivos separados e autonomos). As funcoes de validacao de ticker existentes em `Transactions.jsx` foram duplicadas como helpers module-level em `App.jsx` para o CSV Import de Holdings. Padrao intencional — sem shared module.|
|**Bank Bonds nao criavel via CSV Import de Holdings (PR #115)**|Holdings de Bank Bonds sao derivados automaticamente de Transactions via holding agregado `bank-bonds-aggregate` (item 37). Permitir criacao via CSV criaria um holding manual paralelo incompativel com o holding derivado. Aviso inline no modal quando o usuario seleciona Bank Bonds como asset class de um novo ticker.|
|**Dedup Fidelity import por (ticker, month), nao por ticker (jun/2026)**|Import parcial de um mes nao deve silenciar o historico Yahoo de outros meses do mesmo ticker. `fidelityCoveredMonths` Set com chave `ticker|YYYY-MM` garante que apenas os meses efetivamente cobertos pelo import pulam o fetch externo. Cache bumped `v6 -> v7`.|
|**`distributionEvents` purge list para auto-healing de entries mal capturados (jun/2026)**|Linhas DISTRIBUTION do CSV Fidelity contem "DIVIDEND" no nome do ETF mas nao sao pagamentos de dividendo. Em vez de tentar distinguir no momento do parse, adicionar ao `distributionEvents` purge list — entries sao removidos de `bondIncome` pelo composite key `date|ticker|amount` no proximo re-import. Desfaz silenciosamente importacoes erradas anteriores.|
|**Bond Income Audit Panel em Transactions, nao numa tab separada (jun/2026)**|`bondIncome` e um store auxiliar que complementa as transactions — faz sentido estar acessivel no mesmo contexto. Painel colapsavel no rodape da Tab Transactions evita criar uma tab nova para funcionalidade de auditoria/cleanup que e usada ocasionalmente.|
|**Auto-hide de holdings zerados via useMemo, nao delete do Redis (PR #117)**|Holdings totalmente vendidos (qty=0, sem target) sao artefatos normais do ciclo de vida — o usuario pode re-comprar o ticker no futuro. Ocultar visualmente via `filteredHoldings` preserva o historico no Redis sem poluir a UI. Holdings com `target > 0` ficam visiveis mesmo zerados porque sao placeholders intencionais de rebalance.|
|**`FilterMultiSelect` custom (popover proprio) em vez de `<select multiple>` nativo (PR #124)**|`<select multiple>` no iOS/WebKit abre um bottom-sheet controlado pelo SO, sem hooks de customizacao via HTML/CSS/JS — impossivel injetar um botao "Clear" no header nativo (que so tem setas de navegacao + um X que fecha sem resetar a selecao). Componente proprio (chip-trigger + popover com checkboxes + header "Clear"+"x") da controle total do visual. Padrao a reutilizar em qualquer filtro multi-select futuro no app (constraint iPhone-only).|
|**`TickerFilterPopover` duplicado por arquivo, `<thead>` sempre montado mesmo com resultados vazios (PR #126)**|Novo filtro de ticker em Position Performance/Position Dividends segue a convencao ja estabelecida (`DivHistPopover`, `FilterMultiSelect`) de duplicar componentes visuais por arquivo em vez de importar entre `Performance.jsx`/`Dividends.jsx`. State Set-based, efemero (sessao), independente por tabela. O `<thead>` que ancora o icone de filtro deve permanecer sempre montado mesmo quando o filtro zera todas as linhas — empty-state vive dentro do `<tbody>`, nunca substitui a tabela inteira.|
|**Novo endpoint consolidado dentro de arquivo existente via query param, nao arquivo novo em `api/` (PR #128)**|`api/` esta no limite de 12 Serverless Functions do Vercel Hobby plan. Criar `api/alerts-read.js` como arquivo separado levou o total a 13 e quebrou o Preview Deployment (`errorCode: exceeded_serverless_functions_per_deployment`). Fix: deletar o arquivo e implementar a rota como uma segunda funcao dentro de `api/contributions-history.js`, dispatched via `?resource=alerts-read` (`handleAlertsRead` ao lado de `handleContributionsHistory`). Estrategia a repetir para qualquer endpoint novo enquanto `api/` estiver no limite: consolidar via query param, ou remover/mergear um endpoint existente antes.|
|**`localTodayISO(d)` em vez de `new Date().toISOString().slice(0,10)` para "hoje" (PR #128)**|`toISOString()` usa UTC. Para usuarios em timezone negativo (Brasil, UTC-3), a noite de domingo local ja e segunda-feira em UTC — comparacoes de "hoje" (Alerts, agrupamento cronologico da Tab Events) classificavam eventos no dia errado perto da virada UTC. `localTodayISO(d)` ajusta pelo offset de timezone do browser antes de fatiar a data. Duplicado em `src/App.jsx` e `src/Events.jsx` — sem shared module entre arquivos `src/` (padrao ja estabelecido).|
|**Pipeline `/feature-workflow` passa a mergear direto no main, sem PR (jul/2026, decisao explicita do usuario)**|O pipeline de 4 agentes (`feature-planner` → `feature-coder` → `feature-auditor` → `docs-updater`) abria PR e parava, esperando revisao humana no GitHub mobile ("portao humano"). O usuario pediu para alinhar esse fluxo ao "Deploy Pattern" ja documentado no CLAUDE.md (merge direto no main, sem PR, ja usado manualmente antes do pipeline existir). `feature-auditor` agora faz `git checkout -B main origin/main` + `git merge --no-ff` + `git push origin main` direto apos aprovar a auditoria e o build — sem abrir PR nem esperar aprovacao. O unico gate remanescente e build verde + a propria auditoria do `feature-auditor`; se qualquer um falhar, ele para e nao empurra pra main. Arquivos atualizados: `.claude/commands/feature-workflow.md`, `.claude/agents/feature-auditor.md`, `.claude/agents/docs-updater.md`.|
|**Sort de headers em "Dividends Monthly Y/Y" reaproveita o padrao ja existente em `PositionDividendsTable` (jul/2026 — commit `0ecde97`)**|`YearVsYearTable` e `PositionDividendsTable` vivem no mesmo arquivo (`src/Dividends.jsx`); `PositionDividendsTable` ja tinha handler de sort com toggle asc/desc + indicador `↕`/`↑`/`↓` e comparador com nulls empurrados pro fim. Replicar o mesmo padrao em vez de desenhar um novo evita inconsistencia de UX entre as duas tabelas do mesmo card family e reduz codigo a revisar.|
|**Bug fix — Bond Interest estimate gerava pagamentos fantasma (jul/2026 — commit d93cd87, merge b96922a)**|`buildBondEvents`/`accrueSegmentAsEvents` (renomeada `accrueByFreqAsEvents`) em `Dividends.jsx` e `Performance.jsx` sempre fatiavam o accrual em blocos de calendario mensal fixo, ignorando `freqByCusip` ja calibrado pelos pagamentos reais — bonds trimestrais/semestrais mostravam "EST" todo mes mesmo sem cupom real vencendo. Fix: sizing do accrual passa a usar `freqByCusip[cusip]` -> fallback `couponFreq` -> fallback `"monthly"` so na ausencia total de dado. `FREQ_DAYS` (ja usado corretamente por `buildBondProjections`) promovido a constante module-level e reaproveitado. Efeito esperado e desejado: menos eventos "EST"; totais de Income History/KPIs caem para bonds nao-mensais que estavam super-contados.|
|**Bug fix — accrual estimado nunca deve cobrir o periodo corrente incompleto (jul/2026 — commit d93cd87, merge b96922a)**|O accrual sempre gerava um evento para o mes/periodo corrente ainda em curso, datado em "hoje - 1 dia" — data arbitraria (dia em que a pagina foi aberta), nao a data real do proximo pagamento. Todo bond em aberto exibia uma estimativa "paga" na mesma data. Fix: evento "EST" so e emitido quando o periodo esta inteiramente decorrido dentro de `[accrueFrom, endISO)`; o periodo corrente incompleto fica fora do historico (pertence ao card Bond Projections, nao ao Income History).|
|**Bug fix — `accrueFrom` deve avancar `ultimoPagamentoReal + 1 dia` (jul/2026 — commit d93cd87, merge b96922a)**|Sem avancar a data apos um pagamento real, o accrual seguinte reabria no mesmo dia do pagamento, gerando um "coto" residual sobreposto/duplicado ao valor ja importado do Fidelity. Fix: `accrueFrom = lastRealDate + 1 dia` (era `lastRealDate` sem avancar).|
|**Filtros de Performance aplicados client-side, sem tocar `api/perf-history.js` (jul/2026 — commit a60bb9f)**|O cache Redis v12 ja usa hash do conteudo das transactions elegiveis como parte da chave. Enviar um subconjunto filtrado de `transactions` do cliente automaticamente produz uma chave de cache diferente e correta — nao precisou de parametro de filtro no backend nem de bump de versao de cache.|
|**Toggle "Show Total Return" desacoplado de "Compare vs S&P 500" (jul/2026 — commit a60bb9f)**|Antes um unico toggle controlava 3 linhas simultaneamente (Portfolio, Total Return, SPY); usuario queria ver Total Return sem necessariamente ativar a comparacao com SPY. Estado default (ambos off) preserva o comportamento visual anterior — zero regressao para quem nao usa os toggles novos.|
|**`useEffect` de carregamento de Performance dividido em dois, guardado por `transactionsLoaded` explicito (jul/2026 — commit a60bb9f)**|Efeito A `[auth]` carrega dados brutos nao filtrados; Efeito B `[auth, filteredTransactions]` dispara o POST filtrado. Guard por `transactions.length` (em vez de um flag booleano) travaria em loading infinito para contas com zero transacoes, pois `length` nunca deixa de ser 0.|
|**Refetch do filtro de Performance so ao fechar o popover (jul/2026 — commit a60bb9f)**|Disparar `POST /api/perf-history` a cada clique de checkbox geraria uma chamada de rede por toggle; agrupar o refetch no fechamento do popover (`FilterChip`) reduz chamadas sem prejudicar a UX de selecao multipla.|
|**`allTransactions` no body do `POST /api/perf-history` em vez de endpoint novo (jul/2026, Composition Evolution)**|O card precisa do portfolio inteiro (sem os filtros de UI aplicados ao TWR), mas criar um segundo endpoint/segunda chamada de rede duplicaria fetch de candles/FX ja feito pelo mesmo POST. Body ganhou campo opcional `allTransactions` (fallback para `transactions` quando ausente) — o handler usa `transactions` pro TWR (respeita filtro de UI) e `allTransactions` so para `computeCompositionSeries`. Uniao de tickers dos dois conjuntos alimenta o fetch de candles, garantindo preco mesmo para classes fora do filtro ativo.|
|**Composition Evolution tem filtro proprio de Asset Class/Ticker, independente dos filtros globais da pagina (jul/2026, revisado jul/2026)**|Decisao original: o card ignorava os filtros globais e so tinha um toggle visual local de classe. Ajuste posterior: o card ganhou seu proprio par de filtros dropdown (`FilterChip`, mesmo componente do filtro global), incluindo Ticker — que agora restringem `compFilteredTransactions` na origem (enviado como `allTransactions`), nao so a renderizacao. Mantem a independencia do filtro global (o usuario nao perde a visao macro ao filtrar o TWR para outra finalidade), mas com UI/semantica consistente com o resto da pagina.|
|**Eixo X do Composition Evolution usa `computeXAxis` (calendario), nao mais as datas reais de transacao (jul/2026, ajuste)**|Ticks nas datas reais de transacao deixavam o espacamento visualmente desigual quando as transacoes nao eram uniformemente distribuidas no tempo. `computeXAxis` (mesma funcao do grafico de TWR) foi generalizada para aceitar os periodos "2Y" (ticks trimestrais) e "All" (tratado como "MAX"), e o card passou a usa-la — ticks sempre em fronteiras de calendario, consistentes com o grafico principal.|
|**`BRA Fixed Income` excluida de `COMPOSITION_CLASSES` (jul/2026)**|Mesma limitacao estrutural do grafico de TWR: Tesouro/CDs nao tem preco de mercado disponivel (ver "BRA Fixed Income" nas Constraints) e nao ha fallback flat razoavel para uma serie historica de composicao. `COMPOSITION_CLASSES = INCLUDED_CLASSES - BRA Fixed Income`.|
|**`computeBankBondsValueAt(transactions, asOfISO)` generalizado a partir do accrual hardcoded em `Date.now()` (jul/2026)**|`positionRows` ja calculava o valor accrued de Bank Bonds mas hardcoded pra "hoje" (`Date.now()`). Composition Evolution precisa do mesmo calculo em N datas historicas do range selecionado. Extrair um helper puro parametrizado por data evita duplicar a logica de accrual entre os dois usos.|
|**Cache bump v12→v13 (jul/2026, Composition Evolution)**|Campo novo `composition` na resposta e mudanca de shape — cache antigo nao teria o campo, quebrando o card silenciosamente sem o bump.|
|**Cache bump v13→v14 (jul/2026, bugfix performance Composition Evolution)**|`composition.classValues` (agregado por classe) trocado por `tickerValues`+`tickerClass` (por ticker), pra permitir filtro de Asset Class/Ticker do card 100% client-side (sem refetch a cada toggle, que levava 1-2s). Mudanca de shape exige bump.|
|**`ScrollHintTable` duplicado module-level em 5 arquivos (jul/2026)**|Mesma convencao ja adotada no projeto para componentes pequenos (`TickerFilterPopover`, `FilterMultiSelect`, `cardHeaderStyle`, `CardTitle`) — sem shared module entre arquivos `src/` por design.|
|**Fade de borda sempre visivel via `ResizeObserver`, independente do dismiss do pill (jul/2026)**|Sinaliza overflow real de conteudo (fato objetivo do DOM), diferente do pill educativo que so precisa aparecer uma vez. Acoplar os dois ao mesmo flag esconderia a pista visual permanentemente apos o primeiro dismiss, mesmo em tabelas novas que o usuario nunca viu.|
|**Flag `scrollHintSeen` global no localStorage, sem escopo por usuario/conta (jul/2026)**|E uma dica de UI generica ("da pra arrastar"), nao um dado de conta — nao precisa do padrao de scoping por email/senha usado em `alertLog`/`alertLogKey`. Uma vez o usuario aprende o gesto, nao precisa reaprender por tabela ou por conta.|
|**Animacao do pill "Swipe" via `setInterval` + `transition` inline, sem `@keyframes` novo (jul/2026)**|Projeto e inline-styles-only (sem CSS files/Tailwind) — `@keyframes` exigiria injetar um `<style>` tag ou CSS-in-JS novo. Oscilacao de `translateX` via state + `setInterval` (3 ciclos ~700ms) reusa o mesmo padrao de transicoes inline ja usado no resto do app.|
|**`leftFadeOffset` usa `TICKER_COL_WIDTH` (92px) no `ScrollHintTable` (jul/2026)**|Varias tabelas tem coluna `Ticker` com `position: sticky` cobrindo a borda esquerda — sem o offset, o fade esquerdo ficaria renderizado atras da coluna sticky e invisivel.|
|**Todo caminho que resulta em `date = exDate` por falta de pay-date deve setar `payDateUncertain: true`, nunca fallback silencioso (jul/2026, merge `d0054d4`, caso TSM)**|Requisito nao-negociavel do usuario apos o bug do TSM (dividendo pago em 09/jul/2026 mas exibido como 11/jun/2026, a ex-date, sem nenhum aviso). O fix nao troca a logica de fallback existente (`date = payDate \|\| exDate` continua) — adiciona um segundo lookup via Finnhub e, quando mesmo assim nao ha pay-date confirmado, marca o evento com `payDateUncertain: true` em vez de deixa-lo indistinguivel de um evento com data confirmada. Verificado linha a linha pelo feature-auditor para garantir zero gaps nesse contrato.|
|**Cache de pay-date via Finnhub em chave Redis separada da do Polygon (jul/2026, merge `d0054d4`)**|`dividends:paydates:finnhub:v1:{TICKER}` (TTL 7 dias) fica isolado de `dividends:paydates:v1:{TICKER}` (Polygon) porque sao fontes de dados diferentes com taxas de erro/cobertura diferentes — misturar as duas na mesma chave impediria invalidar/diagnosticar uma fonte sem afetar a outra.|
|**Concorrencia otimista nos PUTs de holdings/transactions via `expectedSavedAt` (jul/2026, hardening batch)**|Os PUTs sobrescreviam o blob inteiro sem checagem — com o app usado em iPhone + desktop, duas sessoes abertas podiam se clobberar silenciosamente (perda de historico). O cliente agora envia `expectedSavedAt` (o `savedAt` que leu por ultimo); o servidor responde `409` se outro device salvou no meio. Cliente NAO atualiza o marker no 409 (saves seguintes continuam falhando ate reload) — atualizar automaticamente derrotaria a protecao no proximo save. Campo opcional: cliente antigo que omite mantem o comportamento antigo.|
|**Cache global de quotes 60s no Redis + batch `?tickers=` em `api/price.js` (jul/2026, hardening batch)**|Refresh All fazia 1 request serverless + 1 chamada Finnhub por holding. Agora: cache Redis GLOBAL por ticker (quotes sao dado publico — um usuario esquenta o cache do outro) e endpoint batch que resolve ate 60 tickers numa invocacao (concorrencia 4, FX USD/BRL prefetchado uma vez pros tickers B3). Cliente usa 2 chamadas batch (grupo quoteOnly + grupo full) com fallback pro loop legado de 3-em-3 se o batch falhar (ex: durante um deploy com server antigo).|
|**Parser Fidelity/CSV extraido para `src/lib/parsing.js` (jul/2026, hardening batch)**|O parser teve ~8 rodadas de bugfix (cada uma corrupcao silenciosa de dado financeiro) e vivia intestavel dentro de `Transactions.jsx`. Movido para modulo puro (sem React/DOM) importado pelo componente; `test/fidelity-parser.test.mjs` (25 casos) codifica cada bug historico como regressao. Excecao consciente a convencao "sem shared module entre arquivos src/": vale para componentes de UI, nao para logica pura que precisa rodar em Node.|
|**Rate limit de senha por IP + comparacao constant-time (jul/2026, hardening batch)**|`x-app-password` era comparada com `!==` (timing attack teorico) e sem limite de tentativas (brute-force livre). Agora `constantTimeEqual` (movido de `ingest-fidelity.js` para `lib/auth.js`) + contador Redis por IP (10 falhas / 15 min → 429). Fail-open: Redis indisponivel nao bloqueia login.|
|**Remocao de usuario deleta TODAS as chaves do prefixo via SCAN (jul/2026, hardening batch)**|`DELETE /api/users` apagava so `:holdings`, deixando `:transactions`, caches e snapshots orfaos no Redis — retencao indevida + re-convite herdava historico antigo. Agora SCAN `portfolio:email:<hash>:*` + DEL de tudo.|
|**CI no GitHub Actions com `npm install`, nao `npm ci` (jul/2026, hardening batch)**|`package-lock.json` esta no `.gitignore` por decisao do projeto — `npm ci` exige lockfile. O workflow roda build + todos os `test/*.test.mjs` em cada push; e o unico check automatico possivel no constraint iPhone-only (resultado visivel no GitHub mobile).|
|**Snapshot mensal de Net Worth TOTAL em vez de reconstruir historico de Cash/Tesouro (jul/2026, analytics batch)**|Cash, Unallocated e BRA Fixed Income nao tem serie de preco historica — o grafico de TWR os exclui por necessidade. Em vez de procurar API, o app grava 1 snapshot/mes do `totalValue` live (rota `?resource=networth-history`, mesmo arquivo pelo teto de 12 functions). O valor do mes = net worth no ultimo load do app naquele mes. Historico acumula organicamente; meses anteriores ao deploy nao existem (mesma filosofia do PR #112).|
|**Analytics (XIRR/vol/Sharpe/beta/drawdown/heatmap/invested) 100% client-side em `src/lib/analytics.js` (jul/2026, analytics batch)**|Tudo deriva da serie diaria que `POST /api/perf-history` ja retorna + do log de transactions — zero fetch novo, zero endpoint novo, e o modulo puro roda em Node (`test/analytics.test.mjs`, 18 casos). Metricas calculadas SINCE INCEPTION, desacopladas do seletor de periodo do grafico — escopos mistos confundem a leitura.|
|**XIRR/Invested: cashflows BRL convertidos pela taxa FX ATUAL do ticker, nao a historica (jul/2026, analytics batch)**|O cliente nao tem serie historica de FX (so o backend tem, no perf-history). Aproximacao consciente: usa `priceMap[ticker].fxRate` (live); transacoes BRL sem taxa disponivel sao puladas e contadas no rodape do card ("N BRL transactions skipped"). Precisao suficiente pro proposito (ordem de grandeza do gap TWR vs XIRR), documentada na UI.|
|**Treemap de holdings lazy-loaded (`src/TreemapCard.jsx`) pra manter recharts fora do bundle principal (jul/2026, analytics batch)**|A tab Holdings (App.jsx, chunk principal) nao usa recharts em nenhum outro lugar — os donuts sao SVG custom. Importar `<Treemap>` direto no App.jsx puxaria ~370KB de recharts pro chunk inicial. `React.lazy` + `Suspense` (mesmo padrao das tabs) isola o componente num chunk proprio (~24KB) que so carrega ao abrir o card "Portfolio Map".|
|**Filtros dos cards de analytics: classe/ticker via chips globais da pagina, periodo por card (jul/2026, follow-up)**|Os cards Risk/Monthly/Invested derivam TUDO de `rawData`, que ja nasce de `filteredTransactions` (os chips globais de Asset Class/Ticker) — dar a cada card seu proprio filtro de classe/ticker exigiria um POST /api/perf-history por card por combinacao. So o **periodo** e per-card (`ANALYTICS_PERIODS` = 6M/YTD/1Y/5Y/MAX, helper `sliceByPeriod` + `PeriodPills`), computado client-side por slice da serie. **XIRR permanece since-inception** independente da janela — money-weighted em janela parcial exigiria um cashflow sintetico de abertura e viraria outra metrica (rotulado "Since Inception" no KPI).|
|**Cache de sessao module-level para POSTs de Performance/Dividends (jul/2026, follow-up de performance)**|Trocar de tab desmonta o componente lazy (conditional render por `activeView`) — cada revisita refazia POST /api/perf-history (x2) e /api/dividends e re-exibia o spinner. Fix: `Map` em escopo de modulo (sobrevive a remounts, morre no reload) keyed por hash FNV do payload — mudanca em transactions muda a chave, entao hit stale e impossivel dentro da sessao. Revisita de tab agora e instantanea e com zero rede.|
|**Warmup de caches + preload de chunks no load do app (jul/2026, follow-up de performance)**|`warmUpTabCaches` (App.jsx, once-per-session, 3s apos o load inicial pra nao competir com os quotes): faz `import()` dos chunks lazy (Performance/Dividends/Events) e dispara fire-and-forget os MESMOS bodies de POST que as tabs enviam no mount — o Redis do servidor (candles, dividends, composition) ja esta quente na primeira visita. Os dois POSTs de perf-history rodam em sequencia de proposito: o primeiro aquece o cache de candles compartilhado, evitando fetches externos duplicados enquanto ambos estao frios.|
|**Indicador de versao no header — v1: `VERCEL_GIT_COMMIT_SHA` (jul/2026), substituido no v2 (mesmo dia)**|Primeira tentativa: label `commit · data-do-build` via `VERCEL_GIT_COMMIT_SHA` injetado pelo Vite, zero manutencao manual. Substituido a pedido do usuario por semver legivel (`v0.0.0`) — ver entrada abaixo.|
|**Indicador de versao no header — v2: semver `v0.0.0` a partir de `package.json`, bump manual obrigatorio (jul/2026)**|Apos um push direto no `main` "nao rolar" o deploy (causa nao diagnosticada; resolvido abrindo e mergeando um PR pela UI do GitHub), o header ganhou um numero de versao legivel — formato `v0.0.0` (semver), nao hash de commit. Fonte: `define: { __APP_VERSION__ }` em `vite.config.js`, lendo `"version"` de `package.json` em build-time (`readFileSync` + `JSON.parse`, sem dependencia nova). **Trade-off consciente:** ao contrario do hash de commit (automatico, impossivel esquecer), o semver exige bump manual do `package.json` antes de cada merge — documentado como passo obrigatorio no Deploy Pattern do CLAUDE.md. Se uma session esquecer de bumpar, o numero no header fica desatualizado silenciosamente (nenhum erro de build) — mitigar revisando o Deploy Pattern a cada sessao, nao com automacao (bump automatico por commit seria ilegivel/nao-semantico).|
|**Filtro de asset class do Portfolio Map: dropdown unico em vez de chips (jul/2026, ajuste de UX)**|Primeira versao do treemap usava um chip por classe (linha horizontal, uma por classe presente). Trocado para um unico dropdown multi-select (`ClassFilterDropdown`, mesmo padrao visual/interacao do `FilterMultiSelect` de `Dividends.jsx` — trigger + popover com checkboxes + Clear — duplicado localmente por convencao). Motivo: portfolios com muitas classes deixavam a linha de chips longa/quebrando linha; um dropdown fica compacto independente do numero de classes.|
|**Heartbeat de sync SimpleFin usa `id` estavel, removido explicitamente ao voltar a saude (jul/2026, Fase 3, commit `fbc9a15`)**|Diferente dos demais tipos de alerta (id embute a data, "some" sozinho quando o dia muda), o heartbeat representa um ESTADO continuo ("sync com problema"), nao um evento pontual — precisa de UM alerta persistente enquanto a condicao existir. `id` fixo (`simplefin_heartbeat`) evita duplicar entradas por dia; quando o sync volta a ficar saudavel nao ha "novo id" que substitua o antigo, entao o codigo remove explicitamente via `filter(a => a.id !== HEARTBEAT_ID)`.|
|**`api/ingest-fidelity.js` + `docs/plans/scraper/` deletados na Fase 3 (jul/2026, commit `fbc9a15`)**|Scraper Playwright/TOTP nunca foi ativado em producao (sem `INGEST_TOKEN` setado) — superado pelo SimpleFin Bridge desde a Fase 1. Deletar libera 1 slot de Serverless Function (11/12 no limite do Vercel Hobby) para features futuras. `constantTimeEqual` (usado pelo endpoint deletado) ja vivia em `lib/auth.js` desde o hardening batch — nada ficou orfao.|
|**Auto-apply de Balance Updates (Cash/Bank Bonds) via SimpleFin, sem Approve/Dismiss manual (jul/2026, commit `62161f1`)**|Decisao explicita do usuario: abrir mao da revisao manual especificamente para esses dois updates — Trades e Income do card "Fidelity Import" continuam manuais. Reduz friccao de um fluxo que na pratica sempre era aprovado sem edicao.|
|**Chave composta `id:proposed` (nao so `id`) em `appliedBalanceIdsRef` (jul/2026, commit `62161f1`)**|O `id` de um balance candidate e deterministico por conta+tipo e nunca muda entre syncs — usar so `id` como guard de double-apply travaria o candidate permanentemente apos a primeira aplicacao, descartando atualizacoes reais de saldo em syncs seguintes. A chave composta com o valor proposto permite reaplicar quando o saldo muda e ainda bloqueia reprocessamento do mesmo valor numa janela de corrida.|
|**Cash travado para admin independente da saude do sync SimpleFin (jul/2026, commit `62161f1`)**|Decisao consciente do usuario: sem destrava condicional automatica quando o sync falha ou fica stale — simplicidade sobre resiliencia. Se o sync quebrar, a correcao do valor exige intervencao fora do app. O heartbeat de Alerts so notifica sobre o problema, nao desbloqueia o campo.|
|**`valueLocked` em `ManualHoldingRow` gated por admin, nao global (jul/2026, commit `62161f1`)**|Usuario nao-admin (sem SimpleFin conectado) nunca tem Cash travado — travar globalmente removeria a unica forma dele manter o proprio saldo de Cash atualizado.|
|**EFT Received excluido silenciosamente so no sentido "Received", nao "Sent" (jul/2026, sha `7a11f40`)**|Um EFT enviado pode ser uma saida real de capital que vale rastrear; um EFT recebido ja e capturado pelo balance update automatico de Cash — excluir so o lado redundante evita esconder um evento potencialmente relevante.|
|**`src/lib/bankBonds.js` como fonte unica de verdade do replay Bank Bonds (jul/2026, sha `400568e`)**|`computeBankBondsPrincipal` (App.jsx) e `computeBankBondsValueAt` (Performance.jsx) eram implementacoes independentes do mesmo calculo, uma ticker-agnostica e outra agrupada por CUSIP — a divergencia entre as duas gerava os 4 numeros diferentes que o usuario via para o mesmo holding. Consolidar num modulo `src/lib/` compartilhado por ambos os arquivos elimina a possibilidade estrutural de re-divergirem.|
|**Sem Current Value (Bank Bonds) => Current Value = Total Cost, gain/loss zero (jul/2026, sha `400568e`)**|Decisao explicita do usuario: quando `marketValueOverride` do SimpleFin nao esta disponivel, mostrar um numero neutro (sem juros projetados) e mais honesto do que reintroduzir a projecao sintetica de juros que causava a divergencia original no card Position Performance.|
|**Resolucao de ticker de redemption via `descKey` (issuer+coupon%+maturity), so para bonds com CSV importado (jul/2026, sha `400568e`)**|SimpleFin nao traz CUSIP nas redemptions — so a `description`. Comparar essa description contra `couponRate`/`maturityDate`/`shortName` (extraidos do CSV Fidelity via `extractBondMeta`, ja usado por `Transactions.jsx`) e o unico sinal disponivel para religar a venda a compra certa. Bonds sem esses metadados (inseridos manualmente) ficam sem match — aceito, degrada sem quebrar, mesmo padrao do restante do sistema Bank Bonds.|
|**`applyFidelityBalanceUpdate` auto-cria `bank-bonds-aggregate` em vez de descartar o update (jul/2026, sha `fe72fbe`)**|Descartar silenciosamente (toast invisivel, sem usuario olhando) era pior que criar o holding com um valor incompleto (so `manualValue` do primeiro sync, sem transacoes reais ainda). Um holding com dado parcial e visivel/corrigivel; um update descartado em background e invisivel e nunca corrigido sozinho.|
|**`derivedFromTransactions: false` protege o holding auto-criado de ser zerado ate a primeira transacao real (jul/2026, sha `fe72fbe`)**|`applyBankBondsHolding` roda em todo load/refresh e recalcularia `manualValue` como 0 (sem transacoes Bank Bonds ainda) se nao houvesse guard — apagando o valor recem-trazido do SimpleFin. Checagem estrita (`=== false`, nao truthy) preserva o comportamento de holdings antigas com o campo `undefined`.|
|**Janela de 44 dias do sync (`SIMPLEFIN_WINDOW_DAYS`) mantida sem aumento (jul/2026, sha `fe72fbe`)**|Aumentar a janela buscaria eventos mais antigos (interest/redemption), mas custa mais chamadas a Bridge do SimpleFin, com risco de acionar advisory de cap de uso. Decisao explicita do usuario: documentar como limitacao conhecida em vez de mexer.|
|**Staging append-only de Fidelity Trades vira substituivel para linhas derivadas do proprio SimpleFin (set/2026, v1.19.6)**|`mergeStagedTrades` so substitui linhas `source: "simplefin"` cujo id aparece no payload atual OU com prefixo sintetico (`sfbond-buy:`/`sfstock-delta:`) — linhas fora da janela de sync ou sem id (legado) continuam preservadas e so podadas contra o live. Evita reintroduzir o bug append-only da v1.19.5 (staging nunca reflete re-derivacoes corrigidas) sem abrir mao de nao apagar staging que o sync atual nao consegue re-gerar.|
|**Matching semantico de trades usa janela de +-3 dias em vez de data exata (set/2026, v1.19.6)**|O `date` do SimpleFin pode ser data de liquidacao, nao a data do trade do CSV Fidelity — divergencia tipica de 1-3 dias corridos. Risco aceito: duas compras distintas do mesmo ticker com total identico em centavos dentro da janela colapsam; nao observado em producao.|
|**`lib/bond-meta.js` na raiz do repo, nao `src/lib/` (jul/2026, sha `747fcc2`)**|`extractBondMeta`/`buildKnownBondsByDescKey` precisam rodar tanto no client (`src/Transactions.jsx`) quanto em `api/fidelity-pending.js` (serverless). `src/lib/` e importado hoje so por componentes React; um modulo puro compartilhado entre client e servidor vive em `lib/` (mesmo padrao ja usado por `lib/simplefin-map.js`). `src/lib/parsing.js` mantem `extractBondMeta` como re-export para zero mudanca de contrato nos callers existentes.|
|**Resolucao automatica de ticker de INTEREST so em match unico (1 holding bate + 1 CUSIP conhecido), nunca por aproximacao (jul/2026, sha `747fcc2`)**|0 ou 2+ matches deixam o ticker como o issuer bruto (status quo, nunca pior que antes) em vez de arriscar um match errado — mesma filosofia conservadora ja usada pela resolucao de redemption via `descKey` (sha `400568e`). Um match errado silencioso seria pior que nenhuma resolucao.|
|**Dropdown de CUSIPs conhecidos (nao texto livre) no card Fidelity Income para corrigir ticker de interest (jul/2026, sha `747fcc2`)**|Texto livre permite erro de digitacao que criaria um ticker novo inexistente em vez de vincular a posicao real. Dropdown restringe a escolha aos CUSIPs de Bank Bonds ja cadastrados pelo usuario.|
|**Checagens de formato de ticker (regex de CUSIP) espalhadas pelo codigo sao um risco sistemico ao trocar o esquema de identidade (jul/2026, sha `8b05eed`, v1.12.0)**|Rodada 1 da auditoria passou build + testes mas o auditor pegou 2 bugs de perda silenciosa de dado: os guards de REDEMPTION/INTEREST em `src/lib/parsing.js` exigiam `CUSIP_RX` (9 chars) no ticker recuperado via `knownBondsByDescKey`, descartando silenciosamente tickers sinteticos (11 chars) — juros nunca contabilizados, posicao nunca zerada no vencimento. Build/testes nao pegam esse tipo de drop porque o codigo e sintaticamente valido, so o dado errado desaparece. **Ao introduzir um novo esquema de ID, procurar TODAS as validacoes que assumem o formato antigo (grep por `CUSIP_RX` / `[A-Z0-9]{9}`)** antes de considerar a feature completa — nao basta o caminho feliz (criacao do ID) funcionar, os consumidores downstream (guards, filtros, alertas) tambem assumem o formato antigo em pontos nao obvios.|
|**`bondMarketValues` (por bond) e a fonte de verdade de current value para Holdings E Position Performance; `marketValueOverride` vira so referencia/back-compat (ago/2026, merge `916084c`, v1.16.4)**|O refactor da v1.8.0 criou `src/lib/bankBonds.js` "para os dois consumidores compartilharem uma fonte de verdade", mas so migrou o Performance — Holdings ficou usando o flat sum `marketValueOverride`, que omite bonds ausentes do snapshot do SimpleFin sem fallback pelo custo. Consolidar em `bondMarketValues`/`computeBankBondsMarketValue` elimina a segunda fonte divergente sem perder nenhuma posicao aberta.|
|**`applyBankBondsHolding`/`BANK_BONDS_ID` movidos de `App.jsx` para `src/lib/bankBonds.js` (ago/2026, v1.16.4)**|Um import nao utilizado (`computeBankBondsMarketValue` em `App.jsx`) era o sinal de que o refactor da v1.8.0 tinha ficado pela metade. Extrair a funcao como export puro e testavel evita que o Holdings volte a divergir do Performance no futuro.|
|**`api/price.js` nao retorna mais `assetClass` derivado de industry/sector; campo renomeado `industryLabel` (ago/2026, merge `89e3055`, v1.16.6)**|`holding.assetClass` de holdings `type: "auto"` era sobrescrito a cada refresh de preco pelo industry/sector do Finnhub/brapi, ignorando a classe de fato registrada nas transactions (ex: DELL classificada `Alternative` pelo usuario aparecia como "Stocks"). Remover o campo do contrato do endpoint elimina a fonte do bug na raiz, em vez de so mudar quem consome — nenhum callsite do frontend ficou orfao (nenhum outro arquivo lia `assetClass` de `api/price.js`).|
|**Precedencia de `assetClass` para holdings `type: "auto"`: override manual > transaction mais recente > `inferAssetClass()` > valor ja salvo > "Uncategorized" (ago/2026, v1.16.6)**|A classe de um ticker pode mudar de fonte de verdade ao longo do tempo (usuario reclassifica, `inferAssetClass()` evolui) — a ordem prioriza sempre a decisao mais recente e mais especifica do usuario, com heuristica generica so como fallback e o valor ja salvo como ultimo recurso pra nunca fazer downgrade silencioso quando nada mais resolve. Roda nos mesmos 3 sync points de `applyTxQty` (load, Refresh All, `handleTransactionsChange`), funcionando como scrub automatico sem precisar de migracao manual.|
|**Badge de "classe mista" em vez de escolher silenciosamente uma das classes historicas (ago/2026, v1.16.6)**|Quando as transactions de um ticker tem `assetClass` divergente entre si (reclassificacao ao longo do tempo), usar so a mais recente sem sinalizar esconderia a divergencia do usuario. `holding.assetClassMixed = true` + badge de aviso no `HoldingRow` deixa visivel que houve reclassificacao, mesma filosofia de "nunca resolver por aproximacao silenciosa" ja aplicada em outros pontos do app (ex: resolucao de ticker de Bank Bonds).|
|**`computeNetQty(transactions, beforeDate)` compara contra o net qty "assentado" ANTES do `balance-date`, nao contra o total ao vivo (ago/2026, merge `de5338f`, v1.16.7)**|O snapshot de holdings do SimpleFin pode carimbar o `balance-date` no dia certo mas ainda nao refletir compras lançadas nesse mesmo dia — comparar `shares` do snapshot contra o net qty TOTAL (incluindo compras do proprio dia) gerava uma venda fantasma com qty identica a compra real. Filtro `date < beforeDate` estritamente menor trata transacoes do proprio dia do snapshot como "ainda nao assentadas", eliminando o falso-positivo sem reverter nenhum sinal de delta (que sempre esteve correto).|
|**Skip silencioso (nao `unmapped`) quando `sharesNew` bate com o net qty "settled" (ago/2026, v1.16.7)**|Diferente de um caso ambiguo (que deveria ir pra `unmapped` para revisao humana), o caso "snapshot ainda nao alcançou o log" nao tem nada acionavel a mostrar — a compra ja esta no log do usuario, aprovar de novo criaria duplicata. `unmapped` fica reservado pra casos que realmente precisam de decisao humana.|
|**`VALUE_TARGET_CLASSES` exceciona so BRA Fixed Income e Bank Bonds do filtro de candidatos do Rebalance (set/2026, merge `c20d94c`, v1.17.0)**|O filtro que excluia todo holding `manualMode === "value"` ("no integer shares to buy") removia justamente as duas classes value-only mais relevantes pro usuario. Uma excecao nomeada e explicita (em vez de remover o filtro inteiro) preserva a exclusao para Real Estate/Alternative/etc., que continuam sem sugestao acionavel.|
|**Sugestao de valor em dolar para BRA Fixed Income/Bank Bonds, sem banda nem arredondamento (set/2026, v1.17.0)**|Essas classes nao tem preco por share — nao ha como calcular `deltaShares`. `deltaDollars = min(PER_ASSET_TARGET, gap, remainingCash)` da um numero acionavel (quanto aportar) sem fingir precisao de shares que nao existem. Candidatos BRA Fixed Income sao pulados enquanto `usdBrlRate` ainda nao carregou, senao `holdingValue()` retorna 0 e infla o gap artificialmente.|
|**`PER_ASSET_CAP` virou `PER_ASSET_TARGET` com banda [900, 1100] em vez de teto rigido em $1.000 (set/2026, v1.17.0)**|Pedido explicito do usuario: a sugestao deve mirar ~$1.000 em shares inteiras, nao truncar sempre por baixo. `pickShareQty(price, resourceLimit)` escolhe o inteiro mais proximo de $1.000 dentro da banda quando possivel; cai no comportamento antigo (maior qty sem overshoot) quando `resourceLimit < 900`, e no "mais proximo por baixo" quando a banda e inatingivel com qualquer inteiro. `gap`/`remainingCash` continuam tetos rigidos — so o alvo de $1.000 deixou de ser um teto.|
|**Hash FNV-1a sobre payload normalizado (`{ transactions, bondIncome, day }` reconstruido em ordem fixa) em vez de hashear o objeto como recebido (set/2026, `src/lib/dividendsCache.js`, v1.18.0)**|`Dividends.jsx` e `Performance.jsx` ja hasheavam essencialmente o mesmo dado mas com formatos de objeto diferentes (`{txs, bi, day}` vs `{txs, bondIncome, day}`) — mesmo conteudo, chaves de cache diferentes, cache nunca compartilhavel entre os dois. Normalizar a forma do payload dentro do proprio helper (independente da ordem/nome das variaveis no call site) e o unico jeito de garantir que os 3 call sites (+ o warm-up) colidam no mesmo hash para o mesmo dado.|
|**`api/dividends.js` grava cache Redis mesmo quando parcial (`PARTIAL_CACHE_TTL_SECONDS = 300`) em vez de exigir `allWarm` (set/2026, v1.18.0)**|O throttle `MAX_FRESH_PAYDATE_FETCHES = 5` (protecao contra rate-limit do Polygon free tier) combinado com TTL de pay-date de 7 dias fazia portfolios com muitos tickers pagadores NUNCA atingir `allWarm` em cache frio — toda request refazia o pipeline inteiro (Yahoo + Polygon + Finnhub), o oposto do proposito de um cache. TTL curto (5 min) para o caso parcial ainda da ganho real (protege contra cliques repetidos/re-render em rajada) sem arriscar servir dado desatualizado por muito tempo.|
|**Render otimista (`cached` na hora, `fresh` sempre em background) nos 3 call sites de dividendos, erro so aparece quando nao ha `cached` (set/2026, v1.18.0)**|Um cache local que so serve pra "as vezes acertar" nao resolve o problema de UX se o usuario ainda ve o spinner na maioria das visitas. Aplicar o cache imediatamente e revalidar sempre em paralelo (stale-while-revalidate no cliente) elimina o "Loading..." em toda visita subsequente na mesma sessao; nunca sobrescrever um dado bom em tela por um erro de rede transitorio evita regressao de UX percebida.|
|**`EXCLUDE_CORE_SWEEP_RX` ancorado em `^` (set/2026, v1.19.0)**|Sem ancora, "REDEMPTION" solto casaria tambem com `REDEMPTION PAYOUT` de bond/CD (ja resolvido desde a v1.8.0) — excluiria silenciosamente um evento real de portfolio junto com o cash sweep que de fato deveria ser descartado.|
|**ADR custody fee (`FEE CHARGED`) reusa `kind: "tax"` do `bondIncome`, sem `kind` novo (set/2026, v1.19.0)**|Economicamente identico ao foreign tax withheld ja tratado desde `1cde08f` (jul/2026) — `api/dividends.js` ja aplica o sinal negativo pra esse `kind`. Reusar o slot evita mudanca de contrato em `api/dividends.js`/`src/Dividends.jsx`.|
|**`side` de um trade sempre derivado da `description`, nunca do sinal do `amount` (set/2026, v1.19.0)**|Trades reais confirmaram que o `amount` do SimpleFin vem POSITIVO em compras, contrariando a premissa documentada na Fase 0 (`docs/plans/simplefin-fidelity-feed.md`) de que "negativo = saida". Continua valido na v1.20.0.|
|**Reconciliacao de trade via delta do snapshot de holdings (Camada 2) antes de confiar em qty/price do feed (Camada 1) (set/2026, v1.19.0) — Camada 1 REMOVIDA na v1.20.0**|A existencia de qty/price estruturados no payload do SimpleFin nunca foi confirmada em producao; a Camada 1 especulativa foi removida na v1.20.0 por nao ter uso real e por simplificar o codigo — se a Fidelity comecar a mandar esses campos, reavaliar entao. Camada 2 (cruzar delta de holdings contra o `amount` real) continua sendo o caminho para ticker com um unico trade nao resolvido na janela.|
|**Rateio de qty proporcional a `\|amount\|` para N>=2 trades do mesmo ticker no periodo (set/2026, v1.19.0) — REMOVIDO na v1.20.0**|Decisao revertida por pedido do usuario: nada de estimativa por diferenca de cotas. O rateio era a forma de spread mais plausivel sem dado granular, mas ainda assim uma estimativa aprovada silenciosamente como "dado exato" — ver decisao substituta abaixo e a licao aprendida sobre estimativas virando dado live.|
|**Trade reconciliado suprime seu candidato de `stockPositionDeltas` via `consumedTickers` (set/2026, v1.19.0) — MOOT na v1.20.0**|`dupKey` do servidor (`ticker\|side\|qty\|date`) nao pega a duplicata porque o trade reconciliado tem a data REAL e o delta que o originou tem a data do SNAPSHOT. Mecanismo desativado junto com a remocao de `stockPositionDeltas` — sem candidato de delta, nao ha nada pra suprimir.|
|**Trade ja presente em `liveTransactions` e pulado por inteiro via `tradesHandledElsewhere`, nunca regenerado como `unmapped` (set/2026, v1.19.0)**|Sem esse guard, aprovar um trade reconciliado faria `knownQty` alcancar o snapshot e o delta desaparecer, mas a linha original `YOU BOUGHT`/`YOU SOLD` do feed voltaria a cair em `unmapped` a cada sync seguinte, pra sempre. Continua valido na v1.20.0.|
|**`rawFields` anexado a todo `unmapped` que sobra da reconciliacao de trades (set/2026, v1.19.0) — estendido para TODA linha de trade na v1.20.0**|Substitui a custo quase zero o `?resource=probe` removido na limpeza da Fase 3 — torna falsificavel a hipotese de que o feed algum dia manda qty/price estruturados, a cada sync real, em vez de permanecer suposicao permanente e nao verificada. Na v1.20.0, `rawFields` passou a acompanhar toda linha (nao so as residuais) porque a Camada 1 foi removida do codigo mas a pergunta "o feed manda qty/price?" continua em aberto — o diagnostico precisa cobrir tambem as linhas resolvidas.|
|**Estimativa por diferenca de cotas (`stockPositionDeltas`) removida — so dado factual do SimpleFin/CSV daqui pra frente (set/2026, main `0b11ab1`, v1.20.0)**|Decisao explicita do usuario apos o bug recorrente de agosto (compras aprovadas a partir de um candidato de delta nunca eram reconhecidas pelo sync seguinte, porque nem o id sintetico nem o matcher semantico as identificavam como ja resolvidas). Uma estimativa aprovada vira "dado live" com identidade propria e depois deixa de casar com o dado factual que chega depois — o risco supera o beneficio de detectar automaticamente posicoes novas sem linha de trade no feed. Consequencia aceita: essas posicoes passam a exigir CSV/lancamento manual.|
|**`reconcileTrades` para de fazer rateio proporcional: 2+ trades nao resolvidos do mesmo ticker vao inteiros para Unmapped (set/2026, v1.20.0)**|Substitui o rateio por `\|amount\|` (v1.19.0, tambem uma estimativa). Ticker com um unico trade nao resolvido continua pelo caminho exato (`qty` = cotas do snapshot menos qty ja conhecida, sem estimativa nenhuma); ticker com 2+ nao tem como resolver exato sem inventar numero, entao vai pra revisao humana (CSV ou lancamento manual) em vez de aproximar.|
|**`isAlreadyCoveredByLiveRecord` exige MESMO side, nao so mesmo ticker+data (set/2026, v1.20.0)**|Achado do auditor na rodada 1: sem exigir o mesmo lado, uma venda manual (`sell`) no live já cobria/suprimia silenciosamente uma compra (`buy`) do feed que nunca tinha sido registrada — perda silenciosa de dado, pior que o bug original. A regra correta e: pular um trade do feed so quando ja existe um trade live do MESMO ticker e MESMO lado, com data >= a do feed e `simplefinId` vazio ou `sfstock-delta:` (indicando CSV/manual/estimativa legada).|
|**`HeaderPopover` da tab Transactions renderizado via `createPortal` em `document.body`, nao inline na arvore (set/2026, v1.20.1)**|`position: fixed` dentro de um ancestral com `overflow: auto` (`ScrollHintTable`) e clipado no iOS Safari — o ancestral com overflow cria um novo containing block que trunca o fixed. Portal escapa da arvore de overflow; largura/posicao recalculadas contra `window.innerWidth`/`innerHeight` no proprio componente, ja que o portal perde o posicionamento relativo automatico ao pai.|
|**`HeaderCell`/`SortBtn` viraram funcoes de render (`renderHeaderCell`/`renderSortBtn`) em vez de componentes declarados dentro do componente da tabela (set/2026, v1.20.1)**|Um componente React declarado dentro de outro componente e recriado (novo "tipo") a cada render do pai, forcando o React a desmontar/remontar a instancia — qualquer ref/anchor de DOM capturado nela (`e.currentTarget`) fica orfao no proximo render. Era a causa do popover fechar sozinho ao marcar um checkbox (o checkbox dispara um re-render do pai, que remonta o header, que zera o anchor do popover). Funcao de render simples nao remonta.|
|**Opcoes de filtro por coluna derivadas das transacoes filtradas pelas OUTRAS colunas, nao pela cascateada inteira (set/2026, v1.20.1)**|Se as opcoes de uma coluna dependessem do proprio filtro ja aplicado, marcar um checkbox faria as opcoes ainda nao selecionadas desaparecerem da lista antes do usuario poder desmarca-las. Derivar de `fullOptions` (lista completa, ignorando so o filtro da propria coluna) mantem todas as opcoes sempre visiveis e clicaveis, enquanto o resultado filtrado (linhas da tabela) continua respeitando a interseccao de todos os filtros.|
|**Todo overlay/modal novo usa padding com `env(safe-area-inset-*)` (sempre com fallback `0px`) nos 4 lados (set/2026, v1.20.2)**|Regra de projeto daqui pra frente. O bug reportado (`ImportModal` com header cortado sob o blur da Dynamic Island) veio de um overlay com `padding`/`marginTop` fixos em px, sem considerar os insets de safe-area do iOS Safari. `boxSizing: border-box` obrigatorio junto, senao o padding extra estoura a largura/altura calculada.|
|**Todo popover/dropdown flutuante usa `position: fixed` + clamp horizontal contra `window.innerWidth`, calculado via `getBoundingClientRect()` do trigger (set/2026, v1.20.2)**|`FilterMultiSelect` (`src/Dividends.jsx`) usava `position: absolute` sem clamp — cortava ou saia da tela perto das bordas em telas estreitas. Mesmo padrao ja adotado pelo `HeaderPopover` de Transactions (v1.20.1), agora estendido a outros popovers do app. Atencao: `position: fixed` quebra se houver ancestral com `transform`/`filter`/`backdrop-filter` (cria novo containing block) — nesses casos, portal (`createPortal` em `document.body`) e a saida, nao `fixed` isolado.|

-----

## 🌐 Estado Externo (precisa validação periódica)

- **Google App:** ✅ **Publicado** (saiu do modo Testing — confirmado em 21/mai/2026)
- **Env vars no Vercel:** ⚠️ **Verificação pendente.** Lista esperada: `APP_PASSWORD`, `FINNHUB_API_KEY`, `BRAPI_API_KEY`, `REDIS_URL`, `GOOGLE_CLIENT_ID`, `VITE_GOOGLE_CLIENT_ID`, `ALLOWED_EMAILS`, `ADMIN_EMAILS`, `VITE_ADMIN_EMAILS`, `POLYGON_API_KEY`.
- **Tab Events — Yahoo `events=earn` em producao:** ⚠️ **Nao validado.** Hosts externos estavam bloqueados no sandbox de implementacao. Comportamento esperado: Yahoo pode retornar apenas earnings passados dependendo do ticker/janela. Se confirmado, earnings futuros dependem exclusivamente de `FINNHUB_API_KEY`. Validar com um ticker de earnings proximo (ex: AAPL pre-earnings) apos o primeiro deploy.
- **Split Detection — reachability Yahoo/Polygon do `api/split-detect.js`:** ⚠️ **Nao validado.** Hosts externos estavam bloqueados no sandbox de implementacao (commit 4e66bd9). O endpoint busca splits historicos via Yahoo `chart?events=split` (primario) e Polygon `v3/reference/splits` (fallback). Validar a deteccao com um ticker que teve split recente apos o primeiro deploy.
- **Fix de safe-area em pop-ups/modais/dropdowns (v1.20.2) — validacao visual em iPhone real:** ⚠️ **Nao validado.** `ImportModal`, `confirmBulkDelete`, `AllocationCSVImportModal`, `alertModal`, painel de Alerts e `FilterMultiSelect` de Dividends implementados sem device de teste disponivel na sessao. Conferir apos o deploy: header do `ImportModal` visivel abaixo da Dynamic Island, e o popover do `FilterMultiSelect` nao cortando/saindo da tela perto das bordas.
- **Scroll Hint — validacao visual em iPhone real:** ⚠️ **Nao validado.** Feature 100% client-side (fade de borda + pill animado nas tabelas com scroll horizontal, commit `cfb5d3b`/merge `0e4f9b0`, jul/2026) implementada com build verde, mas o ambiente de dev nao tem acesso a browser/dispositivo pra conferir visualmente. Validar apos o rebuild automatico do Vercel: posicionamento do fade perto de colunas `Ticker` sticky, timing da animacao do pill "Swipe", e comportamento com `prefers-reduced-motion` ativado.
- **Bank Bonds — matching de redemption via `description` do SimpleFin (jul/2026, sha `400568e`):** ⚠️ **Nao validado.** A resolucao de ticker de bonds resgatados compara `descKey` (issuer+coupon%+maturity) contra a `description` que o feed SimpleFin retorna, assumindo que ela e igual (ou proxima o suficiente) a "Symbol Description" do CSV Fidelity para o mesmo bond. Nunca confirmado com um par real observado. **Validar apos o primeiro sync real pos-deploy:** Holdings "valor principal" (Total Cost em Bank Bonds) deve bater com Position Performance "Total Cost" na mesma linha, e "Market Value (SimpleFin)" deve bater com "Current Value".
- **Bank Bonds — matching de INTEREST via issuer + holdings do sync (jul/2026, sha `747fcc2`):** ⚠️ **Nao validado.** Mesma pendencia de fundo da linha acima, aplicada a resolucao de ticker de transacoes INTEREST: assume que o issuer da description de INTEREST bate (apos normalizacao) com a description do HOLDING correspondente no mesmo payload de sync. Validado apenas contra fixtures sinteticas em `test/simplefin-map.test.mjs`. **Validar apos o primeiro sync real pos-deploy:** conferir na tab Dividends/Bond Projections se pagamentos de interest aparecem vinculados ao CUSIP correto (nao ao nome do issuer) para bonds ja cadastrados; para bonds ainda sem CUSIP conhecido, conferir se o dropdown manual no card "Fidelity Income" aparece como esperado.
- **Cobertura Finnhub de pay-date para ADRs 20-F (caso TSM) — reachability nao validada em sandbox:** ⚠️ **Nao validado.** Fix mergeado em `d0054d4` (branch `claude/tsm-dividend-discrepancy-7nj5bs`, commit `69385e2`) adiciona lookup Finnhub `/stock/dividend` como segunda tentativa de pay-date quando o Polygon nao cobre um ticker. O sandbox de dev bloqueia `finnhub.io` por politica de rede (403/`connect_rejected` confirmado via proxy), entao a cobertura real da Finnhub para ADRs 20-F (ex: TSM) nao pode ser testada durante a implementacao. **Validar pos-deploy:** olhar `meta.payDatesResolvedViaFinnhub` numa resposta real de `POST /api/dividends` que inclua TSM. Se `payDateUncertain: true` persistir mesmo apos o deploy, significa que nem Polygon nem Finnhub cobrem esse ADR — o badge "EX-DATE" na UI e o comportamento esperado, nao um bug.
- **Admin atual:** `pnetto@gmail.com`
- **Usuários ativos:** Pedro + 1 amigo

-----

## 📦 O Que Tem no Código (não duplico aqui — leia o repo)

- Frontend Holdings: `src/App.jsx`
- Frontend Transactions: `src/Transactions.jsx`
- Frontend Performance: `src/Performance.jsx`
- Frontend Events: `src/Events.jsx`
- Endpoints: `api/holdings.js`, `api/transactions.js`, `api/perf-history.js`, `api/price.js`, `api/index-quote.js`, `api/users.js`, `api/events.js`, `api/split-detect.js`, `api/contributions-history.js`
- Auth + Redis: `lib/auth.js`, `lib/redis.js`
- **`api/` esta no limite de 12 arquivos (Vercel Hobby plan, jul/2026 — ver Decisoes Tecnicas).** Antes de criar um endpoint novo, checar `ls api/*.js` — se ja estiver em 12, consolidar a rota nova dentro de um arquivo existente via query param dispatch (padrao usado em `api/contributions-history.js?resource=alerts-read`), nao criar arquivo novo.

**Endpoints (resumo):**

| Endpoint | Função |
|---|---|
| `GET /api/holdings` | Retorna `{ exists, holdings, savedAt, method, email, admin }` |
| `PUT /api/holdings` | Salva array de holdings; body aceita `expectedSavedAt` opcional → `409` se outro device salvou depois da ultima leitura (concorrencia otimista) |
| `GET /api/transactions` | Retorna `{ exists, transactions, bondIncome, splitEvents, savedAt, method, email, admin }` |
| `PUT /api/transactions` | Salva `{ transactions, bondIncome?, splitEvents? }`; quando `bondIncome` e/ou `splitEvents` sao omitidos, preserva os valores existentes (read-modify-write unica); aceita `expectedSavedAt` opcional → `409` em conflito cross-device |
| `GET /api/price` | Quote real-time de um ticker (Finnhub para US, brapi para B3); `?fx=USDBRL` retorna taxa de câmbio; `?tickers=A,B,C` (max 60) retorna `{ quotes }` em batch; cache Redis global 60s por ticker |
| `GET /api/index-quote` | Quote do SPY |
| `POST /api/perf-history` | Recebe `{ transactions, allTransactions? }`, retorna série TWR + portfolioUSD + `composition` (por ticker: `tickerValues`/`tickerClass`, agregação por classe é client-side) (cache Redis v14) |
| `GET/POST /api/users` | Admin: listar/convidar/remover emails no allowlist Redis |
| `POST /api/events` | Recebe `{ tickers }`, retorna eventos corporativos (ex_dividend, payout, earnings, split) janela -30d/+90d; cache Redis GLOBAL por hash de tickers, TTL ate proximo fechamento de mercado |
| `POST /api/split-detect` | Recebe `{ tickers }`, retorna TODOS os splits historicos (Yahoo `chart?events=split` range=10y, fallback Polygon) para deteccao de splits nao refletidos no historico; cache Redis GLOBAL `splitdetect:v1:{hash}`, TTL ate proximo fechamento de mercado |
| `GET /api/contributions-history` | Retorna snapshot do mes corrente + historico de meses anteriores (`{ history: { "YYYY-MM": { monthlyFixed, dividends, dellSale, extras, planTotal, invested, savedAt } } }`) |
| `PUT /api/contributions-history` | Upsert idempotente do snapshot corrente + reconciliacao opcional somente de `invested` nos snapshots historicos existentes (read-modify-write unico; nao cria meses). Body: `{ month, snapshot, reconcileInvested? }` |
| `GET /api/contributions-history?resource=alerts-read` | Rota secundaria (PR #128) dentro do mesmo arquivo — retorna `{ exists, readIds, savedAt }` do log de leitura dos Alerts (Bell), pra sincronizacao cross-device do estado "lido" |
| `PUT /api/contributions-history?resource=alerts-read` | Body `{ add: string[] }`; read-modify-write com uniao dos ids, capado em 200 |
| `GET /api/contributions-history?resource=networth-history` | Terceira rota do mesmo arquivo (jul/2026) — `{ exists, history: { "YYYY-MM": { value, savedAt } } }`: snapshots mensais do net worth TOTAL (incluindo Cash/Unallocated/BRA Fixed Income) |
| `PUT /api/contributions-history?resource=networth-history` | Body `{ month: "YYYY-MM", value }`; read-modify-write que sobrescreve o mes e preserva os demais. App.jsx dispara automaticamente no load (debounce 5s apos o totalValue assentar) |

-----

## 🚀 Próximas Features (ver [`docs/Features_Roadmap.md`](./Features_Roadmap.md) para lista completa)

**Deferred indefinidamente:**
- Auto-refresh silencioso de token Google
- DELL sell/buy timing agent
- Refactor `api/price.js` e `api/index-quote.js` pro novo contrato de auth
- Import automático Fidelity via email parsing
- Estimativa fixed income via SELIC/IPCA pro-rata

**Rejeitados pra sempre:**
- Integração automática Fidelity (SnapTrade/Plaid/Yodlee)
- Tab Paste no bulk import
- Agentes LLM para tarefas determinísticas
- Tesouro Direto live pricing (todas as fontes gratuitas inviáveis — ver Decisões Técnicas)

-----

## 🚢 Deploy Pattern (iPhone-only)

**Workflow padrão:**

1. Abre **Claude Code** no app do iPhone
2. **Create session** → repo `pnetto-pixel/aa-findocs` → branch `main` → **Sonnet** → descreve a tarefa
3. Claude Code cria branch + faz mudança + abre **PR automaticamente**
4. Abre PR no **GitHub mobile app** → **Files changed** → revisa
5. **Merge pull request** → Confirm merge
6. Vercel rebuilda automático em ~1-2 min

**Regras do Claude Code:**

- **Sonnet default** — Opus só quando Sonnet falhar ou tarefa for estruturalmente complexa
- **Sempre revisar Files changed antes de mergear**
- **Uma tarefa por session** — Bug fix = nova session
- **Agrupar mudanças do mesmo arquivo numa session**
- Não tocar em `lib/auth.js`, `api/holdings.js`, `api/transactions.js` sem revisão cuidadosa
- **Atualizar `docs/CONTEXT.md` e/ou `docs/Features_Roadmap.md`** ao final de sessions que mudam features ou decisões técnicas
- **Bumpar `"version"` em `package.json` antes de todo merge/deploy** (patch/minor/major — ver CLAUDE.md "Versionamento"). O app exibe essa versão no header (`v0.0.0`, ao lado do "Refresh all") — é como o usuário confirma visualmente qual deploy está de fato no ar. Esquecer o bump não quebra o build, só deixa o número velho — checar sempre.

**Validação de build (ainda válida se necessário):**

1. Two-step: esbuild parse check primeiro
2. Depois `vite build` completo em `/tmp/testbuild/` com node_modules pré-instalados

-----

## 🔍 Diagnóstico (problemas conhecidos)

|Sintoma|Onde olhar|
|---|---|
|**401 em `/api/holdings`, `/api/transactions`, `/api/perf-history`**|DevTools → Network → Response. Mensagens: `"No auth provided"`, `"Email not allowed"`, `"Invalid Google token"`, `"Invalid audience"`|
|**Performance: "No eligible transactions found"**|`INCLUDED_CLASSES` em `api/perf-history.js` — deve aceitar `Stocks`, `BRA Stocks`, `Alternative`, `Real Estate`, `Bonds`, `Bank Bonds`, `BRA Fixed Income`|
|**Performance: gráfico vazio ou só com SPY**|Provável 429 do Finnhub. Conferir Network tab. Cache v11 deveria evitar.|
|**Performance: toggle Compare travado**|Cache antigo v<11. Limpar cache Redis → key `perf-history`.|
|**Performance: Net Worth inconsistente com Position Performance**|Corrigido no PR #39 — KPI agora usa soma live de `positionRows`. Se persistir, verificar se cache v11 propagou.|
|**Position Performance: ticker BR com valor errado em USD**|`h.fxRate` nulo → derivado como `h.originalPrice / h.price`. Atualizar holding corrige.|
|**Position Performance: ticker não aparece**|Ticker sem holding com preço atual, ou qty líquida ≤ 0.|
|**Manage Users não aparece**|DevTools → Console: comparar `auth.email` com meta `admin-emails`|
|**Vercel servindo versão antiga**|Deployments → último → ••• → Redeploy → desmarcar "Use existing Build Cache"|
|**Reset total de dados**|Vercel → Storage → Data Browser → chaves `portfolio:`|
|**Bulk import CSV BR `175,50` vira 2 colunas**|Esperado — prompt vermelho "Column mismatch detected" → "Yes, reparse"|
|**Fidelity CSV: 0 transações importadas**|Conferir se header tem `Run Date,Account,Account Number,Action,Symbol,...`|
|**PR do Claude Code veio com mudanças extras**|Não mergear. Fechar PR, reformular prompt, nova session.|
|**BRA Fixed Income mostrando valor errado em USD**|`usdBrlRate` nulo — verificar se `/api/price?fx=USDBRL` retorna corretamente. Checar Network tab.|

-----

## 🎓 Lições Aprendidas (não repetir)

- **Falha de git ao conectar ao proxy pode ser permissao de rede do comando (out/2026).** Habilitar a rede via `sandbox_permissions: "with_additional_permissions"` e `additional_permissions: { network: { enabled: true } }`, mantendo proxy e TLS herdados. Nao atribuir a falha a versao do app nem contornar o proxy; confirmar fetch/push pela saida real do comando.
- **Sempre chamar helpers de "garantia" (`ensureCashAccount`) em TODOS os caminhos de load.**
- **Mudar contrato de função compartilhada quebra callers antigos.**
- **Headers customizados em Node chegam lowercase.**
- **Env vars novas exigem redeploy.**
- **Build validation em 2 passos** (esbuild parse + vite build completo).
- **Features grandes em chunks (1A/1B/1C)** — entregar incremental, validar entre chunks.
- **Arquivo separado pra feature grande** — App.jsx só ganha 1 import + 1 prop por feature.
- **Claude Code: revisar Files changed antes de mergear sempre.**
- **`npm run build` + testes de logica NAO pegam bugs de ordem de execucao em runtime (jul/2026, sha `8255619`, v1.10.1)** — um `useMemo` lendo um `useState` declarado mais abaixo no mesmo componente e sintaticamente valido (Vite/esbuild compilam sem erro) mas quebra em TODO render com `ReferenceError` (temporal dead zone de `const`/`let`). Passou pela auditoria porque o ambiente de implementacao nao tem browser disponivel pra pegar erro de runtime — o gate "build verde" desta pipeline testa parse/bundle e logica pura, nao renderizacao React real. Regra: ao adicionar um novo `useMemo`/`useCallback` que le `useState` ainda nao declarados no componente, checar manualmente a ordem das declaracoes (ou declarar o `useState` imediatamente acima de quem o consome) — nenhum teste automatizado deste projeto pega esse erro hoje.
- **Timers `setTimeout` de dismiss one-shot devem ser rastreados e limpos no unmount.** Achado cosmético não-bloqueante da auditoria do Scroll Hint (jul/2026): o `setTimeout` que dispensava o pill "Swipe" após ~4s não era guardado em `useRef`/limpo explicitamente em `useEffect` cleanup — sem efeito prático observado, mas o padrão correto é sempre limpar. **Obsoleto (jul/2026, ajuste de UX):** esse `setTimeout` de auto-dismiss foi removido — o usuário pediu que a animação continuasse chamando atenção indefinidamente até o swipe real acontecer, então não há mais timer nenhum a limpar nesse componente. Achado relacionado (também não-bloqueante, ainda válido): cenário teórico de `setInterval` double-invoke em React StrictMode (dev only) não afeta build de produção — vale considerar ao revisar código com timers/intervals que rodam em mount.
- **Claude Code: bug fix = nova session.**
- **Migrar JSX pra um componente irmao passando handlers como props, sem lift-up de estado, e o caminho de menor risco quando o estado e compartilhado com efeitos que nao migram (jul/2026, v1.16.0).** Ao mover o card "Fidelity Import" pra dentro do `ImportModal`, os handlers de approve/discard dependiam de closures com `persist()` que continuavam em `TransactionsView`. Em vez de subir esse estado (e os efeitos que o alimentam) pro componente novo, so o JSX migrou; o modal recebeu tudo via props. Evita refatorar acoplamento que nao precisava mudar pra atingir o objetivo pedido.
- **Padrao de auth divergente entre handlers = endpoint publico silencioso (jul/2026, hardening batch).** `api/price.js` e `api/index-quote.js` usavam `const auth = await authenticate(req, res); if (!auth) return;` — mas `authenticate()` sempre retorna um objeto (truthy, mesmo em falha), entao o guard nunca disparava e os dois endpoints ficaram meses acessiveis sem token. Bug invisivel a build/teste manual (o app sempre manda headers validos). Licao: o check de auth deve ser IDENTICO em todos os handlers (`if (!auth.ok) return res.status(auth.status)...`); qualquer variacao no padrao e suspeita de bug, nao estilo.
- **Achados nao-bloqueantes do fix TSM/pay-date (jul/2026, merge `d0054d4`), registrados como follow-up conhecido, nao como bugs urgentes:** (1) `allWarm` nao distingue falha transitoria do Finnhub de falta de cobertura real — um evento pode ficar cacheado como `payDateUncertain: true` por ate ~24h mesmo que tenha sido so um blip momentaneo da API; efeito e conservador (mostra aviso a mais, nunca esconde um problema real). (2) Quando Finnhub ja foi fonte primaria (Yahoo retornou vazio, fallback do PR #94), o codigo pode re-buscar os mesmos dados do Finnhub que ja estavam em memoria — desperdicio de quota, nao e bug funcional. (3) `meta.payDatesResolvedViaFinnhub` e so um contador agregado — eventos individuais nao registram qual fonte resolveu a pay date, dificultando um pouco a validacao granular em producao.
- **Caches locais duplicados por componente, cada um com sua propria funcao de hash escrita independentemente, divergem silenciosamente (set/2026, `src/lib/dividendsCache.js`, v1.18.0)** — `Dividends.jsx` e `Performance.jsx` ja tinham cache de sessao para `POST /api/dividends`, mas cada arquivo montava o objeto a ser hasheado com nomes/ordem de campos ligeiramente diferentes (`{txs, bi, day}` vs `{txs, bondIncome, day}`). O cache "existia" nos dois lugares, passava no code review (nenhum erro, nenhum teste quebrado), mas nunca acertava entre si — cada tab pagava o custo de rede sozinha. Regra: quando 2+ arquivos precisam cachear o resultado do MESMO POST/fetch, centralizar a geracao da chave de cache num modulo compartilhado que normalize a forma do payload internamente (nao confiar que cada call site vai montar o objeto de forma identica) — e o unico jeito de garantir que os hashes colidam de fato.
- **Um cache "so grava quando tudo esta completo" pode nunca gravar em produção quando o pipeline tem throttle proprio (set/2026, `api/dividends.js`, v1.18.0)** — o guard `allWarm` (so cachear quando TODOS os tickers tem pay-date resolvido) parecia razoavel isoladamente, mas colidia com `MAX_FRESH_PAYDATE_FETCHES = 5` (limite de chamadas por request ao Polygon) + TTL de pay-date de 7 dias: portfolios com mais de 5 tickers pagadores em cache frio nunca alcancavam `allWarm`, entao o cache Redis nunca gravava e cada request refazia o pipeline completo. Regra: ao desenhar a condicao de "quando cachear", verificar se ela e alcancavel dado os OUTROS throttles/limites do mesmo pipeline — um cache que nunca dispara na pratica e pior que nenhum cache (da falsa sensacao de otimizacao).
- **Um fix "append-only com poda" ainda e append-only para o proprio dado que a poda deveria corrigir, se a poda so compara contra o live e nunca contra a saida fresca do mapper (set/2026, v1.19.6)** — o fix da v1.19.5 (`pruneSemanticallyMatchedTrades`) removia candidatos ja resolvidos no live, mas `handleSync` continuava pulando qualquer linha fresca cujo `simplefinId` ja estivesse staged — entao uma re-derivacao corrigida do proprio mapper (ex: o mesmo fix da v1.19.5 rodando de novo com dado novo) nunca substituia a linha staged antiga. Regra: ao corrigir um pipeline de staging que "nunca remove o que ja foi decidido pelo usuario" (Dismiss, Approve), distinguir explicitamente dado gravado por DECISAO HUMANA (nunca sobrescrever) de dado DERIVADO por um calculo determinista (sempre substituivel pela saida mais recente do mesmo calculo) — tratar os dois como a mesma categoria de "staged" foi a causa raiz de dois bugs em sequencia (v1.19.5 e v1.19.6).
- **Duas linhas geradas por caminhos diferentes para o MESMO evento real (delta de snapshot sintetico vs description de trade reconhecida) precisam de reconciliacao explicita antes de aparecerem na UI, nao so de-dupe generico (set/2026, v1.19.6)** — a compra de CD chegava por dois caminhos do mesmo payload SimpleFin: o bond buy sintetizado a partir do delta de holdings (`bondBuyTransactions`, data = balance-date, ticker sintetico) e a linha de trade-description reconhecida via `reconcileTrades` (data real, mas sem ticker ate a v1.19.6). Sem uma etapa que explicitamente linkasse os dois (`bondTradeLinks`), o usuario via os dois candidatos separados — um em Unmapped, outro staged como trade. Regra: quando uma mesma fonte externa expõe o mesmo evento por dois formatos distintos (snapshot agregado vs linha de evento textual), reconciliar os dois num unico passo determinista antes do staging, nao confiar que o `dupKey`/matching semantico generico vai encontrar a correspondencia sozinho.
- **Claude Code: atualizar `docs/CONTEXT.md` + `docs/Features_Roadmap.md` ao final de sessions relevantes.**
- **Sonnet 4.6 é suficiente pra 95% das tarefas.**
- **GitHub mobile app obrigatório para revisar PRs.**
- **Cálculo histórico precisa de cache agressivo + versionado** — versão no cache key permite invalidar formato antigo silenciosamente.
- **`<select multiple>` nativo é inviável para UI custom no iOS Safari (PR #124).** Abre um picker/bottom-sheet controlado pelo sistema operacional (WebKit) — não há como injetar um botão "Clear" ou qualquer outro controle dentro dele via HTML/CSS/JS; o header nativo só tem setas de navegação e um X que apenas fecha o picker, sem resetar a seleção. Para qualquer filtro multi-select que precise de UX customizada (botão Clear, contagem de selecionados, etc.), pular direto para um componente próprio (chip-trigger + popover custom com checkboxes) em vez de tentar adaptar o `<select multiple>` nativo — evita 3 PRs de iteração (like #121-#123) até chegar na solução certa.
- **Versionar cache em vez de quebrar UX** — bumpar versão + escrever fallback que aceita ambos.
- **Feature grande em PRs iterativos é mais seguro.**
- **Coluna sticky essencial em tabelas largas no mobile.**
- **fxRate defensivo** — nunca assumir campo presente em dados antigos.
- **Asset class da transação é fonte de verdade do custo histórico.**
- **Import preview editável** — checkbox + inline edit antes de importar evita garbage data.
- **TTL de cache alinhado ao mercado** (PR #38) — TTL fixo em horas pode servir dados do dia anterior após o fechamento; alinhar ao fechamento (~21:00 UTC) garante atualização diária no momento certo.
- **KPI e tabela devem usar mesma fonte de dados** (PR #39) — KPI "Net Worth" e Position Performance divergiam porque usavam fontes diferentes (série histórica vs live). Unificar em soma live elimina a inconsistência.
- **`inferAssetClass()` com lookup prioritário** (PR #37) — lista explícita de ETFs conhecidos antes da heurística genérica evita classificações erradas (ex: TLT sendo classificado como Stocks).
- **Expandir `INCLUDED_CLASSES` exige bump de cache** — dados calculados mudam; versão antiga do cache retornaria Net Worth incorreto.
- **Disclaimer desatualizado é dívida técnica** — "Excludes fixed income" ficou errado após PR #37; corrigir junto com próxima mudança em Performance.jsx.
- **Cards colapsáveis em Performance** (PR #38) — consistência com padrão visual de Holdings reduz curva de aprendizado do usuário.
- **Tesouro Direto: validar fonte antes de implementar** (PR #41–#50) — Brapi `/treasury` é pago (403); endpoints oficiais descontinuados; CKAN desativado. Sempre checar disponibilidade real da API antes de desenhar a solução.
- **Fixtures de teste escritas a partir de uma premissa sobre formato de dado externo não são evidência independente (jul/2026, v1.16.2).** A premissa "a `description` de INTEREST do SimpleFin só traz o issuer" foi documentada na v1.9.0 e as fixtures de `test/simplefin-map.test.mjs` foram escritas para confirmá-la — o que significa que os testes verificavam o comportamento sob a própria premissa, nunca a questionavam. O bug sobreviveu a um refactor inteiro (v1.10.0/Fatia 1) e a uma feature inteira construída em cima (v1.15.0, bind persistente) porque nada nos testes checava a description real. Quando um sintoma persiste depois de um fix que "deveria" tê-lo resolvido (aqui: bind persistente da v1.15.0, aprovado 2x pelo usuário, sem efeito), o próximo passo é verificar o dado real — aqui, o texto que a própria UI já renderiza (`{e.ticker} (unresolved)`) — antes de investigar mais fundo ou construir mais em cima da premissa.
- **Fallback para manual é sempre válido** — quando não há fonte live gratuita, entrada manual em moeda nativa (BRL) + conversão automática é solução pragmática e suficiente para uso pessoal.
- **Validar API com endpoint de diagnóstico antes de implementar** — probe temporário confirmou: Yahoo `chart?events=div` funciona para US, brapi `dividends=true` é pago (403) para BRA Stocks. Economizou implementar a solução errada.
- **Ler o componente inteiro antes de codar** (PR #65) — o coder encontrou `buildYoyData` e `YearVsYearTable` quase completamente implementados no arquivo. Leitura previa do arquivo-alvo evita re-implementar logica existente. Padrao a seguir: pure functions fora do componente + `useMemo` por dentro, igual a `buildChartData` / `buildPositionRows`.
- **`Promise.allSettled` e o padrao correto para fetches secundarios** (PR #67) — quando um fetch adicional nao deve bloquear a UI principal, usar `allSettled` em vez de `all`. Falha silenciosa + exibir `--` nas colunas e melhor UX do que toast de erro ou tab quebrada.
- **YoC% agregado exige media ponderada** (PR #67) — somar TTM e dividir pelo custo total agregado, nao tirar media dos percentuais individuais. Erro sutil que distorce o indicador em portfolios com posicoes de tamanhos muito diferentes.
- **Campo da API: `totalReceived`, nao `amount`** (PR #67) — ao integrar com `api/dividends.js`, o campo relevante e `e.totalReceived`. Documentar o shape real da API no CONTEXT evita confusao para futuros integradores.
- **Ex-date ≠ pay date — sempre usar pay date para bucketing** (PR #73) — Yahoo retorna só ex-date; cash landing é na pay date. Bucket por ex-date desalinha Income History / Y/Y / Total Return com o extrato da corretora.
- **"Validar que está correto" não é o mesmo que "varrer todos os caminhos" (item 39)** — a validação inicial confirmou que `qtyAtDate` usava ex-date corretamente e fechou o item como "sem mudança de código". Mas a feature tinha um segundo bug não coberto pelos cenários descritos: dividendos com pay date futura (ex-date já passada) entravam no histórico como income recebido. Lição: ao validar uma feature de income/datas, conferir também o limite superior (futuro), não só a regra de entitlement. Um item de "validação" pode esconder bug adjacente — rodar o caminho real no app, não só ler a função citada.
- **Confirmar reachability de API nova a partir de IPs de datacenter antes de implementar** (PR #73) — `api.nasdaq.com` dá 403 do Vercel (Akamai bloqueia datacenters). APIs keyless/scrape-like são suspeitas de bloqueio; APIs de servidor com key (Polygon, Finnhub, etc.) funcionam.
- **PR base errada → commit órfão** — PR #72 foi baseado na branch do PR #71. Quando #71 foi mergeado, #72 ficou órfão e nunca chegou ao main. Sempre basear PRs de fix em `main`, não em outra feature branch.
- **Cache por taxa/datas imutáveis = global, não por usuário** — pay dates da Polygon são fatos públicos. Cache com chave `dividends:paydates:v1:{ticker}` (sem storageKey do usuário) é warm uma única vez por ticker para todos os usuários.
- **Auto-detecção de formato de data: varrer o conjunto antes de parsear (PR #77)** — detectar MDY vs DMY linha a linha não funciona quando ambos os campos são ≤ 12. Varrer todas as datas do arquivo e buscar evidência unambígua (campo > 12) resolve o problema sem precisar de input do usuário. Default MDY quando ambíguo, pois a fonte principal é Fidelity/Excel US.
- **Ramos de parsing em sequência eliminam dependência do `fmt` para casos simples (PR #77)** — `parseDate` trata ISO YYYY-MM-DD no primeiro `if` e retorna imediatamente; o `fmt` só importa para o segundo ramo (`A/B/YYYY`). Estrutura de early-return evita que mudança de default quebre formatos unambíguos.
- **Prop ignorada silenciosamente em JSX (PR #85)** — passar uma prop para um componente que nao a declara/consome e silenciosamente ignorado pelo React: o build passa, nenhum warning, a feature simplesmente nao funciona em runtime. Ao adicionar uma prop nova a um componente existente, verificar que o componente realmente a destrutua e usa internamente — nao apenas que o call-site a passa.
- **Padrao de responsividade sem CSS neste codebase (PR #85)** — state `windowWidth` + listener `resize` com cleanup e o padrao adotado. Derivar dimensoes inline via clamp/IIFE. Confirmar que `window` e acessado de forma defensiva (lazy init ou guard `typeof window !== "undefined"`) para compatibilidade com SSR futuro.
- **Ao refatorar funcao de transform, carregar todas as propriedades usadas downstream (PR #92)** — `buildClassGroups` inicialmente omitiu a propriedade `ticker: cls` que `sortRows` dependia para ordenar. O sort falhou silenciosamente (sem erro, resultado errado). Regra: ao criar funcao equivalente a outra, comparar os campos retornados um a um com os que o restante do codigo consome — nao apenas os campos que o novo codigo produz.
- **Remover codigo morto imediatamente apos refactor (PR #92)** — `buildAssetClassRows` ficou orphan apos `buildClassGroups` substituir seu uso. Codigo nao referenciado deve ser apagado na mesma session que o refactor, nao deixado para "cleanup depois".
- **Ler o arquivo antes de implementar evita retrabalho (PR #93)** — Task 1 (DIV TTM/YoC% para Bank Bonds) estava completamente implementada; nenhum codigo precisou ser escrito. Verificar o arquivo alvo antes de codar e mais rapido do que implementar algo que ja existe. Isso vale especialmente para features que foram entregues em PRs diferentes mas no mesmo arquivo.
- **Yahoo Finance retorna HTTP 200 com `dividends: {}` vazio para alguns ADRs — falha silenciosa (PR #94)** — VALE (NYSE) confirmado. Nenhum erro é lançado, o campo simplesmente vem vazio. Qualquer pipeline que depende de Yahoo para dividendos de ADRs deve ter fallback explícito para esse caso (null-check + objeto vazio). Finnhub `/stock/dividend` funciona como fallback keyed e já estava disponível via `FINNHUB_API_KEY`. Sempre ter fallback para tickers esperados a pagar dividendos.
- **Parser Fidelity descartava linhas de dividendo explicitamente com `else continue` (PR #95)** — A linha `else continue; // skip dividends` foi adicionada intencionalmente no parser original para ignorar tudo que não fosse `YOU BOUGHT`/`YOU SOLD`/`INTEREST`. Isso descartava silenciosamente todas as linhas `DIVIDEND RECEIVED` sem aviso. A lição: ao auditar um parser que "não captura X", procurar `continue` / `break` com comentário skip antes de assumir que o dado nunca chegou ao parser. Solução defensiva: capturar dividendos **antes** do bloco de side-detection, num guard dedicado, com `continue` explícito que documenta a intenção.
- **Dado real do usuário (Fidelity import) supera dado de API quando disponível** — Para dividendos recebidos, o extrato da corretora tem o valor exato creditado. APIs externas (Yahoo, Finnhub) recalculam qty × $/share, o que pode divergir por arredondamento, splits não reportados, ou falha silenciosa (VALE Yahoo vazio). Padrão: se `bondIncome` contiver eventos para um ticker, usá-los diretamente e pular o fetch externo. Custo: usuário precisa manter o CSV Fidelity importado.
- **Chaves de localStorage sem sufixo de usuario causam contaminacao cruzada (PR #109)** — `alertLog` flat era sobrescrito pelo segundo usuario a fazer login no mesmo browser, fazendo alertas ja lidos reaparecerem. Regra: qualquer estado client-side persistido em localStorage que seja especifico de conta DEVE ter a chave derivada da identidade do usuario autenticado. Usar `alertLogKey(auth)` como modelo: `alertLog:g:<email>` (Google) ou `alertLog:p:<senha[:8]>` (password). O backend ja fazia isso nas chaves Redis — o frontend deve seguir o mesmo padrao.
- **`POST /api/dividends` não retorna juros de bonds — apenas dividendos de ações (PR #108 fix)** — O endpoint filtra `bondIncome` por `kind: "dividend"` (Fidelity stock dividends) e ignora `kind: "interest"` (coupon de bonds). A Tab Dividends não depende do endpoint para bonds (calcula via `buildBondEvents` no frontend), mas a Tab Contributions usava o total do endpoint para preencher "Dividends (last month)" — ficava incorreto quando havia juros de bonds no período. Fix: após o fetch, somar `bondIncome` com `kind: "interest"` (ou sem `kind`, legado) do mês alvo diretamente no frontend.
- **Merge direto no main sem PR — constraint iPhone-only (commit c09a595)** — Usuário não tem preview funcional antes do merge: não há staging, Vercel só deploya do main, e não é possível abrir o app num browser diferente do iPhone para validar. Workflow correto: feature branch → `npm run build` verde → `git checkout -B main origin/main && git merge --no-ff <branch> && git push origin main`. O `checkout -B main origin/main` é necessário porque o `main` local pode divergir do remoto na managed remote execution environment.
- **`useEffect` de persistencia no localStorage deve incluir `auth` no dep array (jun/2026)** — Se o `useEffect` usa `alertLogKey(auth)` para derivar a chave de escrita mas `auth` nao esta no dep array, a closure captura a chave do mount inicial. Qualquer mudanca de `auth` posterior (refresh de token, logout/login) faz a leitura usar a chave nova enquanto a escrita ainda usa a antiga — estado split invisivel. Regra: toda vez que a chave de storage for derivada de `auth`, `auth` deve estar no dep array do `useEffect` que escreve.
- **`saveHoldingsToServer` no apply de CSV pode gravar estado stale — padrao aceito (PR #115)** — No modal de CSV Import, ao aplicar as mudancas, `saveHoldingsToServer` e chamado diretamente apos `setHoldings`. Como `setHoldings` e async no React, ha uma janela onde o estado lido pelo save pode ser o anterior ao `set`. Esse comportamento ja e aceito no restante do app (debounce de 1.5s em outros editores) e nao e problema critico aqui porque o usuario pode sempre dar Refresh All para resincronizar. Regra: nao tentar "ler o state apos set" — ou usar o valor novo calculado localmente ou aceitar o padrao de debounce.
- **Fidelity CSV: campo Action pode ter metadados ex-div colados no inicio (PR #116)** — Acoes recebidas como ex-dividend aparecem no CSV Fidelity com Action como "YOU BOUGHT EX-DIV DATE..." em vez de exatamente "YOU BOUGHT". `startsWith("YOU BOUGHT")` e `startsWith("YOU SOLD")` falhavam silenciosamente, descartando essas transacoes. Fix: usar `includes("YOU BOUGHT")` e `includes("YOU SOLD")`. Regra: ao checar o campo Action do CSV Fidelity, preferir `includes` a `startsWith` — o campo pode ter prefixos ou sufixos de metadados.
- **`bondTotal` em AporteQuinzenal deve filtrar apenas `kind === "interest"`, nunca `!e.kind` (PR #116)** — O filtro original era `e.kind === "interest" || !e.kind`, que incluia entradas sem `kind` (shape legado) no total de bonds — causando double-count com `apiTotal` (dividendos de acoes retornados pelo endpoint). Fix: `e.kind === "interest"` explicito, sem a clausula `|| !e.kind`. Regra: ao filtrar `bondIncome` por tipo, nunca usar `!e.kind` como alias de "interest" — o campo pode estar ausente por razoes de dados legados mas a intencao deve ser sempre explicita.
- **Bloco de dividendo no parser Fidelity DEVE checar `!includes("YOU BOUGHT") && !includes("YOU SOLD")` (jun/2026)** — ETF names como "ProShares S&P 500 Dividend Aristocrats" (NOBL) e "Schwab US Dividend Equity ETF" (SCHD) contem a palavra "DIVIDEND". Sem os guards, linhas de buy/sell de ETFs com esse nome caem no path de captura de dividendo, criando falso income. O guard duplo `!upper.includes("YOU BOUGHT") && !upper.includes("YOU SOLD")` deve estar imediatamente antes de qualquer codigo que identifique dividendos pelo campo Action do CSV Fidelity.
- **Linhas DISTRIBUTION no CSV Fidelity contem "DIVIDEND" no nome do ETF — purgar, nao capturar (jun/2026)** — Action "DISTRIBUTION" e uma operacao de distribuicao de ETF, nao um pagamento de dividendo ao titular. Contem a palavra DIVIDEND porque o nome do ETF aparece no campo. Tratamento correto: adicionar ao `distributionEvents` (purge list) no momento do import — entries stale sao removidos de `bondIncome` pelo composite key `date|ticker|amount` na proxima re-importacao. Nao tentar capturar como income.
- **Import parcial de Fidelity nao deve silenciar historico Yahoo de outros meses do mesmo ticker (jun/2026)** — Dedup por ticker inteiro (`fidelityTickers` Set) exclui todos os meses do Yahoo se qualquer mes foi importado. Correto: dedup por `(ticker, month)` via Set `fidelityCoveredMonths` com chave `ticker|YYYY-MM`. Apenas os meses efetivamente presentes no import ignoram o Yahoo; outros meses buscam normalmente.
- **Juros de core-cash/sweep da Fidelity (INTEREST EARNED CASH, symbol 9 digitos numericos) nao sao bond income (jun/2026)** — Linhas "INTEREST EARNED CASH" com symbol como `315994103` batem na regex de CUSIP (9 chars alfanumericos) mas representam juros do saldo de caixa da conta (sweep account), nao cupom de instrumento de renda fixa. Excluir do capture de bondIncome e adicionar ao purge list. Regra: alem da regex CUSIP, verificar se o action contem "INTEREST EARNED CASH" e tratar como sweep.
- **Estado local (`bi`) deve ser usado diretamente quando disponivel, nao o estado React (`bondIncome`) (jun/2026)** — Em `Dividends.jsx`, `bondIncome` state estava vazio durante o fetch async inicial porque o `useEffect` capturava a closure com o valor inicial (`[]`). A variavel local `bi` retornada do fetch ja tinha o valor correto. Regra: em `useEffect` com fetch, usar a variavel local retornada pelo fetch para qualquer logica subsequente no mesmo callback — nao ler do state React que ainda nao foi atualizado.
- **`HeaderPopover` de data usa seletor de ano+mes derivado dos dados, nao inputs manuais (Item 44, jun/2026)** — Inputs `From`/`To` livres eram propensos a erros de digitacao e nao comunicavam quais anos/meses tinham dados. Substituir por `dateOptions` (Map computado via `useMemo` a partir das transacoes carregadas) e derivar o seletor a partir dos dados reais elimina o erro de input e facilita a navegacao por periodo. Estado `expandedYears` (Set) fica local ao `HeaderPopover` — sem necessidade de elevar ao `TransactionTable` ou ao `App.jsx`.
- **Um snapshot Redis que so grava (write-only) nao protege contra perda do localStorage (PR #118, jul/2026)** — O auto-snapshot de Contributions ja existia desde o PR #112, mas so era usado para popular a tabela de historico; `config.extras` continuava dependendo 100% de `localStorage["aporteConfig"]`. Quando o Safari iOS limpava o site storage, a extra label do usuario sumia mesmo com o dado ja salvo no Redis. Regra: se um dado tem um snapshot server-side, adicionar tambem um restore one-time no mount (guard por ref, dispara so quando o estado local esta vazio) — nao deixar o snapshot ser so um log historico.
- **Filtro que pode esvaziar resultados deve manter a UI de controle sempre visivel (PR #126, jul/2026)** — Round 1 do `TickerFilterPopover` (Position Performance/Position Dividends) escondia o `<thead>` inteiro quando o filtro zerava as linhas visiveis — o icone `Filter` que abre o popover ficava junto, travando o usuario sem forma de limpar a selecao. Fix: manter o `<thead>` sempre montado e mover o empty-state ("No tickers match the selected filter.") para uma linha dentro do `<tbody>`. Regra: qualquer controle de filtro (icone, botao, chip) deve viver fora do bloco condicional que esconde o conteudo filtrado.
- **Vercel Hobby plan limita `api/` a 12 Serverless Functions — checar `ls api/*.js` antes de criar arquivo novo (PR #128, jul/2026)** — Criar `api/alerts-read.js` como 13o arquivo quebrou o Preview Deployment (`errorCode: exceeded_serverless_functions_per_deployment`, confirmado via `mcp__Vercel__get_deployment`). Foi deletado e a rota consolidada dentro de `api/contributions-history.js` via query param `?resource=alerts-read`. Regra: sempre que uma feature precisar de endpoint novo, primeiro checar a contagem atual de arquivos em `api/`; se ja estiver em 12, consolidar via query param dispatch dentro de um arquivo existente relacionado, em vez de criar arquivo novo.
- **`toISOString()` para "data de hoje" e um bug de timezone silencioso (PR #128, jul/2026)** — `new Date().toISOString().slice(0,10)` sempre usa UTC, nunca a data local do device. Para usuarios em timezone negativo (Brasil, UTC-3), qualquer comparacao de "hoje" feita assim erra perto da virada do dia UTC (ex: domingo a noite local ja e segunda em UTC). Qualquer novo calculo de "hoje"/"data local" no frontend deve usar um helper que ajuste pelo offset de timezone do browser (`localTodayISO`), nunca `toISOString()` puro.
- **Replicar o padrao de sort ja existente no mesmo arquivo, nao reinventar (jul/2026, commit `0ecde97`)** — Ao tornar os headers de `YearVsYearTable` sortaveis em `src/Dividends.jsx`, o padrao de `handleSort`/indicador `↕`/`↑`/`↓`/comparador com nulls no fim ja existia em `PositionDividendsTable` no mesmo arquivo. Reaproveitar em vez de desenhar um novo mecanismo evitou inconsistencia de UX entre tabelas irmas e reduziu a superficie de codigo novo. Regra: antes de implementar sort/filter/toggle numa tabela nova, checar se um componente vizinho no mesmo arquivo ja resolveu o mesmo problema.
- **Um metadado calibrado so conta como "usado" se TODOS os pontos de consumo o lerem, nao so a UI de exibicao (jul/2026, commit d93cd87)** — `freqByCusip` (frequencia real calibrada por pagamentos Fidelity) ja existia desde o PR #87/#107 e ja alimentava corretamente `buildBondProjections` (commit d6dc43b) e o sub-header do Bond Projections (PR #107). Mas `buildBondEvents` — o accrual que gera o historico "EST" do Income History — nunca foi atualizado para usa-lo no *sizing* do periodo, continuando a fatiar sempre por mes de calendario fixo. Regra: ao auditar se um dado calibrado "ja e usado", listar TODOS os consumidores da funcao/feature (nao so o mais visivel) antes de considerar o gap fechado.
- **Accrual estimado nunca deve gerar um evento "pago" para um periodo ainda em curso (jul/2026, commit d93cd87)** — o bug incluia sempre o periodo corrente incompleto no historico, datado em "hoje - 1 dia" (a data em que o usuario abriu a pagina, nao uma data de pagamento real). Isso fazia todo bond em aberto exibir uma estimativa na mesma data arbitraria, mudando a cada acesso. Regra: eventos de accrual/estimativa so devem ser emitidos para periodos inteiramente decorridos; projecao de periodo futuro/corrente pertence a um card de "projections", nao ao historico de pagamentos.
- **Ao encadear segmentos de accrual apos um pagamento real, o proximo segmento comeca em `dataDoPagamento + 1 dia`, nunca no mesmo dia (jul/2026, commit d93cd87)** — sem avancar a data, o accrual reabria e sobrepunha o dia do pagamento real recem-importado, criando um "coto" de estimativa que duplicava parte de um valor ja contabilizado como real. Reportado pelo usuario: em 8/jul viu 4 CUSIPs "EST" quando o import real (Fidelity accounts history) so tinha 2 pagamentos reais naquele dia. Regra geral (reforca a licao do PR #87 sobre store separado de `bondIncome`): qualquer boundary entre "dado real importado" e "estimativa calculada" precisa de um teste mental explicito do dia seguinte ao evento real, nao so do proprio dia.
- **Guard de loading por `transactions.length` falha para contas com zero transacoes (jul/2026, commit a60bb9f)** — o `useEffect` de fetch filtrado em `Performance.jsx` usava `transactions.length` como proxy de "dados carregados"; contas sem nenhuma transacao nunca saiam do estado de loading porque `length` permanece 0 mesmo apos o fetch completar com sucesso. Regra: usar um flag booleano explicito de "fetch concluido" (`transactionsLoaded`), nunca o tamanho de um array que pode legitimamente ser zero. Pego na rodada 1 de auditoria do feature-auditor, corrigido antes do merge.
- **Sanity-checks ad-hoc do auditor nao substituem teste formal no suite (jul/2026, Composition Evolution)** — o auditor escreveu e rodou 3 casos manuais para `computeCompositionSeries` (agregacao por classe, conversao FX BRA, candle ausente, input vazio) fora de `test/perf-history.test.mjs`; todos passaram mas nao ficaram no repo. Gap conhecido, nao bloqueante: qualquer regressao futura em `computeCompositionSeries`/`computeBankBondsValueAt` nao sera pega pelo `node test/perf-history.test.mjs` ate que os casos sejam formalizados. Regra: ao validar uma funcao pura nova, preferir adicionar o caso ao suite existente em vez de rodar script descartavel — o custo marginal e baixo e fecha o gap de cobertura de forma permanente.
- **Filtros que podem esvaziar resultados devem manter a barra de controle sempre renderizada, independente do dataset filtrado (jul/2026, commit a60bb9f)** — a barra de filtros Asset Class/Ticker do grafico Performance dependia de `rawData.length > 0` para renderizar; uma combinacao de filtros que zerasse os resultados escondia os proprios controles (incluindo o botao "Clear filters"), travando o usuario num estado vazio irrecuperavel sem forma de resetar via UI. Mesma familia de bug do PR #126 (thead escondido em Position Performance/Position Dividends). Regra reforcada: qualquer UI de filtro (chip, popover, botao Clear) deve viver fora de blocos condicionados ao dataset ja filtrado. Pego na rodada 1 de auditoria, corrigido antes do merge.
- **Ref de double-apply deve incluir o valor, nao so o id do candidate (jul/2026, commit `62161f1`, achado da rodada 1 do auditor)** — `appliedBalanceIdsRef` usava so `c.id` como chave; como o `id` de um balance candidate e deterministico por conta+tipo (nunca muda entre syncs), a primeira aplicacao travava o candidate para sempre — atualizacoes reais de saldo em syncs seguintes eram silenciosamente descartadas, apesar do toast de sync reportar sucesso. Regra: ao guardar um Set/Ref para evitar reprocessar um item cujo valor pode mudar ao longo do tempo, a chave deve incluir o valor (ou um hash dele), nao so um identificador estavel do item.
- **Alerta de estado continuo precisa de `id` estavel + remocao explicita, nao o padrao de id-com-data dos demais alertas (jul/2026, Fase 3 SimpleFin, commit `fbc9a15`)** — os alertas existentes (split, dividendo, earnings, bond maturity) usam `id` com a data embutida, entao naturalmente "somem" quando a data muda (o alerta seguinte tem um id diferente). O heartbeat de sync SimpleFin representa um ESTADO ("sync com problema"), nao um evento datado — copiar o padrao de id-com-data faria o alerta nunca sumir do log ativo mesmo apos o sync se recuperar, ou geraria um alerta novo por dia enquanto o problema persistisse. Fix: `id` fixo (`simplefin_heartbeat`) e remocao explicita via `filter` quando a condicao deixa de ser verdadeira. Regra: antes de copiar o padrao de alerta existente, perguntar se o novo alerta e um evento pontual (id-com-data serve) ou um estado continuo (precisa de id estavel + logica de remocao dedicada).
- **Dedupe de staging que so olha o staging atual reintroduz itens ja dispensados pelo usuario (jul/2026, sha `7a11f40`)** — `api/fidelity-pending.js` deduplica `unmapped` novos contra o que ja esta staged e contra `:transactions`, mas nao contra decisoes historicas de Dismiss (dentro da janela de sync, `SIMPLEFIN_WINDOW_DAYS`). Transacoes recorrentes e irrelevantes (ex: "Electronic Funds Transfer Received", ja capturado pelo balance update de Cash) reapareciam em `unmapped` a cada sync, exigindo Dismiss manual repetido. Fix aplicado foi exclusao silenciosa no mapper (`lib/simplefin-map.js`), nao um fix generico de dedupe-contra-historico — regra: para qualquer description recorrente e comprovadamente irrelevante, preferir excluir na fonte (padrao ja estabelecido por `EXCLUDE_CASH_CYCLE_RX`/`DISTRIBUTION_RX`) a resolver via memoria de decisoes passadas, que exigiria armazenar e comparar contra um historico crescente.
- **Duas implementacoes independentes do mesmo calculo divergem silenciosamente ao longo do tempo (jul/2026, sha `400568e`)** — `computeBankBondsPrincipal` (App.jsx) e `computeBankBondsValueAt` (Performance.jsx) nasceram como calculos separados do mesmo replay de transacoes Bank Bonds (PR #86 vs PR #93), um ticker-agnostico e outro agrupado por CUSIP. Nenhum dos dois estava "errado" isoladamente, mas o agrupamento por ticker quebrava silenciosamente quando o pseudo-ticker de uma redemption do SimpleFin nao batia com a compra original — gerando 4 numeros diferentes na UI para o mesmo holding, sem nenhum erro/warning ate a auditoria manual. Regra: quando dois arquivos precisam do mesmo calculo sobre a mesma fonte de dados (transactions), extrair para um modulo compartilhado desde o inicio, mesmo que os dois usos pareçam levemente diferentes (ticker-agnostico vs por-ticker) — a duplicacao com pequenas variacoes e o cenario mais perigoso de re-divergencia, mais dificil de flagar em code review do que uma copia identica.
- **Pseudo-chaves derivadas de texto livre (description) sao uma fonte de matching fragil que precisa de fallback documentado, nao de solucao perfeita (jul/2026, sha `400568e`)** — o SimpleFin nao expoe CUSIP nas redemptions de Bank Bonds, so a `description` em texto livre. A resolucao via `descKey` (issuer+coupon%+maturity) cobre o caso onde o CSV Fidelity ja foi importado (mesmos metadados disponiveis dos dois lados), mas nao ha garantia formal de que a description do SimpleFin seja byte-identica ao "Symbol Description" do CSV — ficou documentado como pendencia de validacao pos-deploy em vez de assumido como resolvido. Regra: ao integrar com uma fonte externa que so fornece texto livre como identificador, documentar explicitamente o nivel de confianca do match (e o que acontece quando falha) em vez de tratar a heuristica como definitiva.
- **Toast de erro em fluxo automatico (background, sem usuario olhando) e equivalente a descartar silenciosamente (jul/2026, sha `fe72fbe`)** — `applyFidelityBalanceUpdate` mostrava um toast de erro quando `bank-bonds-aggregate` nao existia ainda, mas o auto-apply do SimpleFin roda em background (load da pagina, sync automatico) — ninguem esta olhando a tela pra ver o toast. Um erro que so aparece num fluxo nao-supervisionado e, na pratica, um descarte silencioso. Regra: para qualquer acao automatica/background, o caminho de falha precisa se auto-corrigir (aqui: auto-criar o holding faltante) ou persistir de forma visivel (ex: `unmapped`, Alerts) — nunca so um toast efemero.
- **Um filtro silencioso (`!isFinite(mv)`) escondido dentro de outro filtro legitimo (`symbol !== ""`) e dificil de flagar em code review (jul/2026, sha `fe72fbe`)** — `computeBalanceCandidates` tinha dois `continue`/skip no mesmo loop de soma de Bank Bonds: um correto (excluir acoes/ETFs) e um bug (excluir `market_value` invalido sem sinalizar). Os dois pareciam parte da mesma logica de "filtrar o que nao e bond". Regra: ao auditar uma funcao de agregacao/soma, separar mentalmente cada `continue`/skip individualmente e perguntar "esse caso deveria aparecer em algum lugar visivel (unmapped/log) ou e realmente descartavel?" — nao assumir que todos os skips do mesmo loop tem a mesma justificativa.
- **Investigar 4 causas candidatas antes de corrigir evita over-fixing e sub-fixing (jul/2026, sha `fe72fbe`)** — das 4 causas levantadas para "bonds sumindo", 1 nao precisava de mudanca de codigo (so copy/comunicacao), 1 foi decisao consciente de nao mexer (trade-off documentado), e so 2 eram bugs reais. Corrigir as 4 sem esse diagnostico previo arriscaria mexer em codigo que nao precisava (janela de sync) ou deixar de comunicar o falso-alarme (usuario continuaria achando que compras de bond "somem"). Regra: para sintomas vagos tipo "X as vezes nao aparece", mapear TODAS as causas plausiveis e classificar cada uma (bug real / decisao de produto / falso alarme) antes de decidir o que corrigir.
- **Description de INTEREST do SimpleFin nao carrega os mesmos metadados que REDEMPTION — nao assumir shape identico entre tipos de transacao do mesmo feed (jul/2026, sha `747fcc2`)** — a resolucao de ticker de redemption via `descKey` (sha `400568e`) funcionava porque a description de REDEMPTION trazia coupon%/maturity suficientes para montar a chave. INTEREST do mesmo feed SimpleFin so traz o nome do issuer, sem esses campos — copiar a mesma abordagem direto teria falhado silenciosamente. Fix precisou de uma fonte de dado auxiliar (os HOLDINGS do mesmo sync, que tem description completa) para religar issuer a CUSIP. Regra: ao reaproveitar um padrao de resolucao/matching entre dois tipos de evento de uma mesma API externa, verificar explicitamente se o shape do dado de entrada e realmente equivalente antes de assumir que a mesma logica serve.
- **Consolidar 2 implementacoes duplicadas de um helper no MESMO commit que resolve o bug que elas causam, nao depois (jul/2026, sha `747fcc2`)** — `buildKnownBondsByDescKey` ja existia duas vezes (privada em `src/lib/bankBonds.js`, inline no `ImportModal` de `Transactions.jsx`) antes desta feature. Em vez de adicionar uma terceira copia para o novo consumidor (`api/fidelity-pending.js`), a extracao para `lib/bond-meta.js` aconteceu como parte da propria correcao — reforca a licao de `computeBankBondsPrincipal`/`computeBankBondsValueAt` (sha `400568e`, ver acima): duplicacoes do mesmo calculo divergem silenciosamente: melhor consolidar no momento em que um terceiro consumidor apareceria, nao adicionar mais uma copia.
- **Identidade de dedup ancorada em data/balance-date, mesmo quando parece estavel, reintroduz o item a cada janela de sync (jul/2026, PR draft #138, achado da rodada 1 do auditor)** — o `simplefinId` de delta de posicao de acoes/ETFs (`stockPositionDeltas`) foi inicialmente ancorado no `asOf` do snapshot; como o balance-date avanca a cada sync mesmo sem o usuario agir, o mesmo delta nao resolvido gerava um id novo a cada ~6h e duplicava permanentemente na fila de aprovacao — risco de contar a mesma posicao em dobro se ambas as linhas fossem aprovadas. Mesma familia de bug do `appliedBalanceIdsRef` (commit `62161f1`, ver acima): qualquer chave de idempotencia derivada de "quando" em vez de "o que" (posicao-alvo, valor, conteudo) tende a reintroduzir o item a cada nova execucao periodica. Fix: ancorar no dado que so muda quando a posicao real muda (`sharesNew`), replicando o padrao ja usado por `bondBuyTransactions` (`sfbond-buy:<descKey>`, tambem sem data na identidade). Regra: ao desenhar um `simplefinId`/chave de dedup para qualquer novo tipo de evento sintetizado a partir de um snapshot periodico, perguntar explicitamente "essa chave muda so por causa do relogio, ou so quando o dado que ela representa muda de verdade?" antes de aprovar o design.
- **Logica duplicada entre `Dividends.jsx` e `Performance.jsx` sem badge visual em uma das copias inflou numeros silenciosamente por varios PRs (jul/2026, merge `00988bc`, v1.14.1)** — `buildBondEvents` (eventos de bond interest) existia duplicada nos dois arquivos desde o PR #93 ("DIV TTM/YoC% para Bank Bonds na Position Performance"). A copia de `Dividends.jsx` sempre teve o badge "EST" nas linhas estimadas do Dividend History, deixando visivel pro usuario o que era projecao. A copia de `Performance.jsx` (alimentando `Div TTM`, `Total Div`, `YoC %` e o `totalReturn` do grafico) nunca teve equivalente visual — o accrual estimado inflava esses numeros sem nenhuma indicacao. Regra: quando a mesma logica e duplicada por convencao do projeto (arquivos separados para reduzir blast radius), toda superficie de UI que consome o resultado precisa do MESMO tratamento visual de incerteza — nao so a copia "principal"; se uma copia nao pode ter o mesmo indicador visual (ex: um KPI numerico sem espaco pra badge), isso e um sinal de que a estimativa nao deveria estar ali para comecar.
- **Decisao manual do usuario que nao e persistida vira pedagio recorrente — e remover a UI que gravava o dado confirmado pode deixar o mecanismo de auto-resolucao girando em falso (jul/2026, v1.15.0)** — o dropdown de CUSIP em linhas de INTEREST (v1.9.0) aplicava a escolha a UM evento e descartava o state; como cada cupom novo e uma transacao SimpleFin nova, o app pedia a mesma resolucao para sempre (~7 bonds x 12 cupons/ano). Pior: a UI "Bond Matching" (v1.10.0), unica forma de gravar um bind `descKey -> CUSIP` que nao derivasse de `knownBondsByDescKey`, foi removida na v1.13.0 por parecer redundante — deixando `bondBindings` populado so pelo auto-bind, que deriva do proprio `knownBondsByDescKey` (subconjunto estrito, informacao nova zero) e o `backfillBondMetadata` da v1.11.0 ocioso exatamente para os bonds que precisavam dele. Duas regras: **(1)** toda decisao manual do usuario que resolve uma ambiguidade recorrente precisa ser gravada em algum store durável, com uma chave estavel (aqui `descKey`, nao o nome do emissor) — senao a feature vira toil infinito; **(2)** antes de remover uma UI de confirmacao manual, mapear se ela e a UNICA porta de entrada de algum dado — se for, o pipeline que consome esse dado passa a rodar sempre vazio, silenciosamente.
- **Um fallback "para nunca perder o dado" pode reintroduzir o bug que a versao anterior tentava resolver, se o valor de fallback escapa do guard que deveria bloquea-lo (jul/2026, merge `77b4186`, v1.16.3)** — o fix do PR/merge `d0054d4` adicionou `payDateUncertain: true` justamente para nao esconder silenciosamente casos sem pay date resolvida, mas manteve `date = exDate` como fallback pro campo usado no guard de "data futura" (`if (date > todayISO) continue`). Como a ex-date de um dividendo declarado quase sempre ja passou (o intervalo tipico ex-date -> pay-date e de poucas semanas), esse guard nunca disparava para esses eventos — eles eram contados como recebidos nos totais/KPIs mesmo quando a pay-date real (desconhecida) ainda nao tinha chegado. So havia um badge visual "EX-DATE" na UI de auditoria (Dividend History), que nao afetava nenhum calculo agregado. Regra: quando um campo de fallback e usado tanto para exibicao (badge/aviso) quanto para um guard de logica (aqui, comparacao de data), verificar que o guard realmente cobre o caso de incerteza — um valor "quase sempre no passado" nunca vai disparar um guard de "esta no futuro", entao a mitigacao real precisa ser excluir o dado, nao so sinalizar.
- **Validar contra o extrato real da corretora, linha a linha, e mais confiavel do que ler o codigo e assumir que os guards existentes cobrem o caso (jul/2026, merge `77b4186`)** — o bug de dividendos fantasmas so foi confirmado comparando a saida do app com um CSV real da Fidelity (Accounts History, jun/2026): todos os eventos com pay date resolvido bateram centavo a centavo, e os 4 que nao bateram eram exatamente os `payDateUncertain: true`. Regra: para qualquer feature de calculo financeiro (income, totais, KPIs), ter um extrato real de referencia para comparar e o teste mais forte disponivel — mais forte do que revisar a logica isoladamente, porque expõe efeitos colaterais de guards que parecem corretos no papel mas nunca disparam na pratica (ver licao acima).
- **Sessao interrompida por limite de API e retomada por outra sessao deve ter o teste com dado inconsistente tratado como um achado real de auditoria, nao um detalhe de implementacao (jul/2026, sha `747fcc2`)** — a implementacao original parou no meio por limite de sessao do Claude Code; a sessao que retomou encontrou 1 teste cuja chave `descKey` esperada tinha um trecho extra (" CD") que nao correspondia ao que `extractBondMeta` de fato extrai da description usada no mesmo teste — corrigido antes de mandar para auditoria. Regra: ao retomar trabalho de uma sessao anterior interrompida, rodar a suite de teste e tratar qualquer discrepancia entre o valor esperado no teste e o comportamento real da funcao como um bug a investigar (nao ajustar o teste as cegas para "fazer passar").
- **Um refactor que consolida logica numa lib "pra os consumidores compartilharem uma fonte de verdade" so fecha o gap se TODOS os consumidores forem migrados — um import nao utilizado e o sinal de refactor pela metade (ago/2026, merge `916084c`, v1.16.4)** — a v1.8.0 criou `src/lib/bankBonds.js` com esse objetivo explicito, mas so `Performance.jsx` de fato passou a chamar `computeBankBondsMarketValue`; `App.jsx` importava a funcao e nunca a usava, continuando a calcular o valor do Holdings por outro caminho (`marketValueOverride`, o flat sum do SimpleFin). O sintoma (dois numeros diferentes pro mesmo holding) so reapareceu porque o segundo consumidor nunca foi migrado. Regra: ao revisar/auditar um refactor de consolidacao, grep por todo import da funcao nova e confirmar que cada um dos callsites anteriores foi de fato substituido — um import "morto" (nunca chamado) e evidencia direta de migracao incompleta.
- **Total derivado de snapshot externo precisa de fallback por item, senao itens ausentes do feed somem silenciosamente em vez de aparecerem pelo custo (ago/2026, merge `916084c`, v1.16.4)** — `marketValueOverride` (Holdings) era um flat sum de `market_value` sobre os holdings do snapshot do SimpleFin: um bond que o feed nao retornou naquele sync (ou trouxe `market_value` nao-numerico) simplesmente nao entrava na soma, sem baixar pelo custo nem sinalizar a ausencia. `computeBankBondsMarketValue` (Position Performance) ja fazia certo: por bond, usa o market value quando disponivel e cai no custo (gain/loss 0) quando nao — nenhuma posicao aberta desaparece do total. Regra: qualquer total agregado a partir de um feed externo por item (nao um numero unico ja agregado pela fonte) deve ter fallback explicito por item ausente/invalido, nunca so somar o que veio.
- **Um campo de resposta de API externa (industry/sector) usado como fallback de um dado de dominio (assetClass) sobrescreve silenciosamente a fonte de verdade real a cada refresh (ago/2026, merge `89e3055`, v1.16.6)** — `api/price.js` retornava `assetClass` derivado de `finnhubIndustry`/`sector` (Finnhub/brapi), e `buildHoldingPatch` em `App.jsx` fazia merge desse valor com precedencia sobre a classe que o usuario ja tinha registrado nas transactions — todo "Refresh all" reintroduzia a classificacao errada (DELL virando "Stocks" em vez de "Alternative"). O bug nao aparecia no code review porque as duas fontes (industry da API, assetClass das transactions) tem nomes de campo iguais (`assetClass`) mas semantica completamente diferente. Regra: quando um endpoint de terceiros retorna um campo com o MESMO nome de um campo de dominio do app, mas com semantica diferente (aqui: categoria de mercado vs classificacao de portfolio do usuario), renomear o campo na resposta da API (`industryLabel`) em vez de confiar que o merge no frontend vai sempre priorizar a fonte certa — a colisao de nome e o proprio vetor do bug, nao so o codigo de merge.
- **Um sintoma que parece inversao de sinal pode ser defasagem temporal entre duas fontes assincronas — verificar a hipotese mais simples (bug de sinal) antes de aceitar a leitura literal do usuario (ago/2026, merge `de5338f`, v1.16.7)** — o usuario descreveu o bug como "compras e vendas ao contrario", e a evidencia (12 sells staged com qty/data identica a 12 buys ja no log) era compativel com essa leitura. Mas `stockPositionDeltas` nunca inverteu sinal nenhum desde a v1.14.0 — o real problema era que `computeNetQty` (todas as transactions, sem filtro de data) e `holdings[].shares` do snapshot SimpleFin (que carimba `balance-date` mas pode nao refletir compras do PROPRIO dia) sao duas fontes que podem ficar temporariamente dessincronizadas, produzindo uma venda fantasma com a MESMA magnitude da compra real — sintoma indistinguivel de "inversao" a olho nu. Regra: quando dois numeros deveriam ser identicos mas tem sinais opostos, checar primeiro se as duas fontes representam o MESMO instante no tempo antes de assumir bug de sinal — defasagem entre um log ao vivo (transactions) e um snapshot periodico (balance) produz exatamente esse padrao.
- **Conclusao de um probe extrapolada pra um caso que o probe nao cobriu vira "fato" documentado se ninguem volta a checar (set/2026, v1.19.0)** — a Fase 0 do SimpleFin Feed (`docs/plans/simplefin-fidelity-feed.md:88-99`) observou ZERO trades reais em ~90 dias de amostra e ja recomendava tratar a ausencia de qty/price como heuristica, nao fato confirmado. Mesmo assim, "SimpleFin nao traz qty/price estruturados" virou comentario fixo no codigo (`lib/simplefin-map.js`) e texto de UI, como se fosse observacao verificada. Quando os primeiros trades reais chegaram (26 linhas em `unmapped`), a premissa irma ("amount negativo = saida") tambem se provou falsa — compras reais vem com `amount` POSITIVO. Mesma familia de erro do bug de INTEREST v1.9.0/v1.16.2 (sha `747fcc2`/merge `39f1c65`). Regra: quando um probe/amostra NAO observa um tipo de evento, documentar a ausencia de evidencia como tal (nao como confirmacao do comportamento default) — e re-verificar assim que o primeiro exemplo real aparecer, antes de construir mais logica em cima da suposicao.
- **Dedupe generico por `ticker|side|qty|date` nao pega duplicata entre um dado reconciliado (data real) e o candidato bruto que o originou (data de snapshot) — a supressao precisa ser um passo explicito (set/2026, v1.19.0)** — ao resolver um trade via reconciliacao de delta de holdings, a linha final carrega a data REAL da transacao, enquanto o candidato de delta que motivou a reconciliacao carrega a data do SNAPSHOT do sync. `ticker`/`side`/`qty` batem, `date` nao — a chave de dedupe do servidor trata as duas como eventos distintos. Regra: sempre que uma feature gerar duas representacoes do MESMO evento por caminhos diferentes (reconciliado vs candidato bruto), a supressao do candidato obsoleto precisa ser um passo explicito no codigo (aqui, `consumedTickers`) — nunca assumir que o dedupe generico ja existente vai pegar a sobreposicao sozinho. **Nota (v1.20.0):** essa mesma dificuldade de supressao (id sintetico + matcher semantico nao reconhecendo o candidato de delta ja aprovado) foi o motivo final pra remover `stockPositionDeltas` por completo — ver licao abaixo.
- **Uma estimativa aprovada vira "dado live" com identidade propria, e depois deixa de casar com o dado factual que chega mais tarde — evitar criar candidatos estimados que o usuario pode aprovar como se fossem fato (set/2026, v1.20.0)** — `stockPositionDeltas` sintetizava candidatos `buy`/`sell` a partir da diferenca de cotas do snapshot (preco = custo medio, nao o preco real da compra), com `simplefinId: sfstock-delta:<accountId>:<ticker>:<sharesNew>`. Uma vez aprovado, esse candidato virava uma transacao live comum — sem nenhuma marca de que era estimativa, exceto uma nota de texto. Quando o dado factual (a transacao `YOU BOUGHT` real do feed, ou um CSV importado depois) finalmente chegava, nem o `simplefinId` (formato diferente) nem o matcher semantico (`ticker+side+data+total`, que nao reconhece um preco de custo-medio como equivalente ao preco real) reconheciam que os dois eventos eram a mesma compra — o sync voltava a oferecer a "mesma" compra de novo, indefinidamente. Regra: quando um pipeline de reconciliacao tem a opcao de aguardar dado factual (mesmo que atrasado) ou aproximar um numero pra preencher a lacuna na hora, a aproximacao aprovavel-como-fato e uma divida tecnica que se paga com juros — prefira deixar a lacuna visivel (Unmapped, revisao humana) a fabricar um "fato" que o resto do sistema vai tratar como dado real dali em diante.
- **Nunca declarar um componente React dentro de outro componente quando algo precisa guardar uma ref/anchor de DOM dele entre renders (set/2026, v1.20.1)** — `HeaderCell`/`SortBtn` (`src/Transactions.jsx`) eram declarados dentro do componente da tabela. Toda vez que o pai re-renderiza, o React ve um "tipo" de componente novo (mesmo com o mesmo nome/corpo) e desmonta+remonta a instancia — qualquer `ref`/`e.currentTarget` capturado nela em um clique anterior fica orfao. Sintoma real: o popover de header (que guarda o elemento clicado como anchor pra calcular posicao) fechava sozinho toda vez que o usuario marcava um checkbox de filtro dentro dele, porque marcar o checkbox disparava um re-render do pai, que remontava o header, que zerava o `rect` do anchor. Passou pela auditoria porque o bug so aparece em interacao real no browser (build/testes nao renderizam React de verdade) — mesma familia de risco da licao do TDZ (v1.10.1). Regra: componentes pequenos que precisam de identidade estavel entre renders do pai devem ser funcoes de render (`renderX(...)` chamada no JSX) ou definidos fora do componente pai, nunca `function X() {...}` dentro do corpo de outro componente.
- **`position: fixed` dentro de um ancestral com `overflow` diferente de `visible` e clipado no iOS Safari — usar `createPortal` em `document.body` para qualquer popover/tooltip que precise escapar de um container com scroll (set/2026, v1.20.1)** — `HeaderPopover` (`position: fixed`) vivia dentro do `ScrollHintTable` (`overflowX: auto`), e no iOS Safari um ancestral com overflow cria um novo containing block que trunca o `fixed` — o popover era cortado na borda do container mesmo com coordenadas de tela corretas. Regra geral pro projeto (inline-styles-only, sem CSS global): qualquer elemento `position: fixed` que deva se sobrepor a QUALQUER conteudo da pagina, nao so ao pai imediato, deve ser renderizado via `createPortal(elemento, document.body)` — nunca assumir que `position: fixed` "sempre escapa do layout" sem checar os ancestrais por `overflow`/`transform`.
- **Um fix de safe-area/clipping num componente nao se propaga automaticamente para componentes irmaos com o mesmo bug (set/2026, v1.20.2)** — o `HeaderPopover` de Transactions ja tinha sido corrigido (portal + clamp) na v1.20.1, mas `ImportModal`, `confirmBulkDelete`, `AllocationCSVImportModal`, `alertModal`, o painel de Alerts e o `FilterMultiSelect` de Dividends continuavam com padding fixo em px ou `position: absolute` sem clamp — cada um e um componente separado (convencao de duplicar componentes pequenos por arquivo, ja documentada varias vezes neste doc), entao corrigir um nao corrige os outros. Regra: ao corrigir um bug de layout/safe-area, grep pelo MESMO padrao (`padding: <numero fixo>`, `position: absolute` em popover, `marginTop: <numero fixo>`) no resto do codebase antes de considerar o fix completo — nao esperar o usuario reportar cada ocorrencia separadamente.

-----

## 📝 Como Atualizar Este Documento

`docs/CONTEXT.md` e `docs/Features_Roadmap.md` vivem no repo. Atualizá-los via Claude Code diretamente — commitar junto com o PR da feature ou num PR separado de docs.

**Prompt padrão para Claude Code:**
> "Atualize `docs/CONTEXT.md` e/ou `docs/Features_Roadmap.md` refletindo o que foi feito nesta session. Commitar no mesmo PR ou abrir PR separado de docs."

**Não criar `Handoff-v4`, `Handoff-v5`…** — GitHub já versiona.

## Fidelity Sync — dedupe semântico de trades legados (set/2026, v1.19.5)

**Sintoma:** o sync voltava a oferecer as compras de 21/08, junto das compras novas de 22/09. As linhas antigas tinham sido importadas por CSV/manual antes da integração SimpleFin e, por isso, não possuíam `simplefinId`. O guard de `reconcileTrades` só reconhecia IDs iguais. Ele agrupava a linha antiga e a nova, repartia entre ambas o delta atual do snapshot de holdings e o merge append-only de `:fidelity-pending` preservava candidatos antigos já staged.

**Regra corrigida:** `pruneSemanticallyMatchedTrades` é um helper puro e compartilhado. `simplefinId` continua sendo a identidade forte e prioritária; o fallback semântico só pode comparar contra uma transação live legada sem ID. IDs presentes e diferentes provam que são eventos distintos, mesmo com dados econômicos idênticos. Para o live legado, o matcher usa `ticker + side + date + total econômico`, sempre positivo. O total aceita tanto `qty * price` quanto o fluxo canônico com fee (`buy = qty * price + fee`; `sell = qty * price - fee`), comparado em centavos com tolerância máxima de um centavo. O matching é um multiset consumível e escolhe primeiro a menor diferença: uma transação live só elimina uma ocorrência semanticamente equivalente, sem engolir uma segunda compra legítima do mesmo dia.

**Pontos de aplicação:** `reconcileTrades` remove as linhas já live antes do caminho qty/feed, do agrupamento e do rateio do delta. Portanto elas não recebem qty, não distorcem o delta remanescente e não marcam `consumedTickers`; somente os trades realmente novos fazem isso. O endpoint `api/fidelity-pending.js`, em `handleSync`, aplica o mesmo helper à fila existente antes do merge, limpando retroativamente candidatos obsoletos do blob append-only e mantendo candidatos de data/valor diferentes.

**Validação:** os 103 testes de `test/simplefin-map.test.mjs` cobrem a regressão real 21/08 + 22/09, prioridade por ID, valor diferente, multiset/menor diferença, arredondamento e fee, limpeza de staged e supressão do candidato bruto via `consumedTickers`. Todas as suites e o build também passaram. Nenhuma mudança foi feita em `SIMPLEFIN_WINDOW_DAYS`, `dupKey` ou no guard de snapshot lag.

## Fidelity Sync — staging deixa de ser append-only + janela de matching por dias + reconhecimento de CD/bond sem ticker (set/2026, v1.19.6)

**Sintoma:** mesmo depois do fix append-only-com-poda da v1.19.5, o staging do Fidelity Import continuava mostrando pares por ticker com preço idêntico — tanto as linhas legadas 21/08-04/09 (que já tinham entrado no live sem `simplefinId`) quanto as linhas novas de 22/09 (delta de snapshot repartido proporcionalmente) — e o sync reportava "+0 trades" mesmo com dado fresco. Em paralelo, uma compra de CD ("YOU BOUGHT FACT SHEET TO FOLLOW VERSABANK ... CD 4.85000% 09/24/2032 (Cash)") caía em Unmapped por "no ticker", enquanto o bond buy sintetizado a partir do snapshot (ticker `20320924485`, data = data do balance, não a data real do trade) era staged separadamente — dois candidatos pro mesmo evento, nenhum correto.

**Causa raiz 1 — staging append-only de verdade:** `handleSync` pulava qualquer linha fresca cujo `simplefinId` já estivesse staged, então re-derivações corrigidas (ex: o próprio fix da v1.19.5) nunca substituíam a linha velha já gravada no Redis. Fix: novo helper puro e exportado `mergeStagedTrades(staged, fresh, { liveTx, seenTradeSourceIds })` em `lib/simplefin-map.js`. `mapSimplefinPayload` passou a retornar `seenTradeSourceIds` (ids das linhas de trade-description no payload atual). Uma linha staged com `source === "simplefin"` é tratada como estado derivado — e portanto substituível pela saída fresca — quando seu id está em `seenTradeSourceIds` OU tem prefixo `sfbond-buy:`/`sfstock-delta:` (sintéticas, sempre recalculáveis); as demais (fora da janela de 44 dias, sem id) são preservadas e só podadas contra o live. `added` no relatório do sync conta só ids que não estavam staged antes — não reconta linhas substituídas. Novo `tradeDupKey` exportado; `api/fidelity-pending.js` passou a importar em vez de duplicar a lógica de `dupKey`.

**Causa raiz 2 — matching semântico exigia data exata:** o `date` postado pelo SimpleFin pode ser a data de liquidação (settlement), não a data do trade do CSV — as duas frequentemente diferem por 1-3 dias. Fix: a chave de matching (herdada da v1.19.5) passou de `ticker+side+date+total` para `ticker+side` com `|Δdias| <= 3` dias corridos; tolerância de 1 centavo no total mantida; ordenação por menor diferença de centavos e depois por menor gap de dias. Risco aceito conscientemente: duas compras distintas do mesmo ticker dentro de uma janela de 3 dias com total idêntico em centavos colapsam num match errado — não observado em produção, documentado como trade-off.

**Causa raiz 3 — CD/bond sem `(TICKER)` na description:** linhas de compra de CD vêm sem parênteses de ticker, então o parser de trade genérico não reconhecia nada pra extrair. Fix: `reconcileTrades` agora extrai o prefixo `YOU BOUGHT [FACT SHEET TO FOLLOW]` + o texto restante (sem depender de parênteses), passa por `extractBondMeta` → `generateSyntheticBondTicker` e monta `bondTradeLinks`. `mapSimplefinPayload` roda `reconcileTrades` **antes** de `bondBuyTransactions`, enriquecendo o bond buy já sintetizado a partir do snapshot com a data real do trade (em vez da data do balance), `qty = amount/1000`, `price = 1000`, mantendo `simplefinId: sfbond-buy:<descKey>`. Se o live já tiver a compra Bank Bonds correspondente (mesmo ticker sintético ou mesmo par cupom+vencimento), o evento é silenciosamente resolvido; sem holding correspondente no snapshot da conta (lag), a linha vai pra Unmapped com o motivo "bond/CD purchase recognized (...) but no matching Bank Bonds holding in this account's snapshot yet -- re-sync later or enter manually" em vez de "no ticker". Venda de bond/CD não foi alterada.

**Pendência de operação:** a linha de CD em Unmapped já staged ANTES deste fix não é removida automaticamente (Unmapped continua append-only por design, ver v1.17.x/v1.18.x) — o usuário precisa dar Dismiss nela manualmente uma vez. O próximo "Sync Fidelity" reconstrói o staging de trades do zero; se as linhas 21/08-04/09 voltarem a aparecer, significa que o live diverge do total do SimpleFin em mais de 1 centavo ou mais de 3 dias — nesse caso inspecionar `GET /api/fidelity-pending` vs as linhas live diretamente.

**Validação:** `test/simplefin-map.test.mjs` 116/116 (13 casos novos cobrindo `mergeStagedTrades`, janela de 3 dias e reconhecimento de CD sem ticker). Todas as 8 suites do projeto e o build passaram.

## Fidelity Sync — remocao de `stockPositionDeltas`, fim do rateio proporcional, `isAlreadyCoveredByLiveRecord` e `rawFields` em toda linha (set/2026, v1.20.0, merge `0b11ab1` em `main`, commits `76ef9b4`+`04a8d8c`)

**Sintoma:** mesmo depois da v1.19.6, o sync continuava trazendo as compras de agosto (08-21) e dividindo o delta de cotas do snapshot entre 08-21 e 09-22 — o mesmo tipo de duplicata que a v1.19.5/v1.19.6 resolveram para trades legados importados por CSV/manual, agora acontecendo com trades que tinham sido aprovados a partir de um candidato `stockPositionDeltas` (v1.14.0).

**Causa raiz:** as compras de agosto em live tinham sido aprovadas a partir de candidatos `stockPositionDeltas` — `simplefinId: sfstock-delta:<accountId>:<ticker>:<sharesNew>`, `date` = as-of do snapshot (nao a data real do trade), `price` = custo medio da posicao (nao o preco real). Quando o dado factual chegou depois (a transacao `YOU BOUGHT` real do feed SimpleFin), nem o `simplefinId` (formato `sfstock-delta:...` nunca bate com um trade real) nem o matcher semantico da v1.19.5/v1.19.6 (`ticker+side+data+total`, dentro de +-3 dias, so contra live SEM id — e o live tinha id `sfstock-delta:...`) reconheciam os dois eventos como a mesma compra. O sync voltava a oferecer "a mesma" compra pra sempre.

**Decisão do usuário:** nada de estimativa por diferença de cotas daqui pra frente — só dado factual do SimpleFin (trade real do feed) ou do CSV Fidelity. Fecha definitivamente essa classe de bug em vez de mais um remendo no matcher.

**Mudanças em `lib/simplefin-map.js`/`api/fidelity-pending.js`:**

- **(1) `stockPositionDeltas`, `avgCostPerShare` e `consumedTickers` removidos por completo.** Nenhuma linha `simplefinId: sfstock-delta:...` é mais gerada; linhas já staged com esse prefixo são limpas pelo `mergeStagedTrades` já existente (v1.19.6, que trata prefixos sintéticos como sempre substituíveis). **Consequência aceita:** uma posição nova cujo ticker nunca aparece como `YOU BOUGHT`/`YOU SOLD` no feed (só como diferença de `shares` no snapshot de holdings) deixa de ser detectada automaticamente — precisa entrar via CSV Fidelity ou lançamento manual.
- **(2) `reconcileTrades` para de fazer rateio proporcional.** Antes (v1.19.0): ticker com 2+ trades não resolvidos na mesma janela tinha a `qty` do delta agregado rateada proporcionalmente a `|amount|` de cada linha (residuo no último item) — uma estimativa. Agora: ticker com **mais de um** trade não resolvido do mesmo ticker na janela → **todos** vão inteiros para Unmapped, com o motivo "more than one trade for this ticker in this window — import the Fidelity CSV or enter manually". Ticker com um **único** trade não resolvido continua pelo caminho exato, sem estimativa: `qty` = cotas do snapshot menos a qty já conhecida, `price = |amount| / qty` (dado real do trade, não custo médio). O caminho de qty/price estruturados do feed (quando presentes) continua tendo precedência sobre o delta de holdings.
- **(3) Nova regra de cobertura `isAlreadyCoveredByLiveRecord`.** Pula um trade do SimpleFin (não gera candidato nem `unmapped`) quando já existe um trade live do MESMO ticker e **MESMO side**, com `date >= ` à data do trade do feed, e `simplefinId` vazio ou com prefixo `sfstock-delta:` (sinaliza CSV, lançamento manual, ou resíduo da estimativa legada v1.14.0-v1.19.x). **Exigir o mesmo lado foi achado do auditor na rodada 1:** sem essa checagem, uma venda (`sell`) manual já registrada no live cobria/suprimia silenciosamente uma compra (`buy`) do feed que nunca tinha sido lançada — perda silenciosa de dado, mais grave que o bug original que a feature resolve.
- **(4) `rawFields` (diagnóstico) passou a acompanhar TODA linha de trade do SimpleFin, não só as que sobram como `unmapped`.** Objetos aninhados em até 1 nível viram JSON truncado; limite de 30 chaves (antes 20, só nas não resolvidas). Novos campos `feedQtyField`/`feedPriceField` quando o feed efetivamente traz qty/preço estruturados nessa linha — mantém a suposição "o feed algum dia manda qty/price" falsificável mesmo para linhas resolvidas pelo caminho de delta, já que a Camada 1 especulativa (que lia esses campos) foi removida do código nesta mesma entrega.
- **UI (`src/Transactions.jsx`):** tocar numa linha do Fidelity Import (Trades) ou Unmapped expande notes completas + `rawFields` — sem depender de hover/`title` (constraint iPhone-only). `approve` remove esses campos de diagnóstico antes de gravar a transação em live (não polui o log de transactions do usuário).

**Testes:** `test/simplefin-map.test.mjs` 112/112 (suite líquida menor que os 116 da v1.19.6 — os testes específicos de `stockPositionDeltas`/rateio foram removidos junto com o código, não substituídos 1:1). Demais suites e `npm run build` verdes.

**Auditoria:** 2 rodadas. Rodada 1 reprovou por `isAlreadyCoveredByLiveRecord` não checar o lado (item 3 acima); rodada 2 aprovou.

**Pendência de operação:** nenhuma nova além das já conhecidas de append-only em Unmapped (v1.19.x) — não houve migração retroativa de linhas `sfstock-delta:` já staged (o `mergeStagedTrades` já as limpa no próximo sync, por prefixo).

## Popover de header da tab Transactions — clipping no iOS Safari + fechamento indevido ao marcar checkbox + filtros em cascata (set/2026, v1.20.1, merge `dc77e04`)

**Sintoma:** o popover de sort/filter de cada coluna da tabela de Transactions (`HeaderPopover`) era cortado pela borda do container com scroll horizontal no iOS Safari, e fechava sozinho toda vez que o usuário marcava um checkbox de filtro (ex: selecionar um ticker) antes de conseguir marcar um segundo.

**Causa raiz 1 — clipping:** `HeaderPopover` usa `position: fixed`, renderizado inline dentro do `ScrollHintTable` (`overflowX: auto`). No iOS Safari (diferente de Chrome desktop), um ancestral com `overflow` diferente de `visible` cria um novo containing block que trunca elementos `position: fixed` filhos na borda do próprio ancestral — o popover parecia "cabido" no espaço do container em vez de flutuar livremente sobre a página.

**Causa raiz 2 — fechamento ao marcar checkbox:** `HeaderCell`/`SortBtn` eram declarados como componentes React (`function HeaderCell() {...}`) DENTRO do componente da tabela. React trata uma função-componente redeclarada a cada render do pai como um "tipo" novo, e desmonta/remonta a instância correspondente — inclusive quando o único motivo do re-render é o próprio usuário marcando um checkbox dentro do popover que aquele header abriu. O `anchor` do popover (guardado via `e.currentTarget` no clique que o abriu) ficava órfão nesse remount, e o cálculo de posição lia um `rect` zerado, que o código interpretava como "clique fora" e fechava o popover.

**Fix (`src/Transactions.jsx`):**

- **(1)** `HeaderPopover` migrado para `createPortal(elemento, document.body)`. Largura `min(240, window.innerWidth - 16)`; posição horizontal clampada contra a viewport (nunca sai da tela em telas estreitas); `maxHeight` limitado ao espaço vertical disponível abaixo do anchor até a borda da viewport (com scroll interno se o conteúdo do popover for maior).
- **(2)** `HeaderCell`/`SortBtn` viraram funções de render (`renderHeaderCell(...)`/`renderSortBtn(...)`, chamadas diretamente no JSX do `<thead>`) em vez de componentes — nenhum remount entre renders do pai. Fallback de resolução do anchor via atributo `data-col-header` no elemento (permite reconectar a referência mesmo se o nó de DOM original mudar). `closePopover` estabilizado com `useCallback` (identidade estável entre renders, evita recriar o listener de click-outside a cada render). O listener global de click-outside passou a ignorar cliques em qualquer elemento `[data-col-header]` — sem essa exceção, tocar de novo no MESMO header pra fechar o popover disparava o listener de click-outside (fecha) e, na sequência, o handler de click do próprio header (reabre), produzindo um flicker fechar-reabrir.
- **(3) Filtros em cascata:** as opções de checkbox exibidas em cada coluna (`side`, `ticker`, `assetClass`, `date`) passaram a derivar das transações já filtradas pelas OUTRAS colunas, nunca pelo filtro da própria coluna — sem essa regra, marcar um filtro faria as opções ainda não selecionadas da mesma coluna sumirem da lista antes do usuário poder alterná-las. O próximo `Set` de seleção de uma coluna é sempre construído a partir de `fullOptions` (todas as opções possíveis, ignorando o filtro local), não da lista já cascateada. Semântica de seleção: `"All"` = `Set` vazio; `"None"` = `Set` contendo o sentinela `FILTER_NONE_SENTINEL`; um valor está marcado quando `selecionados.size === 0 || selecionados.has(opt)`.

**Testes:** sem suite Node cobrindo este arquivo (é lógica de UI/DOM, não pure function) — `npm run build` verde.

**Pendência:** validação visual no iPhone real pelo usuário — a correção do clipping (item 1) foi implementada e revisada por leitura de código, sem device de teste disponível durante a sessão.

Ver também: `padding-top` do container raiz (`App.jsx`) ajustado na mesma sessão para `max(72px, calc(36px + env(safe-area-inset-top)))`, por causa da Dynamic Island/blur do topo do Safari — mudança independente do popover, mesmo commit/merge.

## Fix de safe-area em pop-ups/modais/dropdowns (set/2026, v1.20.2, merge `1817cce`)

**Motivação:** pedido do usuário após screenshot do `ImportModal` (Tab Transactions) mostrando o header do modal cortado sob o blur da Dynamic Island — o mesmo tipo de bug já corrigido para o `HeaderPopover` na v1.20.1, mas ainda presente em outros overlays/popovers do app que não passaram por aquele fix.

**Overlays de modal — padding com safe-area nos 4 lados, `boxSizing: border-box`, fallback `0px` sempre presente:**

- `ImportModal` (`src/Transactions.jsx`) — causa raiz do bug reportado: overlay com `padding: 20` + `marginTop: 20` fixos, sem `env(safe-area-inset-*)`.
- `confirmBulkDelete` (`src/Transactions.jsx`).
- `SplitModal` (`src/Transactions.jsx`) — componente morto (sem instância renderizada desde a PR #105), corrigido só por consistência de código, sem efeito visível.
- `AllocationCSVImportModal` (`src/App.jsx`) — padding com safe-area + `maxHeight` descontando os insets.
- `alertModal` (`src/App.jsx`) — padding com safe-area + `overflowY: auto`.
- Painel de Alerts (`src/App.jsx`) — `left`/`right`/`bottom` com safe-area.

**Popover flutuante — `FilterMultiSelect` (`src/Dividends.jsx`):** usava `position: absolute` sem clamp, o que cortava ou empurrava o popover pra fora da tela perto das bordas. Trocado para `position: fixed`, posição calculada via `getBoundingClientRect()` do trigger, clamp horizontal `Math.max(8, Math.min(rect.left, window.innerWidth - W - 8))`, largura `min(200px, calc(100vw - 16px))`, reposicionamento em `resize`/`scroll` (capture). Sem portal (diferente do `HeaderPopover` da v1.20.1) — a lógica de click-outside não precisou mudar.

**Padrão registrado para o resto do app (ver Decisões Técnicas):** todo overlay/modal novo usa padding com `env(safe-area-inset-*)` (com fallback `0px`) nos 4 lados; todo popover/dropdown flutuante usa `position: fixed` + clamp horizontal contra `window.innerWidth` — atenção que `fixed` quebra sob ancestral com `transform`/`filter`/`backdrop-filter` (nesse caso, portal em `document.body`, como no `HeaderPopover`).

**Testes:** sem suite Node cobrindo estes arquivos (lógica de UI/CSS, não pure function) — `npm run build` verde.

**Pendências (ver `docs/Features_Roadmap.md`):**
- Validação no iPhone real pelo usuário pós-deploy.
- Menu "Change class ▾" (`src/Transactions.jsx` ~linha 1675, `position: absolute; right: 0`) não alterado — candidato a clamp se houver corte.
- `AllocationCSVImportModal` usa `100vh` no `maxHeight`; considerar `100dvh`.
- `ImportModal` perdeu um pouco de folga vertical em telas sem notch (20px vs ~40px antes) — cosmético.


## SimpleFin - dados e avisos restritos a Fidelity (out/2026, v1.20.7, merge `bfc457f`)

**Problema:** o Sync exibia avisos de autenticacao de Advancial Federal Credit Union e Apple Card, embora essas contas nao fossem usadas pelo aa-findocs. Os dados ja eram filtrados no mapper, mas todos os `payload.errors` viravam `lastError`.

**Mudanca:** `lib/simplefin-filter.js` descarta contas nao Fidelity antes do mapper, mantendo a defesa `isFidelityOrg` interna. Remove somente o formato reconhecido `Connection to <instituicao> may need attention. Auth required` quando a instituicao nao e Fidelity; preserva mensagens Fidelity, globais e desconhecidas. `api/fidelity-pending.js` aplica a politica no sync e na normalizacao de `lastError` legado, cobrindo GET do staging, status e sync sob throttle sem novo fetch ou espera de seis horas. Nenhuma mudanca no historico live, janela de datas, throttle, endpoints ou env vars.

**Validacao e entrega:** 112 testes do mapper e 7 novos testes de filtro/endpoint aprovados, alem de parse esbuild e build antes/depois do merge. Novos testes: `node --experimental-test-module-mocks test/simplefin-filter.test.mjs` (Node 24). Auditoria aprovada; merge e push em `main` concluidos em 30/out/2026 (`bfc457f`, implementacao `0655afc`). Deploy automatico da Vercel esperado, sem verificacao de producao nesta sessao. Nenhuma pendencia nova.

- v1.22.1: legenda e tooltip usam "Value + Income"; popup inclui Total Gain = valor com renda liquida acumulada menos capital investido.
