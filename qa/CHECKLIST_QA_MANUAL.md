# Checklist de QA manual — Central de Reservas

## Como usar
- Execute este checklist sempre antes de empacotar uma nova versão.
- Registre o resultado de cada item como: **OK**, **Falhou** ou **Não aplicável**.
- Se qualquer item crítico falhar, a entrega não deve avançar.

## Ambiente de teste
- Base limpa
- Base carregada com clientes, reservas, logs e bloqueios
- Janela desktop
- Tela reduzida / tablet
- Tela mobile
- Navegador principal do usuário
- Navegador alternativo, quando possível

---

## 1. Inicialização
- [ ] A aplicação abre sem erro em base limpa
- [ ] A aplicação abre sem erro em base já carregada
- [ ] A aplicação não cria dados fake automaticamente
- [ ] O modo `?demo=1` continua funcionando
- [ ] O modo `?debug=1` continua funcionando

## 2. Cadastro de reserva
- [ ] Criar reserva válida funciona
- [ ] Criar encaixe rápido funciona
- [ ] Editar reserva existente funciona
- [ ] Cancelar reserva funciona
- [ ] Marcar no-show funciona
- [ ] Marcar chegada funciona
- [ ] Concluir reserva funciona
- [ ] Reserva duplicada gera alerta, mas não quebra o fluxo
- [ ] Campos inválidos ficam claramente destacados
- [ ] Telefone exige DDD + número apenas com dígitos

## 3. Persistência
- [ ] Recarregar a página mantém as reservas salvas
- [ ] Nova reserva não sobrescreve outra reserva existente
- [ ] Editar reserva não altera outra reserva por engano
- [ ] Alterar cliente não corrompe outros clientes
- [ ] Backup exporta arquivo válido
- [ ] Importar backup válido restaura corretamente os dados
- [ ] Importar backup inválido é bloqueado com mensagem clara

## 4. Configurações operacionais
- [ ] Alterar capacidade total salva corretamente
- [ ] Alterar dias de funcionamento salva corretamente
- [ ] Alterar abertura/fechamento salva corretamente
- [ ] Alterar último horário de reserva salva corretamente
- [ ] Mudança operacional com reservas afetadas mostra aviso antes de salvar
- [ ] O aviso lista as reservas afetadas

## 5. Bloqueios e eventos
- [ ] Criar bloqueio de dia inteiro funciona
- [ ] Criar bloqueio parcial funciona
- [ ] Editar bloqueio funciona
- [ ] Excluir bloqueio funciona
- [ ] Criar bloqueio com reservas afetadas mostra alerta
- [ ] O resumo do dia mostra reservas afetadas pelo bloqueio

## 6. Agenda e dashboard
- [ ] Dashboard carrega sem erro
- [ ] Agenda do dia carrega sem erro
- [ ] Filtros rápidos funcionam
- [ ] Busca por nome funciona com acento e sem acento
- [ ] Busca por telefone funciona com número normalizado
- [ ] Próximos 7 dias mostram o período correto
- [ ] Métricas não misturam reservas futuras com histórico

## 7. Operação avançada
- [ ] Regras com fechamento após meia-noite funcionam
- [ ] Reserva conflitante continua editável para remarcação/cancelamento
- [ ] O sistema sugere horário válido
- [ ] O sistema evita sugerir primeiro um slot crítico quando houver alternativa melhor

## 8. UX e acessibilidade
- [ ] Modal de reserva abre e fecha sem sobreposição estranha
- [ ] Rodapé sticky do modal continua visível em telas pequenas
- [ ] Agenda mobile continua usável
- [ ] Toasts empilham sem se esconder
- [ ] Foco visível aparece em tabs, botões e filtros
- [ ] A navegação por teclado não trava o fluxo principal

## 9. Regressão final
- [ ] Executar suíte automatizada completa
- [ ] Abrir aplicação depois da suíte
- [ ] Criar uma reserva manual real de ponta a ponta
- [ ] Exportar backup final de segurança
