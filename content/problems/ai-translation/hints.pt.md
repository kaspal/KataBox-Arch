## 1

Conte os tokens. Um texto curto usa cerca de 180 tokens e uma descrição cerca de 3.000. Quantos tokens por minuto um dia normal envia ao modelo, e quantos uma liquidação com quatro vezes o tráfego envia? Compare os dois com 450.000.

## 2

A maioria dos textos curtos já foi traduzida antes, palavra por palavra, e uma tradução não fica desatualizada. Um cache na frente do modelo que guarda as respostas por muito tempo responde a maioria deles sem uma chamada ao modelo. As descrições são outro problema: ninguém espera por elas, então elas não precisam da API em tempo real nem do seu limite por minuto.

## 3

Coloque um Cache Redis entre um App Server Go e um card Claude API em tempo real, com um TTL de 86.400 s (um dia). Envie as descrições por uma Queue Amazon SQS até Celery Workers (3 instâncias, Concorrência por instância 64) que chamam um segundo card Claude API com "Modo da API" definido como "Lote (mais barato, mais lento)".
