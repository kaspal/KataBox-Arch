## 1

Todo inquilino compartilha a mesma busca vetorial e as mesmas GPUs. O que acontece com a pergunta de um inquilino pequeno quando um inquilino envia quinhentas perguntas por segundo? E o que você pode limitar por inquilino, quando não pode dar a cada inquilino os próprios cartões?

## 2

Um Rate Limiter mantém um bucket por chave de API, então um único Limite restringe cada inquilino separadamente. Ele não pode ficar abaixo do tráfego do inquilino grande depois que ele move seus times (cerca de 80 por segundo), ou você recusa um inquilino pagante. O contrato diz 100. Depois dimensione os cartões compartilhados para o pior que um limite ainda deixa entrar: o tráfego normal de todos os outros mais um inquilino a 100 por segundo, cerca de 190 perguntas por segundo. As GPUs deixam toda resposta mais lenta à medida que enchem, então deixe folga nelas.

## 3

Coloque um Rate Limiter, Redis token bucket, com Limite 100 e Rajada 100, entre o cliente web e um AWS ALB. Atrás dele, 4 App Servers Go com concorrência de 512 por instância. Embeddings no NVIDIA Triton, 1 instância, tipo de modelo "Embeddings", velocidade do prompt de 50.000 tokens/s. Busca em um Vector Database Qdrant com 1 shard e 500 milhões de vetores. Respostas com vLLM em GPU, 10 instâncias com 128 slots de lote por GPU. Defina o timeout do cliente web em 15.000 ms.
