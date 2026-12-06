## 1

Execute "Todo mundo busca ao mesmo tempo" e veja quão ocupado fica o cartão Search. A indexação e a busca dividem os mesmos shards. O que acontece com esse número em um dia em que os logs também triplicam?

## 2

O stream consegue guardar uma fila acumulada, mas uma fila acumulada é justamente o que este produto não pode ter: um lote esperando no stream é uma linha que ninguém consegue encontrar. O índice precisa acompanhar o minuto mais movimentado, não o médio. Um shard do Elasticsearch atende cerca de 650 operações por segundo (13 servidores a cerca de 20 ms cada), então conte as escritas e as buscas no pior momento e divida. As réplicas tiram buscas do primário, mas nunca escritas, então não ajudam na indexação.

## 3

Dê 6 shards ao cartão Elasticsearch. Mantenha o stream largo o bastante para alimentá-los: um stream Kafka com 128 partições, e 4 instâncias de Celery Indexer com Concorrência por instância 32 (128 slots) e tempo de serviço de 5 ms. O Collector e a Search API podem ficar nas 2 instâncias Go padrão cada, atrás de um AWS ALB.
