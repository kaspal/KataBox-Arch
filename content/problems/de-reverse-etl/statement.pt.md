# ETL reverso para um CRM

## O produto

Você lidera o time de dados de um app de assinatura com 20 milhões de clientes. Seus modelos vivem no Data Warehouse (Snowflake): cada cliente tem um risco de churn, um valor de vida útil e uma recomendação de plano. O time de marketing trabalha em um CRM, e quer essas pontuações em todo registro de cliente lá, para que uma campanha possa mirar "risco alto, valor alto" sem pedir um CSV para você.

Isso é ETL reverso: os dados saem do warehouse e voltam para uma ferramenta operacional. Um Scheduler encontra os clientes cujas pontuações mudaram e os coloca em uma Queue, 100 clientes por lote. Um Data Connector pega cada lote, lê as linhas dele no warehouse e faz upsert delas no CRM com uma chamada de API.

O CRM não é seu. A API dele permite à sua conta **10 chamadas por segundo**. Uma chamada acima do limite é recusada com um HTTP 429, e o lote que ela levava não é gravado.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 4 lotes/s (400 clientes por segundo) |
| Tempo p95 para um lote chegar ao CRM | 30 s ou menos (60 s durante um recálculo) |
| Disponibilidade | 99,9% ou mais |
| Erros | 0,1% ou menos |
| Lotes perdidos | nenhum |
| Lotes deixados em uma Dead-Letter Queue | nenhum |
| Orçamento | US$ 2.200 por mês |

## O tráfego

Não há API voltada ao usuário. O Scheduler publica os lotes na Queue à medida que as pontuações mudam.

- **Sincronizar um lote de contas alteradas** (100%). O Data Connector consome um lote, lê o lote no Data Warehouse (cerca de 300 ms) e chama o CRM (cerca de 250 ms na mediana, 1,5 s no p99). O tempo é medido do momento em que o lote é publicado até o CRM aceitá-lo.

A velocidade da sincronização depende do conector. Cada slot (Instâncias × Concorrência por instância) trabalha em um lote de cada vez e o mantém durante toda a leitura e a chamada, cerca de 0,75 s no total. O campo "Limite de taxa da API" do Data Connector não é simulado: os slots é que definem o ritmo.

Um lote cuja chamada falha volta para a Queue e é tentado de novo depois de uma espera curta ("Máximo de novas tentativas", com a espera dobrando a cada vez). Quando as novas tentativas acabam, o lote vai para uma Dead-Letter Queue se houver uma ligada, e se perde caso contrário.

Algumas vezes por mês o time de ciência de dados lança um modelo novo, e a pontuação de todos os clientes muda de uma vez.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima.

Mais um teste é oculto, e você vê só o nome dele: **Um novo modelo de churn recalcula todos os clientes: 4 vezes os lotes durante 30 s**. Seu design precisa passar nos dois.
