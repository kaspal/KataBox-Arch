## 1

Um incidente faz todo serviço registrar três vezes mais logs, e um consumidor pode cair a qualquer momento. O que limita quantos lotes seu pipeline arquiva ao mesmo tempo, e o que acontece com os lotes que um consumidor morto estava segurando?

## 2

Um stream entrega uma mensagem por partição de cada vez, então o número de partições limita quantos lotes são arquivados ao mesmo tempo; dê a ele partições suficientes para um fluxo triplicado, e slots de Worker suficientes para manter toda partição ocupada. Depois divida esses Workers em mais de um card. Quando um consumidor morre, os lotes que ele segurava esperam o timeout de sessão do stream antes de os outros os assumirem, e se ele era seu único consumidor, nada é enviado.

## 3

Use um stream Kafka com cerca de 128 partições, e dois cards Celery Shipper de 10 instâncias cada: com a concorrência padrão do Celery de 8, são 160 slots, e qualquer um dos cards aguenta um dia normal sozinho. Os Shippers gravam no S3; o Collector envia as buscas para o Elasticsearch.
