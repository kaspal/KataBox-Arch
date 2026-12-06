## 1

Cada busca ocupa um slot do App Server até o site responder. Quantos slots ficam ocupados ao mesmo tempo se toda publicação busca o seu site, e o que acontece com esse número quando os sites levam 4 segundos em vez de 200 ms?

## 2

Duas correções separadas. A maioria das publicações são links que alguém já publicou, então guarde as prévias que você buscou e responda a partir delas: muito menos buscas saem dos seus servidores. E como uma prévia é opcional, não espere muito por uma: um App Server que desiste de um site lento libera o seu slot e mostra a mensagem com um link simples.

## 3

Coloque um AWS ALB na frente de 4 App Servers Go com timeout da chamada de 600 ms. Leia as prévias de um Cache Redis (2 GB) com TTL de 3.600 s.
