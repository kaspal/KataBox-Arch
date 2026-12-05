## 1

Conte os slots de App Server que uma mensagem ocupa. Em um dia normal ela espera cerca de 0,1 s pelo classificador e 1,7 s pelo modelo. Se o classificador parar de responder, por quanto tempo cada mensagem ocupa seu slot agora, e quantas mensagens chegam nesse tempo? O que acontece com os usuários que só querem abrir uma conversa?

## 2

A regra diz que uma mensagem não verificada é recusada, então um classificador lento vai custar essas mensagens, faça você o que fizer. O que você pode escolher é a rapidez com que elas são recusadas. Dê às chamadas do App Server um limite de tempo logo acima da chamada saudável mais lenta, e um circuit breaker que pare de chamar uma dependência que continua falhando, para que as mensagens recusadas liberem seus slots na hora.

## 3

Mantenha o gateway de API, 2 App Servers Go, um cartão Model Inference NVIDIA Triton com Tipo de modelo Classificador, um cartão Claude API e uma tabela de conversas no DynamoDB, todos com os padrões. No App Server, defina Timeout da chamada em 3.000 ms (uma resposta longa do modelo leva cerca de 2,3 s) e Circuit breaker com erros em 50%.
