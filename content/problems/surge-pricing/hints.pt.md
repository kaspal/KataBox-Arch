## 1

Cada consulta de preço que calcula o multiplicador segura uma conexão do banco de dados por cerca de 20 ms. Quantas conexões ficam ocupadas com 2.400 consultas por segundo, e com o triplo disso? Agora conte quantas respostas diferentes existem de fato: 3.000 áreas, cada uma mudando no máximo a cada poucos segundos.

## 2

Calcule o multiplicador de cada área uma vez, onde os eventos chegam, não uma vez por passageiro. Um Stream Processor com uma janela deslizante conta o último minuto de demanda por área e grava o resultado a cada deslocamento; os App Servers só o leem de um cache. Depois dimensione o atraso permitido da janela para os celulares que enviam os seus eventos até um minuto atrasados.

## 3

Atrás de um AWS ALB, 2 App Servers Go leem os preços de um Cache Dragonfly e publicam os eventos em um Stream Apache Kafka. Um Stream Processor Apache Flink consome o stream com uma janela deslizante (60 s, deslocamento 10 s, watermark 5 s) e um atraso permitido de 60 s, e grava os resultados no Cache Dragonfly.
