## 1

O produto só precisa saber que seu evento está seguro. Ele precisa esperar até o evento também estar pesquisável? E o que acontece com um evento que chega enquanto o cluster de busca não consegue recebê-lo?

## 2

Coloque um stream entre os App Servers e o índice. O App Server confirma o evento assim que ele está no stream, e os workers o indexam dali no ritmo que o índice aguenta. Uma rajada então espera no stream, e uma queda só atrasa a indexação: o stream guarda cada registro até um worker gravá-lo.

## 3

Ligue App Servers Go para publicar em um Stream Apache Kafka, e indexadores Celery para consumi-lo e gravar no OpenSearch; as buscas continuam indo direto dos App Servers para o OpenSearch. Um stream entrega cada partição a um consumidor por vez, então aumente as Partições bem acima do padrão (o design de referência usa 128) ou os indexadores ficam parados. 6 instâncias Celery com uma Concorrência por instância de 32, 2 App Servers e 6 Shards no OpenSearch são mais que suficientes.
