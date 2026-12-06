## 1

Um provedor limita você duas vezes: requisições por minuto e tokens por minuto. Um trecho é pequeno, cerca de 265 tokens, mas são muitos. Calcule os dois números para uma hora normal e para as 9h, e veja qual limite você atinge primeiro.

## 2

Às 9h você envia 240 trechos por segundo, 14.400 por minuto, quase o dobro dos 8.000 que a conta permite, e o pico da manhã não é uma rajada que a cota de um minuto consiga absorver. O tráfego é constante e alto o dia todo, que é exatamente quando rodar o modelo você mesmo compensa. Dimensione suas GPUs por quantos trechos estão em andamento ao mesmo tempo: trechos por segundo × os segundos que cada um leva.

## 3

Coloque um AWS ALB na frente de um card App Server Go (2 instâncias) e chame um card NVIDIA Triton com as 2 Instâncias padrão e Slots de lote por GPU em 64, com Tipo de modelo "Chat (geração de texto)". Às 9h cerca de 80 trechos estão em andamento, de 128 slots de GPU.
