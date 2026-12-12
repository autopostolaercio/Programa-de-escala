# Sistema visual — Escala Auto Posto

Direção elaborada com a skill ui-ux-pro-max para a consulta pública e o painel administrativo. Os tokens implementados em `src/web/css/tokens.css` são a referência de código.

## Direção escolhida

Painel de produtividade com cartões modulares, composição assimétrica na entrada, tipografia expressiva e hierarquia clara. Baseado na orientação Bento Box Grid da skill, com superfícies claras e blocos de destaque em verde escuro. O verde e o amarelo seguem a referência do Auto Posto Laércio.

A consulta da escala continua sendo o centro do produto. Não usar padrões de landing page comercial, vídeos, números fictícios ou gráficos decorativos. A ilustração do posto na entrada é decorativa e fica fora da árvore de acessibilidade.

## Cores

| Papel | Token | Valor |
| --- | --- | --- |
| Fundo | `--color-paper` | #f6f7f9 |
| Superfície | `--color-surface` | #ffffff |
| Texto e blocos escuros | `--color-ink` | #20252b |
| Texto secundário | `--color-muted` | #626c78 |
| Verde da marca | `--color-brand` | #007b5e |
| Fundo escuro | `--color-brand-dark` | #002d25 |
| Ação principal | `--color-accent` | #ffcc19 |
| Texto sobre amarelo | `--color-accent-ink` | #002d25 |
| Texto sobre verde escuro | `--color-on-dark` | #ffffff |
| Texto secundário sobre verde escuro | `--color-muted-on-dark` | #bfdbd2 |
| Borda | `--color-rule` | #dce1e7 |
| Borda de campo | `--color-field-edge` | #89939f |
| Foco sobre fundo claro | `--color-focus` | #007b5e |

Verde identifica descanso e presença conforme o contexto; azul identifica caixa e atestado; âmbar identifica férias; vermelho identifica falta e erro. Todos têm rótulos textuais. O tema implementado é claro, com regiões escuras intencionais.

## Tipografia e composição

- Plus Jakarta Sans, pesos 400–800, com fallback para a fonte do sistema e `display=swap`.
- Título da entrada até 82 px; títulos de página 24–32 px; títulos de seção 18–20 px.
- Campos de texto com 16 px; números tabulares para resumos, datas e horários.
- Conteúdo de até 1200 px; margens de 40, 24 ou 16 px conforme a largura.
- Espaçamento em múltiplos de 4 e 8 px. Cartões em 16–24 px de raio; controles em 8–12 px.
- Sombras suaves em superfícies; maior elevação somente em diálogos.
- Ícones vetoriais de traço consistente, reunidos em `src/web/icons.svg`.

## Telas

- Na entrada, a cena do posto ocupa a lateral direita em telas grandes e fica abaixo dos botões em telas pequenas. A consulta pública usa verde escuro (`#002d25`) e amarelo (`#ffcc19`).
- Cabeçalho: marca e relógio na entrada, com data quando há espaço, com menu Consultas depois da primeira seleção. As opções aparecem sob demanda em qualquer largura. Escape fecha o menu e devolve o foco ao botão. O acesso administrativo fica no rodapé e a seleção de período acompanha o título.
- Consulta pessoal: navegação de mês, resumo calculado para o mês escolhido, turno de hoje, próxima folga e calendário.
- Na escala da equipe, a busca filtra a tabela por nome e ignora acentos. As datas da tabela e do calendário pessoal abrem a equipe do dia, com navegação entre os dias do período.
- Login: painel de apresentação, campos identificados, estado de envio e erro recuperável, mantendo o e-mail informado.
- Administração: navegação com ícones e texto, indicadores reais, progresso da chamada, registros e histórico por pessoa.

## Interação e acessibilidade

- Controles com área mínima de 44 px, foco visível e estados selecionados explícitos.
- Não aplicar cursor de ação ou animação de clique a cartões apenas informativos.
- Ícones decorativos usam `aria-hidden`; botões de ícone recebem nome acessível.
- Sem animação de entrada que atrase o acesso aos dados; transições curtas de cor respeitam movimento reduzido.
- A entrada inicial participa do fluxo da página. A seleção de nome e a equipe por dia usam diálogos nativos.
- Estados de falha e uso de cache permanecem visíveis; não apresentar dados antigos como sincronizados.
- Preservar a integração com a planilha e as regras de turnos, presenças e virada de mês.
