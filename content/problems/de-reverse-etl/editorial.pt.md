# Solução comentada

## Para onde vai a carga

O trabalho é pequeno: 4 lotes por segundo, cada um uma leitura no warehouse de cerca de 300 ms e uma chamada ao CRM de cerca de 250 ms. Um slot do conector mantém um lote por cerca de 0,75 s no total, então um slot envia cerca de 1,3 chamada por segundo, e 4 lotes por segundo mantêm cerca de 3 slots ocupados.

O limite não é seu. O CRM aceita 10 chamadas por segundo da sua conta e recusa o resto com um 429. Em um dia normal isso nunca importa: você só envia 4. Importa quando o Scheduler publica mais rápido do que o CRM aceita. Durante um recálculo ele publica 16 lotes por segundo por 30 s, 480 lotes no total, e a questão é quem absorve a diferença.

Um conector que acompanha o Scheduler passa a diferença direto para o CRM. Um conector com um número fixo de slots não consegue enviar mais rápido do que os slots permitem, então a diferença espera na Queue, e uma Queue é feita para isso.

## O design de referência

Um Scheduler Airflow publica os lotes em uma Queue Amazon SQS. Um Data Connector Kafka Connect com 1 instância e Concorrência por instância 6 a consome, lê cada lote em um Data Warehouse Snowflake e chama o CRM. A Queue é ligada com uma conexão Publicar a uma Dead-Letter Queue. Custa cerca de US$ 1.539 por mês: US$ 1.436 pelo Snowflake (a sincronização o lê a cada segundo, então ele nunca suspende), US$ 70 pelo conector, US$ 20 pelo Scheduler e US$ 13 pelo SQS.

**Concorrência 6 (o padrão é 4) é o limitador de ritmo.** Seis slots a cerca de 0,75 s cada enviam no máximo cerca de 8 chamadas por segundo, abaixo das 10 do CRM mesmo quando a Queue está cheia. Em um dia normal o conector fica cerca de 50% ocupado e um lote chega ao CRM em cerca de 1,5 s no p95. Durante o recálculo o conector fica cerca de 82% ocupado ao longo do teste, a Queue guarda o que ele ainda não consegue enviar, e a fila acumulada escoa assim que o recálculo termina: o p95 é de cerca de 29 s contra o limite de 60 s, sem nada perdido e nada na fila de mensagens mortas.

O número de slots tem uma janela. Com os 4 slots padrão (cerca de 5 chamadas por segundo), o limitador de ritmo fica apertado demais: a fila acumulada do recálculo demora demais para esvaziar e o p95 chega a cerca de 60,1 s, um SLO violado. Com 7 slots (cerca de 9,3 chamadas por segundo) o conector às vezes passa do limite: com "Máximo de novas tentativas" em 0, 3 de 20 sementes tiveram lotes recusados. Seis é o máximo que fica longe dele.

Para o desafio de custo, um design de prova sai a 22% do custo da referência, abaixo da meta de 50%. Ele mantém o mesmo conector de 6 slots, a Queue e a Dead-Letter Queue, e lê os lotes em um Data Warehouse ClickHouse (cerca de US$ 250 por mês aqui) em vez do Snowflake. O limitador de ritmo não depende do warehouse; a conta, sim.

A Dead-Letter Queue não custa nada enquanto está vazia. Ela existe para um lote que falha por outro motivo (um registro que o CRM rejeita, uma queda mais longa que as novas tentativas), para que uma falha fique guardada para reprocessamento em vez de se perder. Os testes contam os lotes na fila de mensagens mortas como falhas, então ela não consegue esconder uma sincronização que não funciona.

## Por que a primeira tentativa quebra

A primeira tentativa dimensiona o conector para o recálculo: 16 slots, suficientes para enviar todos os 16 lotes por segundo à medida que chegam, com as 3 novas tentativas padrão da Queue e sem Dead-Letter Queue. Custa os mesmos US$ 1.539 e passa em "Um dia normal" (p95 de cerca de 1,4 s): 4 chamadas por segundo estão longe de qualquer limite.

"Um novo modelo de churn recalcula todos os clientes: 4 vezes os lotes durante 30 s" o quebra. O conector acompanha o Scheduler, então o CRM recebe cerca de 16 chamadas por segundo e recusa cerca de 6 delas. Cada lote recusado volta para a Queue, espera 1, 2 e 4 s, e é enviado de novo para a mesma multidão. Cerca de 37 lotes (3.700 clientes) esgotam as novas tentativas e se perdem. O teste falha por requisições descartadas em todas as sementes. Com uma Dead-Letter Queue ligada, os mesmos lotes acabam lá, e o teste ainda falha.

Aumentar "Máximo de novas tentativas" para 10 nos mesmos 16 slots também passa aqui (p95 de cerca de 24 s): cada lote continua batendo até uma chamada passar. Custa mais do que parece. Cada nova tentativa lê o lote no warehouse de novo, que fica cerca de 45% ocupado durante o recálculo em vez de cerca de 28%, e um CRM real conta os 429 contra sua cota diária ou bloqueia um cliente que continua ignorando-os. Ajustar o ritmo da sincronização abaixo do limite faz os mesmos lotes passarem sem nenhuma chamada recusada.

## O que o simulador deixa de fora

CRMs reais muitas vezes limitam chamadas por 10 segundos e por dia, além de por segundo, e respondem um 429 com um cabeçalho Retry-After; aqui o limite é um único bucket de 10 chamadas por segundo. Ferramentas reais de ETL reverso também calculam elas mesmas a diferença da tabela do warehouse; a consulta que encontra os clientes alterados não é simulada, e os lotes simplesmente aparecem na Queue. O campo "Limite de taxa da API" do conector não é simulado, então o número de slots é o limitador de ritmo. Se o CRM mescla os registros corretamente não é avaliado.

## Coisas para testar

- Defina o conector da referência com Concorrência por instância 16 e execute o teste oculto: a mesma Queue, agora com lotes perdidos.
- Tente a Concorrência por instância padrão de 4 e observe o p95 do recálculo chegar ao limite.
- Ligue a primeira tentativa a uma Dead-Letter Queue e conte o que cai nela durante o recálculo.
