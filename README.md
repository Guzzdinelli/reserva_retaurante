# Central de Reservas — MVP local

Aplicação local e responsiva para operação de reservas de restaurante/bar.

## O que já faz
- Dashboard do dia
- Agenda com filtros
- Cadastro e edição de reservas
- Encaixe rápido
- Clientes com histórico
- Alertas de capacidade por faixa de horário
- Configurações editáveis da operação
- Relatórios básicos
- Backup e importação em JSON
- Log simples das movimentações
- Confirmação visual para ações críticas
- Navegação rápida por data
- Regras básicas de transição de status

## Como rodar
### Opção 1 — rápido
Abra o arquivo `index.html` no navegador.

### Opção 2 — mais confiável
Se quiser evitar qualquer limitação do navegador com armazenamento local, rode em servidor local:

#### Windows
1. Instale Python se ainda não tiver.
2. Na pasta do projeto, dê duplo clique em `start-server.bat`.
3. Abra `http://localhost:8000`

#### Linux / macOS
```bash
chmod +x start-server.sh
./start-server.sh
```
Depois abra `http://localhost:8000`.

## Observações importantes
- O sistema foi feito para **uso local / 1 computador por enquanto**.
- Está preparado visualmente para desktop, tablet e celular.
- O controle atual é por **capacidade simultânea**, não por mapa de mesas.
- O banco é local no navegador, com escolha estável entre IndexedDB e modo local compatível.
- Para segurança operacional, faça **backup JSON regularmente**.

## O que mudou nesta fase
- saída dos `confirm()` nativos do navegador
- modal próprio para confirmações críticas
- regras mais claras para mudança de status
- ações desabilitadas quando não fazem sentido
- resumo lateral com indicação de dia aberto/fechado
- navegação mais rápida entre datas

## Próximos passos recomendados
- visão semanal
- filtros rápidos operacionais
- mapa de mesas
- confirmação e lembrete por WhatsApp
- regras de blackout por data especial
- empacotar como app desktop com Tauri

## Modos úteis para QA / diagnóstico
- `?debug=1` ativa modo de diagnóstico com detalhes técnicos extras nos erros.
- `?demo=1` ativa a carga de dados de exemplo. Sem esse parâmetro, a base abre limpa.

## Entrega Sprint 1
- seed automático removido do fluxo normal
- modo de diagnóstico controlado por flag
- política de storage estabilizada para evitar divergência entre IndexedDB e localStorage
- transação única para salvar cliente + reserva + log
- persistência local reorganizada em base única (`cr:database`) no modo compatível
- testes automatizados de fumaça para decisões de storage e salvamento transacional
