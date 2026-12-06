## 1

Se cada verificação e cada impressão tocam a linha da campanha no banco de dados, onde cai o lançamento de uma grande marca? Mais shards mudariam qual shard guarda essa única linha?

## 2

Tire o orçamento do caminho da requisição. Os servidores de anúncios só precisam ler um número, e um cache pode responder isso. O gasto pode ir para um stream, e um Stream Processor pode somá-lo por campanha em janelas curtas de tempo de evento e gravar o restante. Mantenha as janelas curtas para que o orçamento fique pouco atrás; deixe o gasto tardio dos apps atualizar uma janela fechada em vez de esperar por ele.

## 3

6 servidores de anúncios Go leem um Dragonfly Cache (TTL 86.400 s) e publicam o gasto em um stream Kafka. Um Stream Processor Flink (2 instâncias) o consome com janelas tumbling de 1 s, um watermark de 1 s e um atraso permitido de 60 s, e grava no mesmo cache.
