# Sprint 6 — QA e refatoração de arquitetura

## Objetivo da entrega
Reduzir o acoplamento do `app.js` sem quebrar o comportamento já estabilizado nas sprints anteriores.

## Escopo implementado
- criação de `js/core-utils.js` com utilitários compartilhados de:
  - tempo
  - datas
  - normalização de busca
  - telefone/e-mail
  - flags de runtime e debug
- criação de `js/core-storage.js` com serviços compartilhados de:
  - decisão inicial de storage
  - snapshots
  - construção transacional de cliente/reserva/log
  - helpers de IndexedDB
  - helpers de base local
- atualização do `index.html` para carregar os módulos compartilhados antes do `app.js`
- redução do `app.js` pela remoção das implementações agora extraídas
- exposição controlada de `DEFAULT_SETTINGS`, `db`, `state`, `DEBUG_MODE` e `DEMO_MODE` no `globalThis` para manter compatibilidade entre scripts carregados em ordem
- criação de `qa/load_app.js` para padronizar o carregamento dos testes com os novos arquivos

## Risco principal desta sprint
A maior chance de regressão estava em dois pontos:
1. funções puras extraídas deixarem de estar disponíveis no escopo global do app
2. testes antigos quebrarem por carregarem só o `app.js`

## Mitigações aplicadas
- módulos compartilhados expostos em namespace explícito:
  - `CentralReservasCoreUtils`
  - `CentralReservasStorage`
- funções também disponibilizadas no escopo global para preservar chamadas existentes do app
- helper único de testes para carregar `core-utils.js`, `core-storage.js` e `app.js` na ordem correta
- regressão rodada contra as sprints 1 a 6

## Validações executadas
### Sintaxe
- `node --check app.js`
- `node --check js/core-utils.js`
- `node --check js/core-storage.js`

### Regressão automatizada
- `node qa/sprint1_tests.js`
- `node qa/sprint2_tests.js`
- `node qa/sprint3_tests.js`
- `node qa/sprint4_tests.js`
- `node qa/sprint5_tests.js`
- `node qa/sprint6_tests.js`

## Resultado
- app compilando sem erro de sintaxe
- testes das sprints anteriores preservados
- nova suíte da sprint 6 aprovada
- modularização inicial entregue sem alterar regras operacionais já consolidadas

## Limitações conhecidas
- o projeto ainda não está dividido por domínio completo; esta sprint foi uma extração segura dos blocos mais estáveis
- renderização e eventos continuam concentrados no `app.js`
- validações e serviços de regra de negócio ainda podem ser desacoplados em sprint futura sem mexer na camada visual
