# Matriz de regressão — Central de Reservas

## Objetivo
Garantir que mudanças em uma área não quebrem o núcleo da operação.

| Área | Fluxo | Criticidade | Tipo de teste | Cobertura mínima |
|---|---|---:|---|---|
| Inicialização | abrir base limpa | Alta | Manual + automatizado | sempre |
| Inicialização | abrir base carregada | Alta | Manual + automatizado | sempre |
| Reserva | criar reserva | Crítica | Manual + automatizado | sempre |
| Reserva | editar reserva | Crítica | Manual + automatizado | sempre |
| Reserva | cancelar / no-show / chegada / concluir | Alta | Manual + automatizado | sempre |
| Reserva | duplicidade provável | Alta | Automatizado | sempre |
| Cliente | merge e limpeza de campos | Alta | Automatizado | sempre |
| Storage | persistência após reload | Crítica | Manual | sempre |
| Backup | exportar | Alta | Manual + automatizado | sempre |
| Backup | importar válido | Crítica | Manual + automatizado | sempre |
| Backup | bloquear inválido | Crítica | Automatizado | sempre |
| Configuração | salvar capacidade/horário/dias | Crítica | Manual + automatizado | sempre |
| Configuração | auditar conflitos | Crítica | Automatizado | sempre |
| Bloqueios | criar/editar/excluir | Alta | Manual + automatizado | sempre |
| Bloqueios | reservas afetadas por bloqueio | Alta | Manual + automatizado | sempre |
| Dashboard | métricas | Média | Automatizado | sempre |
| Agenda | busca e filtros | Média | Manual + automatizado | sempre |
| Mobile | agenda e modal | Média | Manual | sempre |
| Acessibilidade | foco e estados ativos | Média | Manual | sempre |
| Horário avançado | operação passando da meia-noite | Alta | Automatizado | sempre |

## Regra de liberação
- Nenhum item crítico pode falhar.
- Nenhum teste automatizado pode falhar.
- Pelo menos 1 fluxo manual completo de criação de reserva deve ser revalidado antes do empacotamento.
