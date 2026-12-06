# Políticas de retenção e exclusão

## O produto

Os eventos do seu produto chegam a um lake: 200 tabelas Apache Iceberg em armazenamento de objetos, uma por tipo de evento (visualizações de página, cadastros, pagamentos e assim por diante). Cada tabela cresce cerca de 0,4 GB por dia. A política de dados da empresa guarda os eventos brutos por 90 dias e depois os exclui, então cada tabela guarda cerca de 36 GB, 7,2 TB no total. Um warehouse Snowflake lê as tabelas onde elas estão. O dia todo, analistas e os painéis internos do produto abrem gráficos de tendência de 90 dias.

Toda noite uma execução de retenção exclui, em cada tabela, o dia que acabou de completar 91 dias. O Airflow coloca na fila uma tarefa de exclusão por tabela, e os workers enviam cada exclusão ao warehouse. Os gráficos continuam rodando enquanto isso acontece: os painéis se atualizam, e analistas em outros fusos horários estão trabalhando.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 1 gráfico/s, mais 1 exclusão/s durante a execução de retenção |
| Latência p95 | 5 s ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 1% ou menos |
| Orçamento | US$ 7.000 por mês |

O orçamento é conferido contra o custo de "Um dia de trabalho", como se o seu pico durasse o mês inteiro.

## O tráfego

- **Abrir um gráfico de tendência de 90 dias**. O Client dos analistas chama o seu App Server, que envia a consulta a um Data Warehouse. O warehouse lê a Lakehouse Table à qual está ligado com uma conexão Consulta. Um gráfico lê algumas colunas de uma tabela ao longo dos 90 dias: 1,5 GB, seja qual for a organização da tabela.
- **Excluir o dia mais antigo de uma tabela** (só durante a execução de retenção, uma por segundo). Um Scheduler publica a tarefa em uma Queue, e um Worker a pega e envia a exclusão ao mesmo Data Warehouse. A exclusão remove um dia dos 90 da tabela: 0,4 GB de linhas inteiras. A sua latência é medida até a conclusão: do momento em que a tarefa entra na fila até a exclusão terminar.

O tempo de uma consulta no warehouse é o seu Overhead por consulta (300 ms) + os dados que ela varre ÷ a sua Taxa de varredura por consulta (1 GB/s) + 20 ms por cada arquivo que ela abre, 8 arquivos de cada vez. As instâncias do warehouse dividem a sua taxa de varredura: três instâncias varrem 3 GB por segundo entre elas, seja o que for que estiver rodando, e uma única consulta nunca varre mais rápido que o 1 GB/s de uma instância. Enquanto roda, uma consulta segura um dos slots do warehouse (Instâncias × Concorrência por instância). A página do gráfico espera 5 s (o Timeout padrão do Client); depois disso o gráfico falha.

Uma exclusão em uma tabela de lake reescreve os arquivos que guardam as linhas que ela remove. Quais arquivos são esses depende de como a tabela está organizada.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia de trabalho**: os gráficos acima, no pico, por 90 segundos. A execução de retenção não roda durante o dia.

Mais um teste é oculto, e você só vê o nome dele: **A execução noturna de retenção**. Ele simula 90 segundos da execução. O seu design precisa passar nos dois.
