# Programa de escala

Escala de trabalho do Auto Posto. Os funcionários consultam a escala pelo celular, e o administrador marca presença, falta e atestado e vê o resumo da equipe. A escala continua sendo editada no Google Planilhas.

## Estrutura

```
config/meses.json        meses cadastrados (id, nome e link da aba publicada em TSV)
src/server/              back-end (Node.js, sem dependências externas)
  app.js                 servidor HTTP, rotas da API e arquivos estáticos
  escala.js              leitura da planilha, cache e regra da virada de mês
  presencas.js           presenças e histórico de alterações
  usuarios.js, auth.js   administradores, senhas (scrypt) e sessão
  db.js, migrations/     banco SQLite e migrações em ordem (001_..., 002_...)
src/client/header.jsx    cabeçalho React e navegação responsiva
src/web/                 front-end
  index.html, css/, js/  página dos funcionários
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

O React controla somente o cabeçalho. A consulta e o painel continuam usando o servidor existente. O arquivo `src/web/assets/header.js` é gerado por `npm run build` e servido localmente, sem CDN de JavaScript. Ao iniciar diretamente com `node src/server/index.js`, execute o build antes. No PowerShell que bloqueia scripts, use `npm.cmd` no lugar de `npm`.

## Variáveis de ambiente

Configure no ambiente da hospedagem: `SESSION_SECRET` (obrigatória em produção, 32+ caracteres), `DATABASE_FILE` (caminho do banco, num disco persistente), `CONFIAR_PROXY=sim` quando estiver atrás de proxy confiável da hospedagem, e `ADMIN_EMAIL`, `ADMIN_NOME`, `ADMIN_SENHA` para criar o primeiro administrador quando o banco está vazio (remova `ADMIN_SENHA` depois).

O servidor não carrega `.env` automaticamente. Para usar esse arquivo localmente, execute `npm run build` e depois `node --env-file=.env --disable-warning=ExperimentalWarning src/server/index.js`.

## API

Pública: `GET /api/escala/meses`, `GET /api/escala/:AAAA-MM`.
Login: `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/eu`.
Administrador: `GET /api/chamada?data=AAAA-MM-DD`, `PUT /api/presencas`, `POST /api/presencas/lote`, `GET /api/equipe?mes=AAAA-MM`.

## Adicionar um mês

1. No Google Planilhas, publique a aba do mês: Arquivo > Compartilhar > Publicar na Web, escolha a aba e o formato TSV.
2. Inclua o mês em `config/meses.json` e publique a alteração.

## Colocar no ar

O GitHub Pages só hospeda páginas estáticas e não roda este servidor. Opções: serviços como Railway, Fly.io ou Render (com um volume/disco persistente para o banco, em geral pago, confira os preços atuais), um servidor VPS, ou um computador do posto ligado o dia todo. O `Dockerfile` serve para qualquer uma delas. Sem disco persistente, o banco é apagado a cada novo deploy.

O Dockerfile instala as dependências e compila o React em uma etapa separada; a imagem final recebe o bundle pronto. Em hospedagem sem Docker, use `npm ci --include=dev` e `npm run build` durante o build, e `node src/server/index.js` como comando de inicialização.

## Backup

`npm run backup` gera `data/backups/escala-AAAA-MM-DD.db`. Guarde uma cópia fora do servidor com frequência.

## Privacidade

Atestado é dado de saúde (LGPD): o sistema guarda só "atestado" e o dia, sem diagnóstico. Presenças só aparecem para administradores logados. Nunca coloque senhas ou `.env` no repositório.
