## 1

Calcule a demanda de varredura em uma onda. 6 consultas por segundo, 0,2 GB cada, e metade delas respondida pelo Cache de resultados: quantos GB por segundo o warehouse precisa varrer? Agora no fechamento do mês, 3,5 vezes isso. Quantas instâncias isso exige, se uma varre 1 GB/s?

## 2

Você precisa do mesmo número de instâncias qualquer que seja o produto escolhido, então compare o que cada um cobra pela meia hora. O Redshift e o ClickHouse cobram cada minuto dela. O Snowflake cobra só os minutos em que trabalha, mais o seu atraso de suspensão automática depois de cada onda. As ondas ocupam um minuto a cada quinze.

## 3

Um Client (6 requisições/s) chama 2 App Servers Go conectados com Query a um Data Warehouse Snowflake com 3 instâncias. Mantenha Suspender automaticamente após no padrão de 60 s, e todas as outras configurações do warehouse nos padrões.
