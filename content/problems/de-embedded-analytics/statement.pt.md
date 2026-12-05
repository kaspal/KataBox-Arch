# Analytics embarcado por cliente

## O produto

Sua plataforma hospeda lojas online de cerca de 4.000 lojistas. As páginas de administração de cada lojista incluem um dashboard de analytics: vendas por dia, produtos mais vendidos, de onde vêm os visitantes. O dashboard é uma grade de blocos, e cada bloco é uma consulta ao seu warehouse Snowflake, filtrada para os dados daquele lojista.

As tabelas são recarregadas uma vez por hora, então entre cargas um bloco faz a mesma pergunta e recebe a mesma resposta. A maioria dos lojistas tem várias pessoas olhando o mesmo dashboard, e elas o recarregam com frequência: cerca de 70% das consultas de blocos repetem uma que já rodou desde a última carga. O cache de resultados do Snowflake consegue responder essas sem varrer nada.

A maioria dos lojistas é pequena. Um não é: uma rede varejista com centenas de lojas, cujos blocos leem dez vezes mais dados que os de qualquer outro.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 51 consultas de blocos/s |
| Latência p95 | 1,5 s ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 1% ou menos |
| Orçamento | US$ 4.200 por mês |

## O tráfego

- **Carregar um bloco do dashboard de um lojista pequeno** (cerca de 50 por segundo). O navegador do lojista chama seu App Server, que envia a consulta do bloco a um Data Warehouse. Um bloco lê 0,03 GB; 70% deles repetem uma consulta anterior.
- **Carregar um bloco do dashboard do maior lojista** (cerca de 1 por segundo). O mesmo caminho. Um bloco lê 0,3 GB; metade deles repete uma consulta anterior.

O tempo de uma consulta no warehouse é o Overhead por consulta (300 ms) + os dados que ela varre ÷ a Taxa de varredura por consulta (1 GB/s). Com o Cache de resultados ativado, uma consulta repetida é respondida em um décimo do overhead, 30 ms, e não varre nada. Enquanto roda, toda consulta ocupa um dos slots do warehouse (Instâncias × Concorrência por instância); as outras esperam na fila, e uma fila cheia recusa as novas. As instâncias dividem a taxa de varredura: duas instâncias varrem 2 GB por segundo entre elas, e uma única consulta nunca varre mais rápido que o 1 GB/s de uma instância. Um bloco espera até 5 s (o Timeout padrão do Client); depois disso mostra um erro.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Mais dois testes são ocultos, e você vê só os nomes deles: **No ano que vem: três vezes mais lojistas** e **O maior lojista dá o dashboard a todos os gerentes de loja**. Seu design precisa passar nos três.
