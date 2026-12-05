# Solução comentada

## Para onde vai a carga

Em uma noite comum a carga é de 2.000 curtidas e 6.000 leituras de contagem por segundo, espalhadas por um milhão de posts. O post mais popular recebe cerca de 7% disso. Qualquer armazenamento razoável dá conta.

A celebridade muda a forma, não só o tamanho. O teste oculto multiplica o tráfego por 4 durante 30 segundos, a partir dos 20 segundos, e deixa a popularidade muito mais íngreme (Zipf 1,6). Agora um post recebe cerca de 44% de tudo: cerca de 3.500 curtidas e 10.500 leituras de contagem por segundo, todas em uma chave.

Um banco de dados particionado (Cassandra, DynamoDB) espalha as chaves pelas partições, mas uma chave vive em exatamente uma. A vazão dela é a vazão de uma partição, não importa quantas partições a tabela tenha. Essa é a armadilha: a carga total cabe, e uma chave não.

## O design de referência

Um AWS ALB envia o tráfego para 5 App Servers Go. Cada curtida é publicada em um stream Kafka com 32 partições. 4 workers Celery, os agregadores, com 1 ms de trabalho por curtida, o consomem e gravam o contador do post em um Cache Redis usado como armazenamento. Os App Servers leem as contagens do mesmo Redis. Um card Redis atende todas as suas chaves de um único lugar, então o post quente pode usar o card inteiro, e o contador que as curtidas atualizam é o mesmo que os leitores veem.

Custa cerca de US$ 832 por mês: US$ 350 pelos App Servers, US$ 280 pelos agregadores, US$ 153 pelo Kafka, US$ 25 pelo ALB e US$ 24 pelo Redis. Uma noite comum tem um p95 de cerca de 18,6 ms, com os App Servers cerca de 17% ocupados, os agregadores cerca de 22% e o Redis cerca de 9%.

"Uma celebridade publica uma foto" passa sem erros e com um p95 de cerca de 19,0 ms. Os App Servers chegam a cerca de 43% ocupados, os agregadores a cerca de 56% e o Redis a cerca de 22%. A concentração não muda nada para o Redis, porque nenhuma chave tem uma parcela menor do card que qualquer outra.

Estas props diferem dos padrões:
- **Partições do Kafka 32** (padrão 6). Um stream entrega uma mensagem por partição de cada vez. Com 6, uma noite comum já forma uma fila acumulada (um p95 de cerca de 6,0 s), e o teste da celebridade reprova com cerca de 7,8% de erros.
- **Agregadores: 4 instâncias, 1 ms de trabalho** (padrões 2 e 100 ms). Somar um a um contador é um trabalho minúsculo; 4 instâncias com a concorrência padrão do Celery de 8 dão 32 slots, um por partição.
- **Instâncias de App Server 5** (padrão 2). As 32.000 requisições por segundo do pico os deixam abaixo de meio ocupados.
- **TTL do Redis 86.400 s** (padrão 300 s). Um contador é a única cópia da contagem, então ele não pode expirar.

Não há desafio de custo aqui: nenhum design que passou nos dois testes ficou abaixo de 80% do custo da referência.

## Por que a primeira tentativa quebra

A primeira tentativa óbvia mantém os mesmos App Servers, stream e agregadores, e guarda os contadores no Cassandra com 2 partições: cada curtida é um incremento na linha do post, e as contagens são lidas da mesma tabela. Custa cerca de US$ 1.308 por mês e passa em uma noite comum com um p95 de cerca de 23,6 ms, com o Cassandra cerca de 45% ocupado.

O teste da celebridade reprova com cerca de 28,4% de erros e um p95 de cerca de 23,2 s. O Cassandra fica cerca de 75% ocupado em média, o que esconde o quadro real: a partição que guarda o post quente está cheia e descartando requisições, enquanto a outra tem folga. Os agregadores esperam pela partição cheia, o stream acumula, e as leituras de contagem do post quente falham junto.

Mais partições não ajudam. Com 8 partições os contadores custam cerca de US$ 2.808, acima do orçamento, e o teste da celebridade ainda reprova com cerca de 8,2% de erros, enquanto o Cassandra fica só cerca de 24% ocupado em média. A chave quente ainda vive em uma partição.

A questão é esta: quando uma chave leva uma grande parcela do tráfego, a capacidade por chave importa mais que a capacidade total. Conte-a em um lugar onde uma única chave pode usar a máquina inteira, atrás de um log que guarda toda curtida, e leia-a do mesmo lugar.

## O que o simulador deixa de fora

Agregadores reais somam muitas curtidas em memória e gravam um incremento por post a cada segundo, mais ou menos, o que reduz as escritas de um post quente de milhares para uma por segundo; o simulador grava o contador uma vez por curtida, então a referência dimensiona o Redis para toda curtida. Dividir um contador quente em várias chaves (write sharding) e replicar uma chave de leitura quente não são modelados. O Redis aqui não tem persistência: se ele morrer, os contadores teriam que ser reconstruídos a partir do stream, o que não é testado.

## Coisas para testar

- Dê ao Cassandra da primeira tentativa 8 partições e rode o teste oculto. Compare a ocupação média com os erros.
- Volte as partições do Kafka da referência para 6 e rode uma noite comum.
- Leia as contagens de um cache na frente do Cassandra mas continue gravando-as lá. Qual metade do tráfego do post quente ainda falha?
