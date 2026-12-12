# Design: Escala do Posto

Sistema visual compartilhado pela consulta da escala e pelo painel administrativo, desenvolvido com a skill **ui-ux-pro-max**.

A direção completa está em [design-system/escala-auto-posto/MASTER.md](design-system/escala-auto-posto/MASTER.md). Os valores implementados ficam em `src/web/css/tokens.css`.

## Direção

- Entrada com ilustração vetorial do posto e acesso direto às duas consultas. A animação é breve e respeita a preferência de movimento reduzido.
- Verde e amarelo do Auto Posto Laércio, com superfícies claras, bordas suaves e profundidade discreta.
- Tipografia Plus Jakarta Sans, com fallback para a fonte do sistema.
- Resumos calculados a partir da escala e dos registros existentes.
- Calendário legível, tabela com nomes fixos e chamada adaptada ao celular.
- Navegação com ícones e texto, foco visível e estados de carregamento, erro e seleção.

## Arquivos

- `src/web/css/tokens.css`: cores, tipografia, espaçamento, raios e sombras.
- `src/web/css/base.css`: acessibilidade e componentes compartilhados.
- `src/client/header.jsx`: cabeçalho React, navegação e menu responsivo.
- `src/web/css/header.css`: marca, navegação, contexto e identificação da consulta.
- `src/web/css/entrada.css` e `src/web/posto.svg` definem a composição da entrada e sua animação.
- `src/web/css/escala.css` define o calendário, a tabela com busca por nome e os diálogos de escolha de nome e de consulta diária.
- `src/web/admin/admin.css`: acesso administrativo, chamada e resumo da equipe.
- `src/web/icons.svg`: ícones vetoriais compartilhados.

As alterações visuais preservam a integração com o Google Planilhas, a autenticação e as regras do servidor.

O cabeçalho usa React de forma isolada. A consulta publica seu estado e recebe ações por eventos. O React controla o conteúdo de `#site-header`. O build gera `src/web/assets/header.js`, servido pelo mesmo domínio. O menu Consultas aparece após a primeira escolha e mostra suas opções sob demanda. O seletor ao lado do título controla o mês e o rodapé concentra o acesso administrativo.
