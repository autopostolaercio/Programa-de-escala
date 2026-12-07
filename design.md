# Design: Escala do Posto

Sistema visual compartilhado pela consulta da escala e pelo painel administrativo.

## Direção

- Gênero: modern-minimal, aplicado a telas de trabalho.
- Tema: identidade existente, amarelo e grafite.
- Tom: sóbrio, utilitário, legível no celular.
- Elementos principais: calendário mensal e lista de chamada.
- Manter os fluxos e a integração com a planilha ao alterar a apresentação.

## Tokens

A fonte de verdade é `src/web/css/tokens.css`.

- Fundo: `--color-paper`, #f5f6f7.
- Superfície: `--color-surface`, #ffffff.
- Texto: `--color-ink`, #16181a.
- Texto secundário: `--color-muted`, #5f676c.
- Ação principal: `--color-accent`, #ffc400, com texto grafite.
- Foco: `--color-focus`, #996600; amarelo sobre o cabeçalho escuro.
- Tipografia: Barlow, com fallback para a fonte do sistema.
- Cores semânticas: azul para caixa/atestado, verde para presença,
  vermelho para falta/erro, âmbar para férias e cinza para folga.
- Estados também têm texto; a informação não depende apenas da cor.

## Layout e controles

- Conteúdo centralizado, limitado a 1200 px, incluindo margens internas.
- Espaçamento compartilhado em `--space-*`.
- Títulos de tela entre 20 e 32 px; textos de formulário com 16 px.
- Botões com área de toque de pelo menos 44 px.
- Bordas discretas; cantos de controles em 8 px e superfícies em 16 px.
- Chamada em linhas alinhadas no computador e empilhadas no celular.
- Tabela completa com rolagem própria e nomes fixos à esquerda.
- Sem animação de entrada; foco imediato e respeito a movimento reduzido.

## Arquivos

- `src/web/css/base.css`: acessibilidade e elementos compartilhados.
- `src/web/css/escala.css`: consulta, calendário, tabela e diálogo.
- `src/web/admin/admin.css`: login, chamada e resumo da equipe.

As duas interfaces compartilham cores e tipografia; novas telas devem reutilizar
esses tokens antes de acrescentar variantes.
