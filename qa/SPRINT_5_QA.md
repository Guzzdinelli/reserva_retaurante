# Sprint 5 — QA

## Escopo da sprint
- agenda mobile/tablet mais utilizável
- adaptação da agenda para leitura em cards no mobile
- rodapé sticky no modal de reserva
- melhoria visual do painel de impacto
- stack real de toasts
- foco visível em elementos interativos
- semântica acessível básica nas tabs e filtros
- contraste reforçado em ações principais
- busca com normalização de acentos na agenda e clientes
- histórico do cliente mais útil, com item mais recente primeiro

## O que foi validado
### Integridade técnica
- `node --check app.js`
- regressão das sprints anteriores:
  - `node qa/sprint1_tests.js`
  - `node qa/sprint2_tests.js`
  - `node qa/sprint3_tests.js`
  - `node qa/sprint4_tests.js`
- novos testes da sprint:
  - `node qa/sprint5_tests.js`

### Verificações da sprint 5
- tabs laterais com `role="tab"`, `aria-selected` e controle de `tabIndex`
- filtros rápidos com `aria-pressed`
- container dedicado para toasts empilhados
- busca de agenda/clientes usando normalização de acentos
- histórico do cliente ordenado do mais recente para o mais antigo
- agenda mobile com `data-label` em todas as células para layout em card
- rodapé sticky do modal de reserva
- foco visível em botões, tabs, chips, week cards e ações rápidas
- ajuste de contraste em botões principais e estados ativos
- painel de impacto com variações visuais por nível

## Riscos observados
- esta sprint foi focada em UX/CSS/semântica; não substitui testes E2E em navegador real
- a agenda em mobile foi adaptada sem trocar o componente base; a tabela continua existindo sob o capô, só muda a apresentação
- o rodapé sticky usa a mesma base visual em modais de confirmação; funciona, mas ainda pode ser refinado depois

## Resultado
Sprint 5 aprovada para continuidade.
