# Agregados de métricas (downsampling)

## O produto

Você cuida do monitoramento de 10.000 servidores. Em cada servidor, um agente coleta métricas de CPU, memória, disco e requisições e as envia como um lote a cada 10 segundos. Os pontos brutos vão para um banco de dados de séries temporais, o Grafana Mimir, onde os engenheiros de plantão e as regras de alerta podem ver cada ponto.

Os engenheiros também olham dashboards. A maioria dos painéis mostra as últimas 6 horas, mas o planejamento de capacidade e os relatórios de SLO usam painéis que cobrem os últimos 30 dias, e ninguém precisa de um ponto a cada 10 segundos em um gráfico de 30 dias: um valor por minuto basta.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 1.100 requisições/s |
| Latência p95 | 500 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 0,1% ou menos |
| Lotes perdidos | 0 |
| Orçamento | US$ 1.400 por mês |

## O tráfego

- **O agente de um servidor envia um lote de pontos** (90%). O Client dos agentes pode passar por um Load Balancer e chega ao seu App Server. O App Server ou grava o lote ele mesmo no Time-Series Database, ou o publica em um Stream. No segundo caso, um Stream Processor o pega, grava os pontos brutos no Time-Series Database e, quando está ligado a um, soma o lote à linha agregada do minuto dele em um SQL Database ou em um NoSQL Store. Um envio é medido até a conclusão: até os pontos (e o agregado) estarem gravados.
- **Carregar um painel de 6 horas** (9%). O App Server lê as séries do painel do Time-Series Database ou da tabela de agregados.
- **Carregar um painel de 30 dias** (1%). O mesmo, ao longo de 30 dias.

Uma leitura do Time-Series Database leva 1 ms mais 2 ms para cada hora de dados que cobre: cerca de 13 ms para um painel de 6 horas e cerca de 1,4 s para um de 30 dias, com uma cauda lenta. Cada instância roda 64 leituras ou escritas ao mesmo tempo; as outras esperam na fila. Uma leitura de uma tabela de agregados leva o tempo habitual do armazenamento: ela lê uma linha por minuto, já somada. Um Stream entrega um lote por partição de cada vez, e um Stream Processor ocupa um slot (Instâncias × Concorrência por instância) enquanto grava um lote. Um dashboard espera até 5 s por um painel.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Mais um teste é oculto, e você vê só o nome dele: **Revisão de capacidade: todo mundo abre os painéis de 30 dias**. Seu design precisa passar nos dois.
