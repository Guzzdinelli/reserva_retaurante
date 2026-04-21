# Sprint 3 — QA

## Escopo entregue
- C01 — Auditoria de conflito ao alterar dias de funcionamento
- C02 — Auditoria de conflito ao alterar abertura/fechamento
- C03 — Auditoria de conflito ao alterar último horário de reserva
- C04 — Auditoria de conflito ao reduzir capacidade total
- C05 — Permitir editar reserva já conflitante
- C10 — Log de alterações operacionais

## O que foi alterado
1. **Auditoria antes de salvar configurações**
   - o sistema agora compara as regras atuais com as novas regras
   - se reservas futuras forem afetadas, abre confirmação com lista resumida dos conflitos
   - cobre:
     - dia que deixa de funcionar
     - reserva antes da abertura
     - reserva depois do último horário permitido
     - reserva terminando após o fechamento
     - estouro de capacidade após redução de limite

2. **Edição de reserva já conflitante**
   - se a reserva já existente permanecer com a mesma data, horário e quantidade de pessoas, o sistema permite editar dados não estruturais
   - isso evita travar observações, contato, status e origem quando a agenda já ficou inválida por mudança operacional posterior

3. **Alertas operacionais na interface**
   - a agenda de alertas agora sinaliza conflito operacional geral, não só bloqueio especial
   - o resumo do calendário de bloqueios também mostra reservas afetadas por regras operacionais do dia

4. **Logs operacionais**
   - alterações de configuração operacional geram log
   - criação, edição e remoção de bloqueios também geram log

## QA executado
### Checagem estática
- `node --check app.js`

### Regressão automatizada
- `node qa/sprint1_tests.js`
- `node qa/sprint2_tests.js`
- `node qa/sprint3_tests.js`

## Cenários cobertos pelos testes da sprint
- configuração nova tornando reservas inválidas por dia fechado
- configuração nova tornando reservas inválidas por último horário/fechamento
- redução de capacidade criando conflito de carga
- edição de reserva já conflitante sem mudar a agenda original
- detecção de conflito operacional por data
- diffs de configuração para log/confirmação

## Riscos conhecidos
- não foi executado E2E em navegador real a partir daqui
- a aplicação continua monolítica em `app.js`
- a operação atravessando meia-noite ainda não foi tratada nesta sprint

## Resultado
Sprint 3 validada sem quebrar os testes já existentes.
