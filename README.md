# aa-findocs

Carteira pessoal em React e JavaScript com APIs na Vercel e dados por conta no Redis. A interface é em inglês. A versão 1.35.0 inclui sete telas. No celular, a barra inferior abre Holdings, Transactions, Contributions, Dividends e Performance. O menu **More** ao lado do título abre Events e Planning.

## Por onde começar

- [Contexto e decisões da versão](docs/CONTEXT.md) explica as regras de cálculo, isolamento das contas e restauração.
- [Histórico de entregas](docs/CHANGELOG.md) e [pendências](docs/Features_Roadmap.md) separam o que já existe das próximas validações.
- [Plano de revisão da v1.33.1](docs/plans/revisao-v1.33.1.md) registra o diagnóstico original e seus critérios de aceite.
- [Feed Fidelity via SimpleFin](docs/plans/simplefin-fidelity-feed.md) descreve a integração. Compras, vendas e rendimentos passam pela fila de revisão.

## Executar e testar

Use Node.js 24 e npm. A suíte de navegador inicia o preview do build em `127.0.0.1:4410`, com contas fictícias e respostas simuladas.

```sh
npm ci
npm test
npm run build
npx playwright install chromium
npm run test:ui
```

`npm run dev` inicia apenas o Vite. Para testar APIs reais em desenvolvimento, use `vercel dev` com um Redis isolado. O cliente e as APIs devem usar a mesma origem. Use HTTPS em ambientes publicados.

## Configuração

| Variáveis | Finalidade |
| --- | --- |
| `REDIS_URL` | Redis compatível com ioredis, TTL, MGET, MSET e scripts Lua para operações atômicas em várias chaves. |
| `VITE_GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_ID` | Mesmo ID do cliente Web, respectivamente no build e no servidor. Habilite a origem do site no Google. |
| `ADMIN_EMAILS` e `ALLOWED_EMAILS` | Listas de e-mails separadas por vírgula. Convites adicionais podem ser geridos em Manage Users. |
| `APP_PASSWORD` | Acesso opcional de contingência, com carteira própria. Alterar a senha muda a chave histórica dessa carteira. |
| `SIMPLEFIN_ACCESS_URL` e `SIMPLEFIN_OWNER_EMAIL` | Conexão opcional da Fidelity. O titular deve ser administrador. Com vários administradores, defina o titular explicitamente. |
| `FINNHUB_API_KEY`, `BRAPI_API_KEY`, `POLYGON_API_KEY` e `TWELVEDATA_API_KEY` | Provedores de mercado, conforme a cobertura usada. |

Somente o ID público do cliente Google usa o prefixo `VITE_`. Configure os demais valores no servidor. Mantenha segredos e arquivos financeiros fora do Git.

## Atualizar e recuperar

1. Antes de atualizar, preserve uma cópia isolada do Redis. Confira o ID do Google nos dois ambientes e valide uma conta de teste com posições e histórico anteriores. O novo login exige uma sessão do servidor.
2. Em **Holdings → Portfolio backup → Download**, guarde o JSON completo em local privado. Os novos arquivos e as cópias de recuperação não têm criptografia. Quem tiver o arquivo poderá ler os dados financeiros.
3. Use **Restore** na conta de origem e confira a prévia. Um arquivo antigo criptografado pede a frase original. Um arquivo antigo de posições substitui apenas as posições e não comprova de qual conta veio. Baixe e verifique a cópia de recuperação antes de confirmar a substituição. Para desfazer, restaure essa cópia pelo mesmo fluxo.
4. Se for necessário reverter a versão publicada, restaure o build e as APIs juntos e valide o estado do Redis antes de permitir gravações. Preserve as alterações feitas desde a cópia. A exportação da carteira exclui credenciais, conexões e dados administrativos.
