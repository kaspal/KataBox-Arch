## 1

O modelo de chat é a parte cara, mas não é a única coisa pela qual toda pergunta espera. Quantas buscas por segundo um shard do seu Banco de dados vetorial consegue executar, e quão perto disso fica um dia normal? O que acontece com uma pergunta quando o único nó vetorial que ela pode consultar some?

## 2

Um shard executa 16 buscas ao mesmo tempo, e uma busca sobre um bilhão de vetores leva cerca de 70 ms, então um shard chega no máximo a pouco mais de 200 buscas por segundo. Mais shards adicionam slots de busca. Um segundo nó ligado com Replicar também adiciona slots, e continua respondendo quando o primeiro é perdido. Mas quando um nó é perdido, o sobrevivente carrega sozinho todas as buscas, então precisa de slots suficientes para isso.

## 3

Coloque um AWS ALB na frente de 4 Go App Servers com concorrência de 512 por instância (cada um mantém seu slot durante a resposta inteira). Gere os embeddings no NVIDIA Triton, 2 instâncias, tipo de modelo "Embeddings", velocidade do prompt de 50.000 tokens/s. Busque em um Banco de dados vetorial Qdrant com 2 shards e 1.000 milhões de vetores, ligado com Replicar a um segundo Qdrant com as mesmas configurações, e consulte os dois a partir dos App Servers. Responda com vLLM em GPU, 12 instâncias com 128 slots de lote por GPU. Defina o timeout do cliente web em 15.000 ms.
