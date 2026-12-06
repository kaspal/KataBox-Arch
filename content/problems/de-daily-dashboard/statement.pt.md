# O painel das 9 da manhã

## O produto

Sua empresa tem um painel que todo mundo abre: as vendas de ontem, os pedidos de hoje, o estoque por armazém. Os números vêm de um Data warehouse (Snowflake) que o time de dados carrega a cada hora, então um número até dez minutos mais antigo que o data warehouse não tem problema. Na maior parte do dia o painel fica tranquilo. Então, às 9 da manhã, a empresa inteira se senta, abre o painel ao mesmo tempo, e o mesmo punhado de consultas chega às centenas.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 20 carregamentos de bloco/s em uma hora normal |
| Latência p95 | 2.000 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 1% ou menos |
| Orçamento | US$ 8.500 por mês |

## O tráfego

- **Carregar um bloco do painel** (100%). A requisição pode passar por um balanceador de carga e chega aos seus App Servers. Eles podem ler o bloco de um cache (cache-aside); em uma falha de cache, ou sem cache, o App Server executa a consulta do bloco no Data warehouse e espera por ela. Há 400 blocos diferentes (gráficos vezes filtros), e alguns deles recebem a maior parte dos carregamentos (uma popularidade Zipf de 1,0).

Cada consulta de bloco varre cerca de 0,5 GB das próprias tabelas do data warehouse. Com os padrões do cartão Snowflake (Overhead por consulta 300 ms, Taxa de varredura por consulta 1 GB/s), isso dá cerca de 0,8 s por consulta. Um cluster executa 8 consultas ao mesmo tempo (Concorrência por instância) e coloca o resto na fila, mas as consultas rodando nele dividem seu 1 GB/s de varredura: oito varreduras ao mesmo tempo recebem um oitavo cada. Cada cluster extra (Instâncias) adiciona mais 8 slots, outro 1 GB/s e seu próprio preço. Cerca de 60% das consultas repetem uma consulta anterior cujos dados não mudaram desde então, e o Cache de resultados do data warehouse responde a essas em cerca de 30 ms. O Cache de resultados vem ligado por padrão.

O Snowflake cobra um cluster só enquanto ele roda: os segundos em que fica ocupado, cada um estendido por Suspender automaticamente após (60 s). O cliente desiste depois de 5 s.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Uma hora normal**: o tráfego acima.

Mais dois testes são ocultos, e você vê apenas os nomes: **9 da manhã: caches vazios, depois dez vezes o tráfego por 40 s** e **O data warehouse fica lento: as consultas levam 3 s a mais por 40 s**. Seu design precisa passar nos três. O simulador roda testes curtos, então a corrida da manhã é reduzida a 40 segundos; uma real dura mais, o que só piora uma fila acumulada.
