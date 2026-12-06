# Solução comentada

## Para onde vai a carga

Todo evento, ao vivo ou reprocessado, segura um slot do Flink por cerca de 15 ms: cerca de 5 ms de processamento, depois a escrita no PostgreSQL e os saltos ao redor dela. Então um slot faz cerca de 67 eventos por segundo, e um card Stream Processor com 2 instâncias de 4 slots faz cerca de 540. Essa é a única etapa que importa: os App Servers, o Kafka e o PostgreSQL ficam cada um menos de 10% ocupados em todos os testes.

A hora normal pede 600 eventos por segundo (300 ao vivo, 300 reprocessados). Os testes ocultos mudam isso de dois jeitos:

- O pico da noite com o reprocessamento acelerado envia 750 eventos ao vivo e 1.800 reprocessados por segundo: 2.550 no total.
- Perder um card Stream Processor tira cerca de 540 eventos por segundo de processamento, pelo resto do teste.

A pergunta é quem paga por isso. Um evento ao vivo é medido pela conclusão, então cada segundo que ele espera é um segundo de atraso nos dashboards. Um evento reprocessado é medido pela resposta: uma vez que o Stream dele o recebeu, ele pode esperar quanto quiser. Um Stream é first in, first out, e os eventos reprocessados não têm nenhuma marca que deixaria "Ao vivo antes do volume (prioridade)" colocar os ao vivo na frente: em um tópico Kafka eles são só offsets mais antigos. Então o único jeito de manter os eventos ao vivo fora da fila do reprocessamento é dar ao reprocessamento uma fila, e um processador, só dele.

## O design de referência

Um AWS ALB envia os eventos a 2 App Servers Go, que os publicam em um Stream Apache Kafka com 16 Partições e uma Retenção de 720 horas (30 dias). Dois Stream Processors Apache Flink, cada um com 2 instâncias, uma Concorrência por instância de 4 e 200 Registros por segundo por slot, o consomem: esse é o grupo de consumidores ao vivo, e ele só lê eventos novos. Eles gravam no PostgreSQL.

O reprocessamento é um segundo pipeline. O Scheduler Airflow, que representa o reprocessamento lendo o mês de volta, publica no próprio Stream Kafka com 8 Partições, e um terceiro card Flink com 2 instâncias roda o código corrigido nele e grava no mesmo PostgreSQL. No Kafka real, isso é um segundo grupo de consumidores no mesmo tópico, iniciado nos offsets de 30 dias atrás; o segundo card Stream é o jeito de o simulador lhe dar os próprios offsets e o próprio limite de partições.

Ele custa cerca de US$ 1.171 por mês: US$ 420 pelos três cards Flink, US$ 260 pelo PostgreSQL, US$ 306 pelos dois Streams Kafka, US$ 140 pelos App Servers, US$ 25 pelo ALB e US$ 20 pelo Airflow. Na hora normal os dois cards Flink ao vivo ficam cerca de 28% ocupados cada, o card de reprocessamento cerca de 54%, e o p95 fica em cerca de 37 ms.

"O pico da noite, com o reprocessamento acelerado a 6 vezes o ritmo dele" envia 750 eventos ao vivo por segundo ao grupo de consumidores ao vivo, que fica cerca de 68% ocupado, e 1.800 eventos reprocessados por segundo ao card de reprocessamento, que consegue fazer cerca de 540. O card de reprocessamento fica 100% ocupado e o Stream dele enche cerca de 1.260 eventos por segundo, até cerca de 75.000 no fim do teste. Nada disso chega aos eventos ao vivo: o p95 fica em cerca de 37 ms, sem erros e sem nada perdido. Acelerar o reprocessamento só deixou mais longa a fila do próprio reprocessamento.

"Um Stream Processor cai durante o reprocessamento" derruba o primeiro card Stream Processor aos 20 s, de vez. Na referência, esse é um dos dois cards ao vivo. O outro carrega os 300 eventos ao vivo por segundo sozinho, cerca de 56% ocupado, e o p95 fica em cerca de 37 ms. Os poucos eventos que o card morto estava segurando voltam depois do Timeout de sessão do Stream (45 s) e vão para o sobrevivente; são poucos demais para mexer no p95. Se o card perdido fosse o de reprocessamento, o reprocessamento pararia e esperaria no seu Stream, e os eventos ao vivo não perceberiam. De qualquer jeito, a perda fica do próprio lado.

Outros designs que passam, e alguns que não:

- Um grupo de consumidores para tudo, dimensionado para o pior caso: dois cards Flink com 5 instâncias cada e 40 Partições passam nos três testes por cerca de US$ 1.298, 11% a mais que a referência. Eles só passam porque o teste para em 6 vezes o ritmo: um reprocessamento que lê o mais rápido que consegue não tem esse limite, e um grupo compartilhado nunca tem o bastante.
- O mesmo com 4 instâncias por card (US$ 1.158) passa na hora normal e no processador perdido, mas não no reprocessamento acelerado (p95 de cerca de 8,6 s).
- O pipeline de reprocessamento separado, mas com um card Flink ao vivo de 4 instâncias em vez de dois de 2, custa o mesmo que a referência e falha no processador perdido com um p95 de mais de um minuto: o card perdido era o único ao vivo.
- Um card de reprocessamento com 1 instância ainda passa (cerca de US$ 1.101). O reprocessamento só leva o dobro do tempo; os testes não avaliam quanto tempo ele leva.

Não há desafio de custo para este problema: o design mais barato que a busca encontrou e que passa em todos os testes custa cerca de US$ 1.031, 88% da referência.

## Por que a primeira tentativa quebra

A primeira tentativa comum rebobina o job ao vivo: um Stream Kafka com 16 Partições (Retenção 720 horas), dois cards Flink com 2 instâncias cada, e o Scheduler publicando o reprocessamento no mesmo Stream, então um único grupo de consumidores faz os dois trabalhos. Ela custa cerca de US$ 878 e passa na hora normal: 600 eventos por segundo sobre cerca de 1.080 por segundo de processamento, cada card cerca de 54% ocupado, com um p95 de cerca de 37 ms.

Com o pico da noite e o reprocessamento acelerado, chegam 2.550 eventos por segundo e cerca de 1.080 são processados. Os dois cards ficam 100% ocupados, e cada novo evento ao vivo entra no fim de uma pilha que cresce cerca de 1.470 eventos por segundo. O p95 de cada segundo passa de 5 s cerca de 8 s depois do início do teste, e o p95 do teste fica em cerca de 49,3 s.

Quando um card Flink cai, o sobrevivente recebe todos os 600 eventos por segundo e consegue fazer cerca de 540. A pilha cresce mais devagar, cerca de 60 por segundo, mas nunca para: o p95 de cada segundo passa de 5 s cerca de 84 s depois do início do teste, e o p95 do teste fica em cerca de 7,8 s. Nos dois testes nada falha e nada se perde; todo evento continua no Stream. Os dashboards só estão desatualizados.

Ligar "Ao vivo antes do volume (prioridade)" não muda nada aqui: nenhum evento está marcado como volume, porque um evento reprocessado é o mesmo evento lido de novo. Essa é a diferença em relação ao problema de backfill (DE 12), cujos lotes históricos entravam pela API e podiam ser marcados.

A questão é esta: um reprocessamento não compartilha nada que não precise. Rode-o como o próprio grupo de consumidores no próprio processador, para que a velocidade e as falhas dele fiquem com ele, e mantenha uma reserva do lado ao vivo, porque um pipeline ao vivo que perde um processador ainda precisa carregar o pico ao vivo.

## O que o simulador deixa de fora

Grupos de consumidores do Kafka não são modelados: um card Stream entrega cada evento a um dos seus consumidores. O segundo card Stream da referência representa o mesmo tópico lido por um segundo grupo de consumidores, com os próprios offsets; em um cluster real ele não custaria brokers extras. A retenção também não é simulada: a Retenção de 720 horas está lá para mostrar os 30 dias de que o reprocessamento precisa. O reprocessamento é uma taxa de chegada fixa a partir do card Scheduler. Um reprocessamento real lê o mais rápido que o consumidor consegue e nunca se acumula; aqui os eventos que ele não consegue processar esperam no seu Stream, que guarda até 100.000 (além disso, as publicações são recusadas). Quanto tempo o reprocessamento leva não é avaliado, nem gravar as linhas corrigidas em uma nova versão da tabela e trocar os dashboards para ela; os dois pipelines gravam em um único card PostgreSQL, que tem bastante folga. O simulador deixaria mais slots por instância processarem mais, o que um job limitado por CPU não consegue; é por isso que o enunciado fixa a Concorrência por instância e os Registros por segundo por slot. Um card Flink que morre reprocessa os registros desde o último checkpoint, e o simulador conta essas duplicatas (cerca de 3.000 no teste do processador perdido da referência), mas este problema não as avalia (veja DE 11, Clickstream Sessionization). Os rebalanceamentos de grupos de consumidores, que pausam um grupo compartilhado real quando um membro sai, não são simulados. O reprocessamento inteiro leva dias; cada teste vê um ou dois minutos dele.

## Coisas para tentar

- Na referência, ligue o Scheduler ao Stream ao vivo em vez do Stream de reprocessamento, e execute o reprocessamento acelerado. Veja os eventos ao vivo esperarem atrás do mês.
- Substitua os dois cards Flink ao vivo por um de 4 instâncias e execute o processador perdido. Mesma capacidade, mesmo custo, e nada sobra quando ele morre.
- Dê ao card de reprocessamento 1 instância e observe o Stream dele durante o reprocessamento acelerado. O processador do reprocessamento decide quanto tempo o reprocessamento leva, e nada mais decide.
