## 1

Qual é a idade de uma mudança quando ela chega ao índice? Se o catálogo passa por um novo embedding em lote uma vez por noite, um preço mudado às 9 da manhã fica errado em toda resposta até a manhã seguinte. O que precisa acontecer com cada mudança, uma por vez, para que ela apareça nas respostas em segundos?

## 2

Deixe o stream de mudanças do banco conduzir o índice: um worker consome cada mudança confirmada, gera o embedding do produto e escreve o vetor. Depois dimensione esse caminho para o minuto mais movimentado, não para a média. Um Stream entrega uma mensagem por partição de cada vez, e cada mudança leva cerca de 0,2 s de um Worker, então as partições limitam quantas mudanças por segundo você consegue processar. Seis vezes as mudanças exigem várias vezes as partições.

## 3

Conecte o catálogo PostgreSQL a um Stream Apache Kafka com 48 partições, consumido por um Worker Celery com Concorrência por instância 32 que chama o cartão de embeddings NVIDIA Triton (Tipo de modelo "Embeddings") e escreve em um cartão vetorial Qdrant (Vetores (milhões) 2). Os App Servers (Go, 2 instâncias) chamam o mesmo cartão de embeddings, o cartão vetorial e um cartão Claude API para as perguntas.
