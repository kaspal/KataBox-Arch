# Solução comentada

## Para onde vai a carga

25.000 medidores enviam uma leitura a cada 10 segundos: 2.500 leituras por segundo, cada uma uma escrita no Time-Series Database. Um nó aceita 4.000 pontos por segundo, então em um dia normal um nó basta, a cerca de 62% da capacidade. As 25.000 conexões MQTT são fáceis para o IoT Broker: duas instâncias EMQX aguentam até 2.000.000.

Os testes ocultos pressionam os dois limites do nó do banco de dados. Quando a frota se reconecta depois de uma queda de rede, as leituras chegam 4 vezes mais rápido por 20 segundos (a partir dos 20 s): 10.000 por segundo, duas vezes e meia o que um nó grava. Quando a atualização de firmware acrescenta um rótulo, as 250.000 séries viram 2.500.000 por 20 segundos. Um nó indexa 1.000.000; acima de 2.000.000 ele recusa as escritas.

Então as perguntas são: onde as leituras esperam quando chegam mais rápido do que o banco de dados grava, e de quantos nós as séries precisam?

## O design de referência

Os medidores mantêm as conexões MQTT em um IoT Broker EMQX com as 2 instâncias padrão. As leituras entram por um App Server Go (2 instâncias), que publica cada uma em um Stream Apache Kafka com 192 partições. Seis Workers Celery (concorrência de 32 por instância, tempo de serviço de 2 ms) consomem o stream e gravam em um Time-Series Database InfluxDB com 3 instâncias a 4.000 pontos por segundo cada. Ele custa cerca de US$ 1.405 por mês: US$ 552 para o banco de dados, US$ 420 para os workers, US$ 153 para o Kafka, e US$ 140 cada para o broker e os App Servers. Um dia normal tem um p95 de cerca de 56 ms da leitura até o banco de dados, e nenhum erro.

O stream faz o trabalho em "A frota se reconecta depois de uma queda de rede". O App Server só publica, então responde rápido seja o que for que o banco de dados faça. Os workers tiram as leituras do stream tão rápido quanto os slots deles permitem, e esse ritmo fica abaixo do que os três nós gravam, então nada é recusado: as leituras extras esperam no Kafka, e os workers alcançam alguns segundos depois do fim da rajada. A atualidade dos dados escorrega enquanto eles esperam. Esse teste permite um p95 de 10 s, e o design fica em cerca de 4,8 s, com o pior segundo em cerca de 5,2 s e nenhum erro.

"Uma atualização de firmware multiplica as séries por 10" é onde o orçamento de séries importa. Com 3 instâncias, cada nó guarda 2.500.000 / 3 ≈ 833.000 séries durante a explosão, ainda abaixo do limite de 1.000.000. As escritas mantêm a velocidade normal, e o p95 fica em cerca de 56 ms sem erros. Planejar as séries por nó com espaço para uma surpresa de dez vezes é o que decide o número de instâncias aqui, mais do que os pontos por segundo.

A busca do desafio de custo não encontrou nenhum design abaixo de 80% do custo do design de referência (o melhor que ela alcançou foi 85%), então este problema não tem desafio de custo.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é o mesmo IoT Broker e os mesmos App Servers, com o App Server gravando direto em um nó InfluxDB a 4.000 pontos por segundo: sem stream e sem workers. Ela custa cerca de US$ 464 e passa em "Um dia normal" com um p95 de cerca de 52 ms; o banco de dados roda cerca de 75% ocupado.

Quando a frota se reconecta, 10.000 leituras por segundo atingem um nó que grava 4.000. A fila dele enche em um instante e ele recusa o resto: cerca de dois terços das leituras falham durante a rajada, 44,2% ao longo do teste inteiro. Adicionar nós ao banco de dados sem um stream também não resolve. Com 3 nós e sem stream, os App Servers esperam eles mesmos por cada escrita, os slots deles enchem, e 34,2% das leituras ainda falham.

A atualização de firmware é pior para um nó: 2.500.000 séries em um nó com limite de 1.000.000 passa do dobro do limite, então ele recusa toda escrita por 20 segundos. Isso dá 32,7% de erros ao longo do teste.

A questão é esta: uma rajada que você pode esperar passar pertence a um stream, não à fila do banco de dados. Um stream guarda as leituras e os workers as entregam em um ritmo que o banco aguenta, então uma rajada custa alguns segundos de atualidade em vez de leituras perdidas. E dimensione um banco de séries temporais pelas séries, além dos pontos: conte as séries por nó, e deixe espaço para o rótulo que alguém vai acrescentar por engano.

## O que o simulador deixa de fora

A queda de rede em si não é simulada: os medidores ficam conectados o tempo todo, e o teste só reproduz o envio das leituras guardadas como 4 vezes a taxa normal por 20 segundos. A verdadeira tempestade de reconexões no broker (medidores caindo e se reconectando juntos) não faz parte deste problema. Uma leitura aqui entra por um card App Server que representa a ponte do broker, porque o simulador começa toda requisição em um serviço; a taxa de mensagens e o QoS do broker não afetam as leituras. Cada leitura é um ponto; medidores reais muitas vezes agrupam muitos pontos em uma escrita. Pontos por segundo e o limite de séries são o que você digita no card, não um tamanho de nó medido, então o enunciado os fixa. Retenção, downsampling, compressão e tamanho de disco não são simulados, nem o preço de guardar os pontos.

## Coisas para testar

- Coloque o banco de dados com 2 instâncias no design de referência e rode a atualização de firmware. Cada nó guarda 1.250.000 séries, grava quatro vezes mais devagar, e o stream enche: o p95 sobe para cerca de 5,9 s.
- Remova o stream e dê 3 instâncias ao banco de dados. Rode a rajada de reconexão e observe os App Servers, não o banco de dados.
- Dê menos slots aos workers e rode a rajada de reconexão. Compare quanto tempo o stream leva para esvaziar com o limite de 10 s.
