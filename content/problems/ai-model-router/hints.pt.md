## 1

Conte os tokens por minuto que chegam à chave do modelo grande em um dia normal, e de novo quando as perguntas fáceis triplicam. Quais perguntas realmente precisam do modelo grande?

## 2

As perguntas fáceis são 80% do tráfego e mais da metade dos tokens do modelo grande. Envie-as ao modelo pequeno nas suas próprias GPUs: elas param de contar contra os 1.500.000 tokens por minuto da chave, e uma GPU custa o mesmo servindo 8 perguntas por segundo ou 24. Depois dimensione essas GPUs para a newsletter: uma resposta fácil ocupa um slot de lote por cerca de um segundo e meio, e uma GPU cujos slots enchem deixa todas as respostas mais lentas.

## 3

Coloque um API Gateway Kong na frente de 2 App Servers Go e 2 Microservices. Conecte os App Servers a um card de vLLM on GPU com 4 Instâncias e a Velocidade de saída em 150, e os Microservices a um card de Claude API com o Limite de tokens por minuto em 1.500.000. No cliente Web, coloque o Timeout em 60.000 ms.
