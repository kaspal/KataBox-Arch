## 1

O modelo de fraude é uma chamada no meio do checkout. O que acontece com um pagamento, e com a API que o segura, se essa chamada de repente levar várias vezes mais do que o normal?

## 2

Uma chamada de modelo em linha precisa de um orçamento de latência. A pontuação é opcional: quando ela atrasa, as regras podem decidir, e o pagamento segue. Então pare de esperar pelo modelo depois de um tempo definido, bem abaixo do p95 de 60 ms, e deixe espaço para a leitura do cache. Sem um limite, um modelo lento deixa todo pagamento lento, e as requisições em espera enchem a API até ela falhar.

## 3

Servidores parceiros → um AWS ALB → 6 instâncias de API Go com Timeout da chamada de 30 ms. A API lê as características em um cache Redis (Memória 16 GB) e chama um card Model Inference NVIDIA Triton com 2 instâncias e Tipo de modelo em Classificador. Para os eventos, a API publica em um stream Apache Kafka com 24 Partições, consumido pelo Apache Flink com 2 instâncias, que grava as características no mesmo Redis.
