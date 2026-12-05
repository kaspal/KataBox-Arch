## 1

Às 9 da manhã o tráfego cresce dez vezes, mas o painel não: ainda são os mesmos 400 blocos. Quantos desses carregamentos realmente precisam que o data warehouse varra alguma coisa, e o que ocupa um slot do data warehouse enquanto eles esperam?

## 2

O Cache de resultados já responde às repetições, mas toda consulta ainda vai ao data warehouse, e 40% delas varrem 0,5 GB, o que um cluster só consegue fazer duas vezes por segundo. Um cache na frente, com o bloco como chave, transforma a corrida em no máximo algumas centenas de consultas, seja qual for o tráfego. Quando o cache começa vazio, muitas pessoas pedem o mesmo bloco ausente no mesmo momento: faça-as esperar por uma única consulta em vez de cada uma iniciar a sua.

## 3

Coloque um AWS ALB na frente de 2 Go App Servers. Ligue-os a um Cache Redis com TTL de 600 s e "Agrupar misses (proteção contra stampede)" ligado, e a um único Data warehouse Snowflake com 5 clusters (Instâncias 5) e os demais padrões (Cache de resultados ligado): a partida a frio às 9 da manhã precisa de toda essa varredura por alguns segundos.
