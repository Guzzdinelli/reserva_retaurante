# Sprint 2 — QA

## Escopo validado
- fallback seguro para modo local compatível
- upsert de cliente com deduplicação mais segura
- limpeza explícita de e-mail, aniversário e observações do cliente
- salvamento atômico de configurações
- importação de backup com validação endurecida
- auto-backup antes de import destrutivo
- alerta de duplicidade de reserva

## Testes executados
1. `node --check app.js`
2. `node qa/sprint1_tests.js`
3. `node qa/sprint2_tests.js`

## Casos cobertos na suíte da Sprint 2
- deduplicação segura de cliente por telefone e nome
- não fusão quando telefone coincide mas o nome diverge
- limpeza real de campos opcionais do cliente
- substituição atômica de configurações no banco local
- validação de backup válido e rejeição de status inválido
- detecção de reserva provável duplicada
- aviso de modo compatível para fallback de storage

## Resultado
- sem erro de sintaxe em `app.js`
- regressão da Sprint 1 preservada
- suíte da Sprint 2 aprovada

## Riscos remanescentes conhecidos
- o fallback de IndexedDB para armazenamento local ainda depende do navegador conseguir ao menos uma leitura do snapshot quando possível; se a falha for total e abrupta, a degradação continua para o modo local, mas pode não recuperar tudo que ainda não estava refletido no último estado conhecido
- não há teste E2E com navegador real nesta sprint
- conflitos operacionais por mudança de dias/horários/capacidade ficam para a Sprint 3
