## 1

Duas coisas se esgotam em um warehouse: slots e taxa de varredura. Um bloco pequeno quase não varre nada, mas ocupa um slot por pelo menos os 300 ms de overhead. Conte os dois para o dia normal: quantos slots ficam ocupados ao mesmo tempo, e quantos GB por segundo chegam? Depois multiplique por três.

## 2

A maioria dos blocos repete uma consulta que já rodou desde a última carga. Garanta que o warehouse responda essas pelo cache de resultados. Para os slots, a Concorrência por instância deixa uma instância rodar mais consultas ao mesmo tempo sem custar mais; a taxa de varredura só cresce com instâncias. Os blocos do maior lojista são poucos, mas pesados: precisam de taxa de varredura, não de slots.

## 3

Um Data Warehouse Snowflake com 2 instâncias, Concorrência por instância 32 e o Cache de resultados ativado, atrás de 2 App Servers Go e um AWS ALB.
