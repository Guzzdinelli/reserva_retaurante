# Sprint 7 — QA final, regressão e endurecimento da entrega

## Objetivo da entrega
Fechar a base com artefatos de QA reutilizáveis e uma suíte mais forte de validação, sem alterar as regras operacionais já estabilizadas nas sprints anteriores.

## Escopo implementado
- criação do checklist manual de QA em `qa/CHECKLIST_QA_MANUAL.md`
- criação da matriz de regressão em `qa/MATRIZ_REGRESSAO.md`
- criação dos cenários de base em `qa/CENARIOS_BASE.md`
- criação de fixtures válidas para backup em:
  - `qa/fixtures/base-clean-backup.json`
  - `qa/fixtures/base-loaded-backup.json`
- criação de script para rodar toda a suíte:
  - `qa/run_all_tests.sh`
  - `qa/run_all_tests.bat`
- criação da suíte `qa/sprint7_tests.js` cobrindo:
  - existência dos artefatos de QA
  - validação de fixtures válidas de backup
  - rejeição de fixture inválida
  - geração de payload de backup a partir do estado atual
  - consistência da construção transacional de cliente/reserva/log
  - presença da execução completa de testes nos scripts de automação

## Risco principal desta sprint
A maior chance de regressão era introduzir testes e artefatos que assumissem estruturas erradas do app atual ou que passassem a depender de detalhes frágeis de implementação.

## Mitigações aplicadas
- a suíte da sprint 7 foi escrita em cima das funções reais expostas hoje pela aplicação
- os testes da sprint 7 não substituem os anteriores; eles ampliam a cobertura
- a validação final foi executada em cadeia, sprint 1 até sprint 7
- nenhum comportamento operacional do app foi alterado nesta sprint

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
- `node qa/sprint7_tests.js`

## Resultado
- app validado sem erro de sintaxe
- todas as suítes das sprints 1 a 7 aprovadas
- artefatos de QA e regressão adicionados ao projeto
- fixtures de base limpa e base carregada prontas para uso manual e automatizado
- script único de execução de testes disponível para Windows e shell

## Limitações conhecidas
- a cobertura continua baseada em Node + VM, não em navegador real com interação completa de DOM
- ainda não existe suíte E2E visual
- o checklist manual continua necessário antes de empacotar versões críticas
