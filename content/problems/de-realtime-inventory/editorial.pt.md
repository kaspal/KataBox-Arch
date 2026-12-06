# Solução comentada

## Para onde vai a carga

As leituras são o número grande e a parte fácil: cerca de 5.000 consultas de estoque por segundo, quase todas respondidas pelo Redis em bem menos de um milissegundo. A parte difícil é quão antiga está a cópia do Redis quando um comprador a lê.

Uma contagem fica desatualizada do momento em que sua mudança é confirmada até o modelo de leitura tê-la. Então as leituras desatualizadas vêm de dois números: quantas mudanças estão esperando a cada momento, e com que frequência os compradores leem esses itens. A lei de Little dá o primeiro: mudanças por segundo × quanto tempo cada uma espera.
- **Atualizado uma vez por minuto**, uma mudança espera o fim do seu minuto mais alguns segundos, cerca de 35 s em média. Em um dia normal isso dá 50 × 35 ≈ 1.750 contagens desatualizadas a cada momento; durante a promoção, 1.000 × 35 ≈ 35.000.
- **Aplicado mudança por mudança**, uma mudança espera uma viagem pelo stream e pelo consumidor, cerca de 10 ms: em um dia normal menos de uma contagem desatualizada por vez, durante a promoção cerca de 10.

Os itens populares são os que os compradores consultam e os que vendem, então as contagens desatualizadas são exatamente as que estão sendo lidas. É por isso que uma atualização que parece frequente o bastante deixa tantas leituras erradas.

O segundo número é a vazão. Cada mudança segura um slot de consumidor, e uma partição do stream, por cerca de 10 ms enquanto o consumidor lê as reservas do item e grava no Redis. Durante a promoção chegam cerca de 1.000 mudanças por segundo: cerca de 10 em andamento. Um pipeline que carrega menos fica para trás, as mudanças ficam na fila do Stream, e cada uma delas chega atrasada e sua contagem fica desatualizada enquanto espera.

## O design de referência

Um AWS ALB envia o tráfego a 2 App Servers Go. Eles leem o Redis em cache-aside, com o PostgreSQL atrás dele, e confirmam as mudanças de estoque no PostgreSQL. O PostgreSQL publica toda mudança confirmada em um Stream Apache Kafka com 16 partições. O Apache Flink, 4 instâncias com os 4 slots padrão cada (16 slots) e sem janela, pega cada mudança assim que ela chega, lê as reservas do item no PostgreSQL e grava a nova contagem no Redis. O Redis mantém os valores padrão (2 GB, TTL de 300 s): uma escrita do Flink atualiza a contagem, e uma contagem que ninguém muda é relida do PostgreSQL quando expira.

Ele custa cerca de US$ 882 por mês: US$ 280 para o Flink, US$ 260 para o PostgreSQL, US$ 153 para o Kafka, US$ 140 para os App Servers, US$ 25 para o ALB e US$ 24 para o Redis.

"Um dia normal" tem um p95 de cerca de 20 ms, nenhum erro, nada perdido e 0,00% de leituras desatualizadas. "Promoção de fim de semana: vinte vezes as mudanças de estoque" tem um p95 de cerca de 26 ms e 0,05% de leituras desatualizadas, com o Flink cerca de 63% ocupado. As mudanças de estoque são cerca de um décimo do tráfego da promoção, então a conclusão delas, do caixa até o Redis ter a mudança, está dentro desse p95: dezenas de milissegundos.

Tanto as partições quanto os slots tiveram que crescer:
- Com os valores padrão, 6 partições e 2 instâncias Flink (8 slots), as mudanças da promoção ficam na fila do Stream: o p95 chega a cerca de 18,0 s e 11,6% das leituras ficam desatualizadas. O Spark Structured Streaming sem janela dá os mesmos números.
- 4 instâncias Flink em 6 partições não são melhores (18,0 s, 11,6%): as partições são o teto.
- 16 partições nas 2 instâncias Flink padrão chegam a cerca de 6,8 s e 7,4% de desatualizadas: agora os 8 slots são o teto, 100% ocupados.
- 12 partições e 3 instâncias Flink passam (p95 de cerca de 27 ms), mas o Flink fica cerca de 83% ocupado; 16 e 4 deixam espaço para uma promoção maior.

Este problema não tem desafio de custo: o design mais barato que a busca provou custa cerca de US$ 724, 82% do design de referência, acima dos 80% de que um desafio precisa.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum mantém os mesmos cards mas trata o modelo de leitura como um relatório: o Spark Structured Streaming junta as mudanças em janelas de um minuto (Janela Tumbling, 60 s) e as grava no Redis quando cada minuto fecha, como faria um job que consulta o banco de dados a cada minuto. Ela custa cerca de US$ 742.

Em um dia normal ela passa: cerca de 1.750 contagens estão desatualizadas a cada momento, e 3,89% das leituras são desatualizadas, abaixo do limite de 5%. O p95 é de cerca de 20 ms, porque as leituras o dominam.

A promoção a quebra. Vinte vezes as mudanças deixam cerca de 35.000 contagens desatualizadas ao mesmo tempo, a maioria delas os itens populares que os compradores estão consultando: 25,1% das leituras são desatualizadas, cinco vezes o limite. A cada minuto o job também aplica as mudanças de um minuto de uma vez, e as leituras de reservas delas chegam ao PostgreSQL em uma rajada que ele não consegue enfileirar; as que ele recusa são tentadas de novo, então nada se perde, mas o modelo de leitura também não fica nem um pouco mais atual.

Nenhum dimensionamento corrige um intervalo de atualização. A questão é esta: um modelo de leitura é tão atual quanto o caminho que o alimenta. Leia as mudanças confirmadas do log do banco de dados à medida que acontecem, aplique cada uma por si só, e dimensione as partições do stream e os slots dos consumidores para a hora mais movimentada, para que uma mudança espere milissegundos, não até o próximo minuto.

## O que o simulador deixa de fora

O simulador mede uma mudança de estoque até o modelo de leitura tê-la, mas o p95 da primeira tentativa fica em cerca de 19 ms mesmo na promoção: as mudanças que esperam seu minuto não aparecem nesse percentil aqui. As leituras desatualizadas é que mostram o atraso dela, e é por isso que este problema as limita. As leituras desatualizadas são contadas quando uma leitura encontra uma cópia mais antiga que o último commit, seja qual for a mudança: uma contagem que foi de 57 para 56 está tão desatualizada quanto uma que foi de 1 para 0. O Debezium não é um card separado; os snapshots, offsets e reinícios dele não são simulados, nem a ordem das mudanças entre partições (as mudanças de um item mantêm a ordem). As reservas são uma leitura do PostgreSQL aqui; um serviço de disponibilidade real poderia guardá-las no próprio estado do consumidor. O Redis não é replicado: um reinício o esvaziaria, e as leituras recorreriam ao PostgreSQL até as contagens serem preenchidas de novo; nenhum teste faz isso aqui. O caixa espera só pelo commit; a corrida entre dois caixas vendendo a última unidade é outro problema (estoque em vários armazéns, no Core Set 4).

## Coisas para testar

- Defina o Flink do design de referência com Janela Tumbling, 60 s, e rode o dia normal, depois a promoção.
- Volte o Kafka para 6 partições e rode a promoção. Observe a fila acumulada do Stream e as leituras desatualizadas.
- Dê de novo 2 instâncias ao Flink com 16 partições e veja qual teto é atingido agora.
