## 1

Se o App Server carregar cada lote no Snowflake ele mesmo, o que acontece com os lotes que chegam durante os 60 s em que ele está fora do ar? Alguma coisa precisa segurá-los até ele voltar. E quando ele volta, quantos lotes estão esperando, e com que rapidez eles podem entrar enquanto os novos continuam chegando?

## 2

Publique cada lote em um Stream e carregue-o de lá com um Data Connector: uma carga que falhou fica no Stream e é tentada de novo, então nada se perde. Depois dimensione para a recuperação, não para o dia normal. No pico, 45 × 60 = 2.700 lotes se acumulam. A fila acumulada só diminui pelo que o pipeline carrega além dos 45 por segundo que continuam chegando: tempo de esvaziamento = fila acumulada ÷ (taxa de recuperação − taxa ao vivo). Para 50 s você precisa de cerca de 45 + 2.700 ÷ 50 ≈ 99 cargas por segundo. O Snowflake carrega cerca de 8 ÷ 0,3 ≈ 27 por segundo por instância.

## 3

Ligue os App Servers com uma conexão Publicar a um Stream Apache Kafka com 48 partições, consumido pelo Kafka Connect com 3 instâncias e concorrência de 16 (48 slots), carregando no Snowflake com 4 instâncias (32 cargas ao mesmo tempo, cerca de 107 por segundo). Mantenha as partições e os slots do conector acima dos 32 do warehouse, para que o warehouse seja o único limite. Coloque um AWS ALB e 2 App Servers Go na frente.
