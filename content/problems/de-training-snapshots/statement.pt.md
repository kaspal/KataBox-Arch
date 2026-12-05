# Snapshots de conjuntos de treinamento

## O produto

A sua empresa treina um modelo que prevê quais clientes estão prestes a cancelar. Toda noite o time de machine learning o retreina com os últimos 90 dias de eventos de clientes e, para isso, precisa de um conjunto de treinamento: um snapshot desses 90 dias, transformado em features e gravado como arquivos no Object Storage. O snapshot é guardado, para que qualquer modelo possa depois ser rastreado até exatamente os dados com que aprendeu.

Os eventos ficam em uma tabela lakehouse, uma tabela Apache Iceberg no armazenamento de objetos que todos os times leem. Ela guarda dois anos de eventos: cerca de 10 GB por dia, 7.300 GB no total, gravados em arquivos de 128 MB. Cada evento carrega a data em que aconteceu.

Você opera o job Batch Compute que monta o snapshot. Ele precisa estar pronto antes de o retreino noturno começar. E às vezes é urgente: quando um modelo em produção começa a fazer previsões ruins, o time retreina na hora, e aí precisa de um snapshot novo em até 30 minutos.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| O snapshot desta noite | pronto em até 2 horas do início (900 s na simulação) |
| Um snapshot urgente | pronto em até 30 minutos do início (225 s na simulação) |
| Erros | 0,1% ou menos das tarefas falham |
| Orçamento | US$ 2.200 por mês |

O tempo neste problema está em escala: 1 segundo simulado representa 8 segundos reais.

## O tráfego

- **Montar o conjunto de treinamento com os últimos 90 dias** (um job). Ele começa em 0 s e se divide em 900 tarefas de tamanho igual, cada uma cobrindo a 900ª parte da tabela. Cada tarefa espera um executor livre e o segura enquanto roda: cerca de 2 executor-segundos de trabalho de features (cada execução varia um pouco, até cerca de 1,5 vez no pior caso), mais o overhead por tarefa de 200 ms, mais a sua leitura da Lakehouse Table, mais a sua escrita dos arquivos prontos no Object Storage. O job termina quando a sua última tarefa termina.

Quanto uma tarefa lê depende do **Particionamento** da tabela:
- **Nenhum**: a tabela é um grande conjunto de arquivos, então, para achar os seus 90 dias, uma tarefa lê toda a sua parte da tabela, cerca de 8,1 GB.
- **Por dia**: os arquivos são agrupados pela data do evento, então uma tarefa lê só os dias de que a sua consulta precisa (pelo menos um dia), cerca de 1 GB da sua parte.
- **Por hora**: os arquivos são agrupados por hora; uma tarefa lê só as horas de que precisa.

Uma tarefa lê o lake a cerca de 0,5 GB/s, mais cerca de 20 ms para abrir cada arquivo, 8 arquivos por vez.

Um nó Batch Compute é uma máquina da classe m5.xlarge com 4 vCPUs, então mantenha "Executores por nó" em 4: o número de nós é o que você dimensiona. Mais executores por nó são cobrados como uma máquina maior, na proporção. Tarefas em paralelo = nós × executores por nó. Os nós são cobrados pelo mês inteiro, rodando o job ou não.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **O snapshot desta noite**: o job roda uma vez e precisa terminar em até 900 s.

Mais um teste está oculto, e você vê apenas o nome dele: **Um modelo piora: retreine agora, o snapshot é necessário em até 30 minutos**. Seu design precisa passar nos dois.
