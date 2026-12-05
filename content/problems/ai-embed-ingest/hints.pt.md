## 1

A sua conta recebe 600.000 tokens por minuto, e um dia normal usa cerca de um terço disso. O que acontece com um documento que chega quando a cota do minuto já foi gasta, e o que acontece com a pessoa que está fazendo o upload enquanto a API de embeddings demora?

## 2

Um erro de limite de taxa é um "agora não", não um "nunca". Deixe o documento esperar em algum lugar durável e tente de novo um pouco depois, em vez de falhar o upload. Os workers que fazem as chamadas precisam de vagas suficientes para gastar a cota inteira, mas mais vagas do que isso só colecionam mais 429: o limite do provedor é o teto real.

## 3

Faça os App Servers (2 instâncias Go) publicarem cada documento em uma Queue Amazon SQS com Máximo de novas tentativas em 10, para que uma chamada recusada volte depois de 1 s, 2 s, 4 s e assim por diante. Um Worker Celery com 3 instâncias e concorrência de 12 a consome, chama o cartão OpenAI API (Tipo de modelo Embeddings, 3.000 requisições e 600.000 tokens por minuto) e escreve o vetor em um Banco de dados vetorial pgvector.
