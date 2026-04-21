# Melhorias e auditoria do projeto

## O que foi corrigido nesta versão

### Bugs de funcionamento
- Corrigido erro de data local: o sistema usava `toISOString()` para gerar a data atual, o que podia avançar um dia em horários noturnos por causa de fuso horário.
- Corrigido sobrescrita indevida das notas do cliente: a observação da reserva estava sendo salva também como observação do cliente.
- Corrigido risco de clique duplo ao salvar reserva, que podia gerar reservas duplicadas.
- Corrigido carregamento de slots: a última faixa horária podia ultrapassar o horário de fechamento em algumas configurações.
- Corrigido import de backup sem validação: agora o arquivo é validado antes da substituição da base.
- Corrigido carregamento de configurações inválidas: caso o backup traga dados quebrados, o sistema volta para padrão seguro.

### Segurança e robustez
- Sanitização de conteúdo renderizado com `innerHTML` para reduzir risco de injeção de HTML/script vindo de nome, observação, telefone, e-mail ou origem.
- Validação mais forte nas configurações: capacidade, intervalo, duração, horário e dias ativos.
- Fallback automático para fontes e status padrão quando o backup vier incompleto.

### Usabilidade e design
- Separação entre **observação do cliente** e **observação da reserva**.
- Feedback mais claro no painel de impacto antes de salvar.
- Estado visual melhorado na agenda: reservas ativas e encerradas agora têm leitura mais clara.
- Cabeçalho da tabela fixo durante rolagem horizontal/vertical.
- Botão de salvar fica desabilitado durante gravação.
- Modal com rolagem interna para não estourar em telas menores.

## Melhorias recomendadas para a próxima fase

### Funcionamento
1. Trocar os `confirm()` nativos por um modal próprio do sistema.
2. Criar regras de transição de status mais rígidas, com menos mudanças inválidas.
3. Adicionar campo de capacidade por área quando o restaurante tiver setores reais.
4. Permitir “bloqueios operacionais” por data, evento ou manutenção.
5. Criar detecção automática de reservas atrasadas com ação sugerida.

### Código
1. Separar a aplicação em módulos (`storage`, `ui`, `reports`, `reservations`, `customers`).
2. Criar camada de utilitários para datas/horas.
3. Adicionar testes de regras críticas: conflito de horários, capacidade, import/export.
4. Centralizar constantes de status e labels para reduzir strings soltas.
5. Evoluir do IndexedDB informal para SQLite/Tauri quando sair da fase MVP.

### Design e usabilidade
1. Criar visão semanal além da visão diária.
2. Melhorar filtros da agenda com chips rápidos: hoje, atrasadas, no-show, confirmadas.
3. Mostrar ação principal recomendada por status.
4. Criar dashboard com comparação semanal/mensal.
5. Adicionar busca global com atalhos de teclado.

### Operação
1. Ter campo de confirmação manual com horário da confirmação.
2. Adicionar origem “site/formulário” e trilha de contato.
3. Criar cartão de cliente VIP / reincidente / no-show recorrente.
4. Permitir exportar relatórios em CSV.
5. Adicionar backup automático por versão.
