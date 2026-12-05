## 1

Calcule o preço de uma legenda antes de desenhar qualquer coisa. Quantos tokens uma foto envia, quantos voltam, e qual dos dois é a maior parte do custo? Multiplique por um mês de fotos e compare com o orçamento. Alguém precisa dessa resposta em segundos?

## 2

O card Model Inference tem um "Modo da API". Em tempo real você paga o preço cheio do token por uma velocidade que ninguém usa. No modo lote o preço do token é a metade, e trabalho que pode esperar (como uma legenda para amanhã) pode usá-lo. Depois dimensione os Workers: fotos por segundo × segundos por chamada é quantas chamadas estão em andamento, e o feriado dobra isso. Dê à Queue novas tentativas suficientes para durar mais que uma queda de 30 segundos.

## 3

Airflow Scheduler → Publicar → Queue Amazon SQS (Máximo de novas tentativas 10), com uma Dead-Letter Queue ligada a ela → Consumir → Celery Workers, 2 instâncias com Concorrência por instância de 32. Os Workers leem a foto do Amazon S3, chamam um card Claude API com "Modo da API" definido como "Lote (mais barato, mais lento)" e gravam a legenda no DynamoDB.
