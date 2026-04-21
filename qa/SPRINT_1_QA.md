# QA — Sprint 1

## Escopo validado
- A01 — remover seed automático em ambiente real
- A02 — criar modo de diagnóstico controlado
- B01 — unificar a fonte de verdade do storage
- B03 — tornar o salvamento de cliente + reserva + log transacional
- B04 — corrigir política de ID por store

## Testes executados
### 1. Checagem estática
- `node --check app.js`
- Resultado: **aprovado**

### 2. Testes automatizados de fumaça
Arquivo: `qa/sprint1_tests.js`

Cobertura desta sprint:
- decisão inicial de storage
  - base vazia prioriza IndexedDB
  - preferência persistida em localStorage é respeitada
  - dados existentes só em localStorage preservam modo local
  - IndexedDB mais recente vence quando ambos têm dados
- montagem da transação de reserva
  - novos IDs de customer / reservation / log são gerados corretamente
  - `endTime` é calculado corretamente
  - cliente é reutilizado quando o telefone normalizado já existe
- migração do legado localStorage
  - chaves antigas (`cr:customers`, `cr:reservations` etc.) migram para `cr:database`
- salvamento transacional em modo local compatível
  - nova reserva não sobrescreve a antiga
  - log é criado junto com customer e reservation

### 3. Validação manual do comportamento esperado
- seed não entra mais automaticamente sem `?demo=1`
- modo de diagnóstico fica desligado por padrão
- detalhes técnicos só aparecem quando `?debug=1` está ativo

## Resultado
- **Sprint 1 aprovada para entrega**

## Observações
- a política de storage foi estabilizada para não alternar fonte de verdade no meio do caminho
- a base local compatível agora usa `cr:database` como snapshot único, reduzindo risco de divergência
- a sprint não incluiu ainda gravação atômica de configurações nem endurecimento do import de backup
