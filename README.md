# Programa de escala

Escala de trabalho do Auto Posto. Os funcionários consultam a escala pelo celular, e o administrador marca presença, falta e atestado e vê o resumo da equipe. A equipe edita a escala no Excel e o administrador publica uma cópia em CSV pelo painel.

## Estrutura

```
src/server/              back-end (Node.js, sem dependências externas)
  app.js                 servidor HTTP, rotas da API e arquivos estáticos
  escala.js              consulta das escalas e regra da virada de mês
  importar-escala.js     validação do CSV, prévia e publicação mensal
  publicacoes.js         leitura e gravação de escalas no SQLite local
  presencas.js           presenças e histórico de alterações
  usuarios.js, auth.js   administradores, senhas (scrypt) e sessão
  db.js, migrations/     banco SQLite e migrações em ordem (001_..., 002_...)
src/client/header.jsx    cabeçalho React e navegação responsiva
functions/api/           API de produção no Cloudflare Pages
supabase/migrations/     tabelas, permissões e transações do PostgreSQL
src/web/                 front-end
  index.html, css/, js/  página dos funcionários
  css/tokens.css         cores, tipografia e espaçamentos compartilhados
  admin/                 painel do administrador
  assets/                bundle React gerado pelo build (não versionado)
scripts/                 build, desenvolvimento, criar-admin.js e backup.js
test/                    testes automáticos
```

## Rodar no computador

Precisa de Node.js 22.13 ou mais novo. Instale as dependências do cabeçalho React e do build:

```
npm ci
npm start                                   # compila o cabeçalho e abre http://localhost:3000
npm run dev                                 # recompila React e reinicia o servidor ao editar
npm run criar-admin -- email@exemplo.com "Seu Nome"
npm test
```

O painel fica em `/admin/`. O banco é o arquivo `data/escala.db`, criado sozinho na primeira execução.

O React controla somente o cabeçalho. O comando `npm run build` gera os scripts e estilos da consulta e do painel em `src/web/assets/`. Os estilos já incluem as ilustrações da estrada e da prancheta. Ao iniciar diretamente com `node src/server/index.js`, execute o build antes. No PowerShell que bloqueia scripts, use `npm.cmd` no lugar de `npm`.

## Variáveis de ambiente do servidor Node local

Configure no ambiente da hospedagem: `SESSION_SECRET` (obrigatória em produção, 32+ caracteres), `DATABASE_FILE` (caminho do banco, num disco persistente), `CONFIAR_PROXY=sim` quando estiver atrás de proxy confiável da hospedagem, e `ADMIN_EMAIL`, `ADMIN_NOME`, `ADMIN_SENHA` para criar o primeiro administrador quando o banco está vazio (remova `ADMIN_SENHA` depois).

O servidor não carrega `.env` automaticamente. Para usar esse arquivo localmente, execute `npm run build` e depois `node --env-file=.env --disable-warning=ExperimentalWarning src/server/index.js`.

## API

Pública: `GET /api/escala/meses`, `GET /api/escala/:AAAA-MM`.
Login: `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/eu`.
Administrador: `GET /api/chamada?data=AAAA-MM-DD`, `PUT /api/presencas`, `POST /api/presencas/lote`, `GET /api/equipe?mes=AAAA-MM`.

Para conferir e publicar um CSV, use `POST /api/admin/escala/importar` com `mes` e `csv`. Envie os mesmos dados com `confirmacao` igual à `revisao` da prévia para publicar.

## Atualizar a escala pelo painel

1. Edite o arquivo original no Excel. Com a aba do mês aberta, use **Salvar como → CSV UTF-8 (.csv)** para salvar uma cópia.
2. Em **Admin → Atualizar**, escolha o mês, selecione o CSV e clique em **Conferir alterações**.
3. Revise os nomes incluídos ou removidos, os turnos e os feriados. Clique em **Publicar escala**. Cada CSV representa a escala completa do mês. Uma célula vazia remove o turno anterior daquele dia e uma pessoa ausente no arquivo sai da escala, com as presenças registradas preservadas.

Para atualizar só o fim de um mês já publicado, mantenha o mês completo no CSV e inclua na primeira coluna, acima das datas, a indicação `A partir de 30/12: nova escala`, com a data desejada. Confira o início na prévia. O sistema atualiza os turnos da equipe do arquivo dessa data até o fim do mês, preservando o calendário e os funcionários ausentes do CSV. A primeira publicação inclui o mês inteiro.

O CSV segue o layout atual do Excel: datas na parte superior, dias da semana logo abaixo e nomes na primeira coluna. Mantenha todos os dias do mês, em ordem. O importador aceita dias imediatamente anteriores e posteriores à virada, feriados acima das datas, arquivos separados por ponto e vírgula ou vírgula e o CSV antigo do Excel para Windows. Em datas sem ano, confira o ano escolhido no painel.

A primeira publicação cadastra o mês automaticamente. Se outra pessoa publicar depois da prévia, confira as mudanças novamente. O portal consulta o banco ao abrir a página e ao voltar para a aba. Em uma instalação nova, publique a primeira escala pelo painel. O servidor Node grava as escalas no SQLite local.

## Colocar no ar

O ambiente de produção usa **Cloudflare Pages + Supabase**. O Pages entrega as telas e executa a API de `functions/api/`. O Supabase autentica os administradores e guarda escalas, presenças e histórico no PostgreSQL.

### 1. Preparar o Supabase

1. No **SQL Editor** do Supabase, execute em ordem a [migração inicial](supabase/migrations/20261209000000_escala.sql) e a [migração de publicação de escalas](supabase/migrations/20261214000000_publicacoes.sql). Se já aplicou a primeira, execute apenas a segunda. A tabela `escala_publicacoes` permite consulta pública dos meses publicados. A função `escala_publicar` exige administrador ativo e verifica a versão do mês.
2. Em **Authentication**, mantenha o acesso por e-mail e senha, desative o cadastro público e o login anônimo. Em **Users**, adicione o administrador com senha forte e confirme o e-mail no cadastro manual.
3. Copie o UUID do usuário criado e execute no SQL Editor, trocando os valores de exemplo:

   ```sql
   insert into public.escala_administradores (usuario_id, nome)
   values ('UUID-DO-USUARIO', 'Nome do administrador');
   ```

Uma conta do Supabase só consegue usar o painel depois de receber essa permissão. Para bloquear um administrador sem perder o vínculo com o histórico, marque `ativo` como `false` na tabela `escala_administradores`. A sessão no Pages dura o tempo configurado para o token no Supabase e pede novo login ao expirar.

### 2. Decidir se o banco antigo será importado

Uma instalação nova pode começar com as tabelas vazias. Se houver registros reais no SQLite, gere o SQL abaixo e importe antes de abrir o painel para uso em produção:

```powershell
npm.cmd run exportar:supabase
```

O comando lê `data/escala.db` e grava `data/importar-supabase.sql`, ignorado pelo Git. Também aceita um caminho de origem depois de `--`. Crie no Supabase os administradores vinculados aos registros com os mesmos e-mails do SQLite. Execute o SQL gerado no SQL Editor e confira as contagens antes de excluir a cópia temporária. A importação preserva escalas locais, datas, marcações e histórico em uma transação. Ela é cancelada se faltar o vínculo de um administrador, se houver marcações ou histórico no destino ou se um mês importado já estiver publicado. As senhas são definidas no Supabase e seus hashes não entram na exportação.

### 3. Configurar o Cloudflare Pages

Em **Workers & Pages**, crie um projeto **Pages** conectado ao repositório Git. O diretório `functions/` deve estar na raiz do projeto, no mesmo nível de `package.json`.

| Opção | Valor |
| --- | --- |
| Branch de produção | `master` |
| Preset de framework | Nenhum |
| Diretório raiz | Raiz do repositório |
| Comando de build | `npm run build` |
| Diretório de saída | `src/web` |
| `NODE_VERSION` | `22` |
| `SUPABASE_URL` | URL do projeto Supabase |
| `SUPABASE_PUBLISHABLE_KEY` | Chave do Supabase que começa com `sb_publishable_` |

Configure as duas variáveis do Supabase em **Settings → Variables and Secrets**, no ambiente **Production**. O Pages usa a chave publicável e o token de cada administrador com as políticas do banco. Não use `service_role` ou `sb_secret_`. Se habilitar previews com API, use um projeto Supabase de teste separado. Faça um novo deploy caso configure variáveis depois do primeiro build.

O Dockerfile e os comandos `npm start`, `npm run criar-admin` e `npm run backup` continuam disponíveis para o modo local legado com SQLite. Eles não fazem parte da configuração do Pages.

### 4. Validar antes de divulgar a URL

1. Abra `/api/saude` e confirme o JSON `{"ok":true}`. Ele verifica se a Function está respondendo e se a configuração tem o formato esperado.
2. Abra `/api/escala/meses` e confira a lista de meses. Um banco recém-criado retorna `[]`.
3. Em uma aba anônima, confira que `/api/auth/eu` retorna `401`. Entre em `/admin/` com o administrador provisionado e confira chamada, resumo e histórico. Para testar marcações com dados fictícios, use um projeto Supabase de teste, pois desfazer a marcação ainda deixa histórico.
4. Em **Atualizar**, confira a prévia de um CSV e publique o mês. Verifique o resultado no portal e na chamada. O acesso à escala pública expõe nomes e turnos. Confirme que esse acesso é adequado à equipe antes de divulgar o endereço.

Para validar o Pages na sua máquina com um Supabase de teste, copie `.dev.vars.example` para `.dev.vars`, preencha com o projeto de teste e execute:

```powershell
npm.cmd run build
npx.cmd wrangler pages dev src/web
```

## Backup

`npm run backup` gera `data/backups/escala-AAAA-MM-DD.db`. Guarde uma cópia fora do servidor com frequência.

## Privacidade

Atestado é dado de saúde (LGPD): o sistema guarda só "atestado" e o dia, sem diagnóstico. Presenças só aparecem para administradores logados. Nunca coloque senhas ou `.env` no repositório.
