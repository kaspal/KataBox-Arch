## 1

Quando não há ninguém disponível para rodar um job, onde esse job espera, e quantos jobs podem esperar ali antes que alguns sejam recusados?

## 2

Use uma fila profunda e durável como buffer entre o scheduler e os workers, e deixe o pool de workers crescer com a fila acumulada em vez de manter um tamanho fixo.

## 3

Use uma Queue SQS com uma profundidade máxima muito grande, para que ela nunca recuse um job, e coloque os Workers dentro de um grupo Autoscaling com um mínimo pequeno, um máximo generoso, uma utilização-meta moderada e um atraso para escalar curto. Um banco de dados PostgreSQL é mais que suficiente para os resultados.
