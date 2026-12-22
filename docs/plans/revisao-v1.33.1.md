# Plano de melhorias do aa-findocs

> **Revisão histórica da v1.33.1.** Os números de linha e as medições originais se referem ao commit avaliado. Consulte o [contexto da v1.34.0](../CONTEXT.md), o [histórico de entregas](../CHANGELOG.md) e as [validações pendentes](../Features_Roadmap.md) para acompanhar a implementação.

**21 de dezembro de 2026 · v1.33.1 · revisão local de `f357014`**

**Minha recomendação é começar pela integridade da carteira.** A primeira entrega deve impedir que dados de uma conta apareçam em outra. Em seguida, proteger gravações e corrigir duas situações que podem afetar decisões financeiras. Uma compra pode sumir da fila de importação e a valorização do dia pode desaparecer quando uma posição é zerada.

A primeira funcionalidade nova que eu priorizaria é um **fechamento mensal conciliado**. Ele responderia em uma tela quanto entrou de dinheiro novo, quanto veio de renda e quanto o mercado e o câmbio contribuíram. A mesma base permitiria acompanhar a independência financeira sem confundir vendas e aportes com renda.

## Ordem de execução

| Ordem | Entregas independentes | Critério para avançar |
|---|---|---|
| 1 · Conter riscos | S1 · Isolar contas e proteger a tela. S2 · Confirmar que o login Google foi emitido para este app. O1 · Corrigir o rótulo do backup. | Uma conta vazia permanece vazia. Sair elimina o acesso local. O app identifica o conteúdo da cópia. |
| 2 · Preservar o histórico | O2 · Gravações atômicas. F1 · Identidade das operações. F2 · Retorno na venda total. | Os testes de concorrência, importação e venda passam com dados sintéticos. |
| 3 · Consolidar segurança e experiência | O1 · Restauração completa. S2–S3 · Sessão e APIs. D1–D3 · Uso no celular. F3–F4 · Câmbio, cobertura e cache. O3 · Entrega reproduzível. | Login e troca de conta funcionam, tarefas críticas cabem na tela e números incompletos ficam identificados. |
| 4 · Evoluir o produto | F5 · Fechamento mensal. F6 · Metas e simulação. O4 · Simplificação contínua. | O fechamento explica a variação do patrimônio e destaca diferenças ainda sem explicação. |

**Primeira entrega sugerida.** Começar pelo S1 com um teste de troca de usuário e um de rede indisponível. A correção é independente da nova sessão. Fazer O2, F1 e F2 em mudanças separadas, cada uma com seu teste de regressão. A restauração completa só condiciona a migração dos identificadores, sem atrasar essas correções.

**P0** indica correção prioritária. **P1** indica a etapa seguinte. **P2** indica uma evolução de produto. Estimativas por item para uma pessoa, incluindo testes locais, sujeitas à validação das migrações e dos serviços externos. **P** equivale a até um dia, **M** a dois ou três dias e **G** a quatro a sete dias. Dividir itens grandes em entregas menores. As prioridades consideram o uso pessoal com mais de uma conta possível e foco no iPhone.

## Evidências que mudam a prioridade

| Teste local com dados fictícios | Observado na v1.33.1 | Resultado esperado |
|---|---|---|
| Duas edições partem da mesma versão de Holdings ou Transactions | As duas retornam sucesso. Só a segunda edição permanece. | Uma gravação aceita e um conflito com opção de reaplicar a edição. |
| A leitura anterior falha e a escrita seguinte está disponível | Transactions confirma a gravação e substitui os juros e os splits omitidos por listas vazias. | Interromper a gravação e preservar o registro anterior. |
| Duas compras no mesmo dia, mesmo ativo e quantidade, preços 100 e 101, IDs do provedor distintos | `mergeStagedTrades` reduz as duas operações a uma pendência. | Duas operações para revisão. Repetir a sincronização conserva as mesmas duas. |
| Dois ativos de US$ 100. Um fecha a US$ 110 e é vendido integralmente no fechamento. O outro fica estável. | O retorno diário fica em 0%. Com venda de 99% da posição, fica em 5%. | **+5%** nos dois casos pela convenção diária atual. A variação é US$ 10 sobre US$ 200. |
| Mesma compra de R$ 570 ao recalcular um mês passado | O realizado muda de US$ 114 para US$ 95 ao trocar a taxa de 5 para 6 reais por dólar. | Preservar a conversão da data da operação. Identificar estimativas. |
| Alteração de Stocks para Real Estate com os outros campos iguais | Composition e Dividends retornam Stocks com o cache preenchido e Real Estate com o cache vazio. | A alteração vale no próximo carregamento dos dois cartões. |

Esses resultados foram reproduzidos em funções do projeto ou em rotas com serviços simulados. Os riscos abaixo identificados por inspeção de código não demonstram que houve incidente ou perda em produção.

## 1. Cybersecurity

### S1 · P0 · M · Separar contas e proteger o modo oculto

- **Risco no código.** A carteira fica na chave local única `holdings`. Sair remove a credencial, mas preserva essa chave. Se o servidor da conta seguinte vier vazio, a rotina de migração pode enviar a carteira anterior para a conta nova. Uma resposta 403 também pode cair no fluxo de leitura local. Ver [login e logout](../../src/App.jsx#L1442), [carregamento e migração](../../src/App.jsx#L1726) e [salvamento automático](../../src/App.jsx#L1864).
- **Mudança.** Desativar a migração automática de conteúdo sem dono conhecido. Oferecer recuperação explícita do legado após verificar o proprietário. Manter Redis como referência, associar todo cache privado a um identificador opaco e limpar dados em memória, navegador e requisições pendentes ao sair. Tratar 401 e 403 como perda de acesso. Bloquear gravação automática após leitura incompleta.
- **Privacidade visual.** A notificação de atualização de [Cash](../../src/App.jsx#L2649) interpola o saldo diretamente. Aplicar a máscara também a avisos, nomes acessíveis, dicas e erros. Oferecer opção de ocultar quantidades, hoje visíveis mesmo com os valores monetários escondidos.
- **Aceite.** Ao alternar entre duas contas fictícias no mesmo navegador, nenhuma posição, alerta, sugestão ou gravação atravessa a troca, inclusive com rede indisponível ou resposta atrasada. Testar também duas abas abertas.

### S2 · P0 · P para validar o login, P1 · G para a sessão revogável

- O [cliente](../../src/App.jsx#L1457) persiste o token Google ou a senha em `localStorage`. A [chave de alertas](../../src/App.jsx#L68) usa parte da senha. O [servidor](../../lib/auth.js#L65) só verifica se o token se destina a este app quando o identificador do cliente está configurado.
- **Correção imediata.** Recusar login Google sem a identificação do aplicativo e exigir audiência e expiração válidas. Testar com configuração ausente e com a configuração correta. A configuração efetiva em produção não foi inspecionada.
- **Sessão revogável.** Validar o login no servidor com biblioteca mantida, audiência obrigatória, emissor, expiração e identidade verificável. Vincular o `sub` do Google a uma conta interna estável. Usar sessão opaca com expiração, revogação e cookie `HttpOnly`, `Secure` e `SameSite` compatível com o login. Conferir origem e proteger as escritas contra CSRF. Seguir o [guia do Google](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token) e as orientações da OWASP para [sessões](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) e [CSRF](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html).
- **Migração.** As [chaves atuais](../../lib/auth.js#L126) dependem do e-mail ou da senha. Mapear e verificar cada carteira separadamente antes de trocar o identificador ou aposentar a senha de contingência. Preservar a recuperação da conta. Não fundir carteiras por suposição.
- **Aceite.** Nenhuma senha ou token Google em armazenamento acessível ao JavaScript. Sessão revogada perde acesso na requisição seguinte. Configuração Google ausente impede aquele método de login. Contagem de registros e totais continuam iguais depois da migração.

### S3 · P1 · M · Limitar acesso e exposição nas APIs

- As 11 rotas usam a autenticação compartilhada. A [sincronização](../../api/fidelity-pending.js#L198) exige administrador e lê uma conexão global. Caso exista um segundo administrador, vincular o feed ao proprietário antes de habilitá-lo. Obter o papel do usuário da sessão no servidor e dispensar a [lista de administradores no HTML](../../index.html#L11).
- Separar **revogar acesso** de **apagar dados** em [Manage Users](../../api/users.js#L71). Invalidar a lista em cache e bloquear no servidor a exclusão de usuários ainda autorizados pela configuração. Exigir confirmação específica para exclusão definitiva.
- Validar esquema, datas, moedas, IDs, tamanho do lote e limites por usuário antes de acionar provedores. Usar `private, no-store` nas respostas financeiras, preservar cache de cotações públicas e padronizar erros sem devolver [trechos de respostas externas](../../api/perf-history.js#L105). Usar a [referência de segurança de APIs da OWASP](https://cheatsheetseries.owasp.org/cheatsheets/REST_Security_Cheat_Sheet.html).
- **Aceite.** Testar visitante, convidado, proprietário e outro administrador. Dados e conexão permanecem separados. Revogar mantém o histórico. Uma entrada inválida falha antes da consulta externa e da escrita.

## 2. Design e acessibilidade

Manteria a base escura, o destaque dourado, a versão no cabeçalho, os cartões recolhíveis, o seletor Total/Ex-DELL e o padrão de ajuda pelo **ⓘ**. O maior ganho vem de tornar visíveis a próxima ação e o alcance dos números.

### D1 · P1 · P · Corrigir cortes e legibilidade

- **Contributions.** Em 320 px úteis, o botão Add começa em 321 px e o cartão termina em 304 px. Em 375 px, parte do botão fica cortada. Dividir a [linha de extras](../../src/AporteQuinzenal.jsx#L956) em duas linhas quando faltar espaço. Dar nomes acessíveis aos campos e restaurar foco visível.
- **Leitura.** O texto secundário `#5a5f69` tem contraste de **2,83∶1** sobre `#13161b`. Usar o tom existente `#8a8f99` nos rótulos essenciais eleva a relação a **5,59∶1**. Os textos principais e o dourado já têm bom contraste. Evitar rótulos críticos de 9 px e remover a restrição de zoom do [viewport](../../index.html#L5).
- **Aceite.** Sem corte de ações de 320 a 430 px e com texto ampliado a 200%. Verificar as áreas seguras do Safari. Alvo interno de 44 × 44 px para ações frequentes, ampliando a área de toque sem ampliar o ícone. A [WCAG 2.2](https://www.w3.org/TR/WCAG22/#target-size-minimum) usa 24 × 24 px com exceções no nível AA e [4,5∶1 para texto comum](https://www.w3.org/TR/WCAG22/#contrast-minimum).

### D2 · P1 · M · Navegar e conferir uma operação no celular

A [barra de seis abas](../../src/App.jsx#L3893) esconde Transactions e Contributions na abertura em telas estreitas. No teste com 375 px úteis, o rebalanceamento começou a 1.128 px do topo. A [tabela de operações](../../src/Transactions.jsx#L1858) media 900 px em uma área de 356 px. O valor da operação ficava fora da tela.

- Testar navegação inferior com **Holdings · Transactions · Contributions · Mais**. As outras três telas ficam em Mais, com o destino ativo identificado. Preservar a barra atual no desktop. A ordem proposta é uma hipótese a validar com o uso.
- No celular, mostrar uma lista compacta de operações. Ao expandir a linha, revelar preço, taxa, classe, notas, vínculo fiscal e edição. Manter filtros, seleção em lote e a tabela completa como opção. Exibir [valores líquidos por moeda](../../src/Transactions.jsx#L2300) junto aos filtros. Mostrar quantidade líquida por ticker quando há ativos diferentes.
- Em Holdings, colocar um atalho para o aporte da quinzena e alertas com ação junto ao total. O [horário mais recente](../../src/App.jsx#L3853) pode mascarar uma cotação antiga. Separar o status de gravação do status de preços e do feed da corretora.

**Exemplo de tela compacta com valores ilustrativos**

```text
Holdings                      ◉   ⓘ
Total portfolio           $10,000
6 of 6 prices current         ⓘ

This period                 $800
Planned buys                $750
Remaining                    $50
Review rebalance                ›

Transactions           2 results
Jun 02   AAA   Sell 10    $1,100 ›
Jun 03   BBB   Buy   5      $750 ›
Net purchases              −$350
```

**Aceite.** Encontrar a próxima compra e o histórico em até dois toques, sem descobrir abas por tentativa. Ler data, ativo, direção e valor sem arrastar a tabela. Ocultar valores também na nova lista.

### D3 · P1 · P · Padronizar diálogos

Em [Sync & Import](../../src/Transactions.jsx#L3305), o foco ficou no botão que abriu o modal, Tab chegou ao Export atrás dele e Escape deixou o modal aberto. O X estava sem nome acessível. A ajuda de Contributions passou no teste de abertura, Escape e devolução de foco.

Extrair o comportamento de [InfoDialog](../../src/InfoDialog.jsx) para uma base de diálogo reutilizável, incluindo o tratamento de edições não salvas. **Aceite.** Tab e Shift+Tab mantêm o foco no modal. Escape permite sair com segurança. O leitor de tela anuncia o título e o botão de fechar. Ao sair, o foco volta ao acionador. Seguir o [padrão de diálogo modal do W3C](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/).

## 3. Funcionalidades financeiras

### F1 · P0 · M · Conciliar compras sem perder operações

A [comparação inicial](../../lib/simplefin-map.js#L637) preserva IDs distintos, mas a [montagem da fila](../../lib/simplefin-map.js#L789) e a [aprovação no cliente](../../src/Transactions.jsx#L5555) voltam a usar uma chave de ativo, direção, quantidade e dia. Ela ignora preço, conta e ID do provedor.

- Usar a identidade da origem, conta e ID estável em todo o percurso. Preservar os critérios de data de negociação e liquidação para CSVs antigos. Se não houver identificação segura, apresentar as duas linhas e o motivo da dúvida. Evitar tanto a aprovação duplicada quanto o descarte silencioso.
- Ligar aprovação e remoção da fila a uma operação que possa ser repetida com segurança. Hoje [a atualização da fila pode devolver falso](../../src/Transactions.jsx#L268) mesmo depois de salvar o livro. Confirmar a conclusão somente após reconciliar ambos os estados.
- **Aceite.** Cobrir os dois preços do teste inicial, mesma operação reenviada, CSV seguido de SimpleFin, falha de rede no meio da aprovação e duas contas. Se houver múltiplas contas, consolidar Cash por conta e data. Hoje [cada candidato atualiza o mesmo saldo](../../src/App.jsx#L2632).

### F2 · P0 · M · Corrigir o retorno na venda integral

[computePerformance](../../api/perf-history.js#L291) atualiza as quantidades antes de buscar preços do dia. Um ativo zerado fica fora da lista de preços usada para avaliar a posição anterior. O [teste existente de venda](../../test/perf-history.test.mjs#L82) cobre venda parcial.

Calcular o retorno do dia sobre as posições do fechamento anterior, incluindo as totalmente vendidas, e o valor final sobre as quantidades após as operações. Manter a convenção diária documentada e explicitar como tratar execução diferente do fechamento. Invalidar a versão anterior do cache da série.

**Aceite.** Retorno de +5% no teste inicial. Ao vender a única posição de US$ 100 a US$ 110 no fechamento, preservar a última data, retorno de +10% e posição investida final de zero. Validar também recompra, split, cotação ausente e reflexo no retorno mensal e drawdown.

### F3 · P1 · G · Distinguir patrimônio, retorno e renda

- **Câmbio.** [Contributions](../../src/AporteQuinzenal.jsx#L659) recorre à taxa fixa 5,7 sem cotação e [recalcula meses anteriores](../../src/AporteQuinzenal.jsx#L774). [XIRR e Invested](../../src/Performance.jsx#L2105) usam a taxa atual, uma aproximação documentada em [CONTEXT.md](../CONTEXT.md), linha 1654. Proponho usar câmbio efetivo por operação ou referência histórica datada, com a origem indicada. Reaproveitar a série de câmbio do backend. Se faltar taxa, marcar a parcela como pendente e preservar o último fechamento confiável.
- **Escopo.** Distinguir patrimônio total em Holdings, posições com preço em Performance e patrimônio mensal registrado. O [total de Holdings](../../src/App.jsx#L1901) pode usar zero quando falta preço ou câmbio e [gravar o mês](../../src/App.jsx#L1935) se o restante for positivo. Mostrar quantos ativos foram avaliados e impedir que um total incompleto substitua um completo. Diferenciar títulos a custo de títulos com valor de mercado.
- **Retornos.** A [série Total Return](../../src/Performance.jsx#L417) soma ao retorno de preço a renda acumulada dividida pelo capital inicial. A [ajuda](../../src/Performance.jsx#L2844) exclui renda fixa, embora [o conjunto de eventos](../../src/Performance.jsx#L1751) possa incluir juros. Separar preço, renda líquida nominal e retorno com renda por período. Comparar com SPY em base equivalente e verificar ajustes por proventos para evitar dupla contagem. O [XIRR atual](../../src/lib/analytics.js#L285) usa compras, vendas e valor final. Identificar esse escopo e reservar o XIRR da carteira completa para quando houver fluxos externos confiáveis.
- **Aceite.** O mesmo aporte passado mantém o valor histórico após nova cotação. Uma série de teste com aporte no meio do período, dividendo, retenção e juros reconcilia com cálculo independente. Os [princípios de cálculo de retorno](https://www.gipsstandards.org/standards/gips-standards-for-firms/gips-standards-handbook-for-firms/) e de [comparação com benchmarks](https://www.gipsstandards.org/wp-content/uploads/2023/08/gs_benchmarks_firms.pdf#page=25) do CFA Institute servem como referência metodológica.

### F4 · P1 · P · Atualizar a classe em todas as telas

Incluir a classe e os campos que determinam o resultado nas chaves de [Performance](../../api/perf-history.js#L528) e [Dividends](../../api/dividends.js#L426). Versionar os caches e expirar a cópia da sessão em troca de usuário, revisão do livro ou nova data de mercado. **Aceite.** A troca de Stocks para Real Estate aparece nos dois cartões com cache preenchido e vazio, sem recarregar o app.

### F5 · P2 · G · Fechamento mensal conciliado

Começar com o mês corrente. Usar saldos de abertura e fechamento na mesma moeda, fluxos externos confirmados, renda registrada, custos e variações apuradas dos ativos e do câmbio. Permitir registrar depósitos, retiradas e transferências internas separadamente das compras e vendas. O [plano quinzenal](../../src/lib/contributionCapacity.js) continua medindo execução do orçamento.

| Exemplo fictício em USD | Valor |
|---|---:|
| Patrimônio inicial | 10.000 |
| Depósitos menos retiradas | +800 |
| Dividendos e juros líquidos de retenção | +60 |
| Taxas ainda não descontadas | −10 |
| Variação de preços e de câmbio apurada | +130 |
| Fechamento calculado | **10.980** |
| Fechamento observado | **11.000** |
| Diferença a investigar | **20** |

Ao tocar na diferença, abrir os lançamentos sem correspondência, cotações faltantes ou saldos desatualizados. Não atribuir o resíduo automaticamente a ganho de mercado. **Aceite.** Transferir entre duas contas próprias ou financiar uma recompra com venda interna não aumenta o aporte externo. A diferença só zera quando houver evidência que a explique. Meses com lacunas permanecem provisórios.

### F6 · P2 · M por opção · Novas decisões que o app pode apoiar

| Prioridade | Pergunta do usuário | Primeira versão e critério de aceite |
|---|---|---|
| 1 | Quanto da minha meta de renda já está coberto? | Dividir dividendos e juros líquidos registrados nos últimos 12 meses pela meta anual configurada na mesma moeda. Mostrar meses cobertos e separar vendas, devolução de principal e projeções. Sem meta ou com histórico parcial, sinalizar a limitação. |
| 2 | Como fica a carteira depois deste aporte? | No [Dynamic](../../src/lib/rankedRebalance.js), levar orçamento, gasto e sobra para o resumo. Comparar desvios antes e depois na mesma base, identificar se Cash entra no denominador e mostrar BRL equivalente para compras brasileiras. Preservar o limite vigente por ativo e as exclusões. Simular sem gravar ordens. |
| 3 | Quanto capital vence nos próximos 30, 90 e 365 dias? | Organizar o principal de Bank Bonds por emissor e vencimento usando metadados já registrados. Separar principal de juros recebidos e destacar títulos sem data. Excluir resgates já lançados. |
| 4 | Quais operações fiscais precisam de revisão? | Juntar lotes sem vínculo, recompras, compras recentes e cobertura por conta. Manter a indicação de risco como estimativa. Ativos substancialmente idênticos e operações de outras contas podem escapar da [regra por ticker](../../src/lib/taxHarvest.js#L27). Ver [IRS Publication 550, Wash Sales](https://www.irs.gov/publications/p550). |

## 4. Recuperação, desempenho e manutenção

### O1 · P0 · P para o aviso, P1 · G para a restauração completa

O botão [Export backup](../../src/App.jsx#L2923) salva posições e data. O [CSV de Transactions](../../src/Transactions.jsx#L2377) é separado e não reconstitui juros, splits, todos os identificadores de origem ou preferências.

1. Renomear para **Export holdings** e **Restore holdings**. Antes de uma migração, testar a restauração de uma cópia isolada dos registros persistentes.
2. Criar backup versionado por usuário com posições, operações, moeda, vínculos fiscais, rendimentos, splits, metas, preferências, históricos mensais e decisões de conciliação. Excluir credenciais, respostas brutas, caches e chaves de acesso. Proteger a cópia e declarar o que fica de fora.
3. Exibir uma prévia das diferenças e preservar a versão anterior para desfazer. **Aceite.** Restaurar em conta de teste vazia e comparar IDs, vínculos, quantidades e totais por moeda. Um arquivo inválido ou incompleto mantém o estado atual.

### O2 · P0 · M · Evitar perda de edições

[Holdings](../../api/holdings.js#L61) e [Transactions](../../api/transactions.js#L79) comparam e gravam em etapas separadas. Reutilizar [a operação atômica](../../lib/redis-compare-and-set.js) das [preferências](../../lib/holdings-preferences.js) e exigir uma revisão para cada gravação, incluindo a primeira. Distinguir registro ausente de falha de leitura ou formato inválido. [O Redis documenta a execução atômica de scripts](https://redis.io/docs/latest/develop/programmability/eval-intro/).

Em conflito, manter o rascunho e mostrar o que mudou antes de reaplicar. Estender o mesmo cuidado à fila de importações e aos históricos sujeitos a gravação concorrente. **Aceite.** Repetir os dois primeiros testes da tabela. O resultado da disputa deve ser 200 e 409. A falha temporária deve preservar integralmente o estado anterior.

### O3 · P1 · M · Tornar as entregas reproduzíveis

A [integração contínua](../../.github/workflows/ci.yml) usa Node 20 e `npm install`. O [arquivo de versões das dependências](../../.gitignore#L3) fica fora do repositório. Migrar o CI para Node 24 LTS, verificar a compatibilidade do ambiente de deploy, versionar o lockfile e usar [`npm ci`](https://docs.npmjs.com/cli/v11/commands/npm-ci/). O [calendário do Node.js](https://nodejs.org/en/about/previous-releases) indica que o Node 20 encerrou o suporte.

**Aceite.** Instalação limpa, testes e build reproduzíveis, com cenários das tabelas acima e um teste de navegador em largura estreita. Verificar regressões de autenticação, privacidade e recuperação em cada entrega correspondente. Usar somente dados fictícios.

### O4 · P2 · M por etapa · Reduzir leituras e facilitar manutenção

- [App.jsx](../../src/App.jsx#L345) e as cinco outras telas buscam o livro de transações. Compartilhar a leitura por usuário e revisão, agrupar requisições simultâneas e revalidar ao voltar ao app, importar ou salvar. Preservar a atualização do orçamento entre dispositivos. Medir chamadas e tempo até a primeira interação em conexão móvel antes e depois.
- Extrair primeiro o cliente de API, as funções de transações importadas por [App.jsx](../../src/App.jsx#L12) e o diálogo acessível. Depois carregar a interface de Transactions sob demanda. Acompanhar o pacote inicial, hoje cerca de **135 kB gzip**. Evitar uma reescrita geral.
- Usar o README como índice do estado atual. Separar histórico de versões do backlog, que hoje tem duas seções de pendências. Marcar os [planos antigos de automação](item-38-fidelity-export-automation.md) como substituídos pelo [feed SimpleFin](simplefin-fidelity-feed.md). Preservar as decisões de uso de JavaScript, Redis por usuário, revisão humana de importações e ajuda pelo ⓘ.

## Escopo e limites da revisão

Li as orientações do [projeto](../../CLAUDE.md), o [contexto](../CONTEXT.md), o [roadmap](../Features_Roadmap.md) e os planos de integração. Conferi as regras atuais no código e executei o build e a suíte local com Node 24.16.0. **109 testes aprovados, zero falhas.** Os ensaios adicionais descritos aqui foram avulsos e ainda precisam entrar na suíte.

Revisei as seis abas em Chrome com dados fictícios e APIs simuladas, em desktop e larguras úteis entre 320 e 430 px. Os testes visuais usaram fontes de contingência. As medidas podem variar no Safari. A revisão é defensiva e local. Login Google real, dados da corretora, infraestrutura de produção, restauração real, leitor de tela e iPhone físico ficaram fora da verificação. Não houve deploy, alteração de dados nem mudança de código do app.
