# Solução comentada

## Para onde vai a carga

9.500 agentes enviam um lote a cada 5 segundos: cerca de 1.900 escritas por segundo, mais cerca de 100 leituras de dashboards e alertas. Isso é pouco para um Time-Series Database. Um nó Mimir grava muito mais que isso, e em um dia normal o banco de dados fica cerca de 2% ocupado. A vazão não é o problema.

As séries são. 1.500.000 séries ativas precisam de dois nós para ficar abaixo do limite de 1.000.000 cada. Quando um deploy coloca um id de usuário em um rótulo, as séries viram 15.000.000. Em dois nós, isso dá 7.500.000 cada, quase quatro vezes os 2.000.000 a partir dos quais um nó recusa escritas. Para manter todo nó abaixo do dobro do limite, você precisaria de 8 nós, cerca de US$ 1.472 por mês só para o banco de dados, mais que o orçamento inteiro. E o acidente dura cerca de 20 segundos.

Então a pergunta não é como fazer o banco de dados aguentar a explosão. É onde as amostras esperam enquanto o banco de dados as recusa.

## O design de referência

Os agentes enviam tudo a um Load Balancer NGINX e a um App Server Go, o gateway do coletor, com as 2 instâncias padrão. O gateway publica cada envio em um Stream Apache Kafka com 96 partições e responde ao agente na hora. Quatro Celery Workers, os TSDB writers, consomem o stream e gravam em um Time-Series Database Grafana Mimir com 2 instâncias. O gateway também serve as leituras dos dashboards direto do banco de dados.

Ele custa cerca de US$ 966 por mês: US$ 368 pelo banco de dados, US$ 280 pelos writers, US$ 153 pelo Kafka, US$ 140 pelo gateway e US$ 25 pelo Load Balancer. Um dia normal tem um p95 de cerca de 29 ms do envio até o banco de dados, e os writers ficam cerca de 26% ocupados.

"Todos os agentes reiniciam e esvaziam o buffer" envia 3 vezes os envios por 10 segundos. Os writers sobem para cerca de 34% ocupados e o p95 fica em cerca de 29 ms.

"Um deploy adiciona um rótulo com um id de usuário" multiplica as séries por 10 a partir dos 15 s, por 20 s. Os dois nós do banco de dados recusam toda escrita durante esses 20 segundos. Os agentes não veem nada: o gateway só publica. Cada registro com falha fica na sua partição e é tentado de novo com um backoff crescente, e os registros atrás dele esperam no Kafka. Quando a mudança é revertida, as novas tentativas dão certo e os writers escoam a fila acumulada. Nada falha e nada se perde. As amostras da explosão chegam atrasadas: o p95 do teste fica em cerca de 31 s, abaixo dos 60 s que ele permite, e os writers ficam cerca de 55% ocupados no teste enquanto se recuperam.

Props alteradas em relação aos padrões:
- **Partições do stream 96** (padrão 6). Um stream entrega um registro por partição de cada vez. Com 6 partições, só 6 envios são gravados ao mesmo tempo, cerca de 900 por segundo: um dia normal já forma uma fila acumulada, com um p95 de cerca de 55,5 s.
- **Writers: 4 instâncias, concorrência 16, tempo de serviço 5 ms** (padrões 2, 8 e 100 ms). Decodificar um lote e repassá-lo leva poucos milissegundos, não uma tarefa de 100 ms. 64 slots deixam os writers escoarem a rajada do reinício e a fila acumulada depois do rollback. Com concorrência 8, a rajada do reinício fica na fila do Kafka, e esse teste falha com um p95 de cerca de 5,0 s.
- **Instâncias do banco de dados 2** (padrão 1). 1.500.000 séries em um nó ficam acima do limite todos os dias, e as escritas dele ficam quatro vezes mais lentas. Dois nós mantêm cada um abaixo do limite.

Para o desafio de custo, um design de prova custa US$ 642, 66% da referência. Ele mantém o stream, mas roda uma instância de gateway, três instâncias de writer e um único nó de banco de dados. Nestes testes, um nó acima do limite de séries ainda grava rápido o bastante, porque o banco de dados tem vazão de escrita de sobra; o que ele perde é a folga de rodar abaixo do limite todos os dias.

## Por que a primeira tentativa quebra

A primeira tentativa óbvia faz o gateway gravar cada envio direto no mesmo banco de dados Mimir de dois nós: sem stream e sem writers. Ela custa cerca de US$ 533 e passa nos dois testes visíveis, com um p95 de cerca de 22 ms.

Então a explosão de rótulos chega. Cada nó guarda 7.500.000 séries e recusa toda escrita. O gateway repassa a recusa ao agente, e o agente descarta o lote: cerca de 31,5% de todas as requisições do teste falham, todos os envios durante 20 segundos. Os dashboards continuam funcionando, mas mostram um buraco de 20 segundos em todas as métricas, justamente quando alguém está tentando entender o que o deploy fez.

Um banco de dados maior é a outra saída, e não cabe. O mesmo design direto com 8 nós de banco de dados passa nos três testes, por cerca de US$ 1.637 por mês, acima do orçamento de US$ 1.300.

A questão é esta: uma explosão de cardinalidade é uma questão de quando, não de se, e nenhum banco de dados acessível a absorve. Um stream entre o coletor e o banco de dados transforma uma escrita recusada em uma escrita atrasada. Os agentes nunca esperam o banco de dados, e as amostras são gravadas assim que o rótulo ruim é revertido.

## O que o simulador deixa de fora

Coletores reais também defendem o banco de dados diretamente: limites de séries por tenant, regras de relabel que descartam um rótulo ruim no gateway, e alertas sobre a contagem de séries. Agentes reais também guardam em buffer e tentam de novo por um tempo curto antes de descartar um lote. Um lote aqui é uma escrita, e as suas amostras não são contadas uma a uma. O teste reverte o deploy depois de 20 s; na vida real isso leva minutos, e a retenção do stream (horas) é o que torna a espera segura. Regras de alerta que leem durante a fila acumulada veem buracos até ela escoar; o simulador não mede isso.

## Coisas para tentar

- Remova o stream da referência e ligue o gateway ao banco de dados. Execute o teste oculto e compare os erros com as amostras atrasadas.
- Coloque o banco de dados em 8 instâncias no design ingênuo. Ele passa em todos os testes; veja o custo.
- Reduza os writers para concorrência 8 e execute a rajada do reinício. Veja a fila acumulada se formar no Kafka.
