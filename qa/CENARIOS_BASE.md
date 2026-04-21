# Cenários de base para teste

## Cenário A — Base limpa
Usar quando o objetivo for validar:
- inicialização sem seed automática
- criação da primeira reserva
- criação do primeiro cliente
- criação do primeiro bloqueio
- exportação inicial

### Resultado esperado
A aplicação deve abrir sem erro, sem registros fake e permitir operar do zero.

---

## Cenário B — Base carregada
Usar quando o objetivo for validar:
- busca
- filtros
- histórico do cliente
- conflitos operacionais
- bloqueios com reservas afetadas
- métricas
- importação/exportação com volume mínimo realista

### Resultado esperado
A aplicação deve manter consistência com múltiplos clientes, reservas, logs e bloqueios.

---

## Cenário C — Operação avançada
Usar quando o objetivo for validar:
- funcionamento com fechamento após meia-noite
- conflitos de horário
- capacidade estourada
- duplicidade provável
- remarcação/cancelamento em reserva conflitante

### Resultado esperado
A aplicação deve continuar previsível sem corromper dados e sem travar o fluxo operacional.
