# Solução comentada

## Para onde vai a carga

Comece pela demanda de varredura. Em uma onda comum chegam 6 consultas por segundo, cada uma varrendo 0,2 GB, e o Cache de resultados responde à metade que repete uma consulta recente: 6 × 0,2 × 0,5 = 0,6 GB/s. Uma instância varre 1 GB/s, então uma instância dá conta. No fechamento do mês, a onda traz 3,5 vezes isso, 2,1 GB/s: mais do que duas instâncias conseguem varrer, então a fila cresce durante a onda inteira. Três instâncias, 3 GB/s, dão conta com folga.

Isso decide o tamanho, qualquer que seja o produto: três instâncias. Agora a conta. Uma onda dura 30 s, e a próxima vem 15 minutos depois. Um warehouse que roda o tempo todo paga 30 minutos para trabalhar um. Um warehouse que suspende paga pela onda, mais o seu atraso de suspensão automática depois dela.

- Três nós Redshift, sempre ligados: 3 × US$ 396 = US$ 1.188 por mês.
- Três nós ClickHouse, sempre ligados: 3 × US$ 250 = US$ 750 por mês.
- Três instâncias Snowflake, acordadas só durante as ondas e no minuto depois de cada uma: cerca de 10% do tempo, então cerca de US$ 443 dos US$ 4.380 que custariam sempre ligadas.

O menor preço por hora não é a menor conta. A hora do Snowflake é a mais cara das três, mas ele paga cerca de um décimo das horas.

## O design de referência

Um Client (6 requisições/s) chama 2 App Servers Go, conectados com Query a um Data Warehouse Snowflake com 3 instâncias. Todas as configurações do warehouse ficam no padrão, incluindo Suspender automaticamente após em 60 s; só o número de instâncias muda, de 1 para 3, por causa do fechamento do mês. Custa cerca de US$ 583 por mês: US$ 443 pelo warehouse e US$ 140 pelos App Servers.

"Uma manhã comum: duas ondas de carregamentos do dashboard" roda com um p95 de cerca de 508 ms e sem erros. "Fechamento do mês: 3,5 vezes as consultas em cada onda" leva 2,1 GB/s a 3 GB/s de taxa de varredura, e o p95 é de cerca de 584 ms, sem erros. A conta é a mesma, cerca de US$ 583, nos dois: as ondas do fechamento do mês duram o mesmo, e o warehouse dorme o mesmo tempo entre elas.

Por que 3 instâncias e não 4? Com 2, o fechamento do mês falha (abaixo). Com 4, os dois testes passam por cerca de US$ 730: dentro do orçamento, mas 3 já varrem o fechamento do mês a cerca de 70% da sua taxa.

Por que manter a suspensão automática em 60 s? Cada minuto extra acordado depois de uma onda é cobrado pelo preço cheio de todas as instâncias. Com 300 s, o mesmo design custa cerca de US$ 1.751; com 600 s, cerca de US$ 3.211; com 3.600 s ele nunca suspende durante a meia hora e custa cerca de US$ 4.520. Menos de 60 s parece mais barato no simulador, mas o Snowflake cobra pelo menos um minuto toda vez que retoma, como diz o enunciado.

Não há desafio de custo para este problema: o design mais barato que a busca encontrou e que passa em todos os testes custa 88% da referência, não abaixo dos 80% de que um desafio precisa.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum escolhe o warehouse com o menor preço mensal que dá conta de uma manhã comum: um nó Amazon Redshift, sempre ligado, para que o dashboard nunca espere um warehouse acordar. Custa cerca de US$ 536 por mês e passa em "Uma manhã comum: duas ondas de carregamentos do dashboard" com um p95 de cerca de 1.079 ms.

"Fechamento do mês: 3,5 vezes as consultas em cada onda" a quebra. A onda leva 2,1 GB/s a um nó que varre 1 GB/s, então cada segundo da onda soma cerca de 1,1 GB à fila acumulada, e as consultas atrás dela esperam cada vez mais. A maioria passa do timeout de 5 s do dashboard: na execução medida, cerca de 72% das consultas do fechamento do mês falharam, com um p95 de cerca de 4.957 ms (um veredito de Requisições descartadas).

Deixar o warehouse sempre ligado grande o suficiente não cabe no orçamento. Três nós Redshift passam no fechamento do mês (p95 de cerca de 584 ms), mas custam cerca de US$ 1.328 por mês; três nós ClickHouse também passam, por cerca de US$ 890. Os dois pagam cada minuto tranquilo entre as ondas. Dois nós ClickHouse custam cerca de US$ 640, mas falham no fechamento do mês com um p95 de cerca de 3,8 s; duas instâncias Snowflake falham da mesma forma, por cerca de US$ 435.

## O que o simulador deixa de fora

Aqui um warehouse Snowflake suspenso acorda de graça e na hora. Na realidade, retomar leva um ou dois segundos, as primeiras consultas encontram o cache local do warehouse vazio, e cada retomada cobra pelo menos 60 s. O Cache de resultados é uma parcela de consultas repetidas que o tráfego declara; no Snowflake ele vive fora do warehouse e responde às repetições mesmo enquanto o warehouse dorme. A conta mensal repete a meia hora do teste o mês inteiro, incluindo noites e fins de semana; um warehouse real que suspende economiza ainda mais à noite, e um sempre ligado, não. O Redshift também tem uma opção serverless, cobrada por segundo como o Snowflake, e o ClickHouse Cloud também pode ficar ocioso; o registro só precifica os produtos que o enunciado cita. Os preços são os valores didáticos do registro, não cotações.

## Coisas para testar

- Coloque Suspender automaticamente após em 600 s na referência e compare a conta.
- Dê 2 instâncias à referência e rode o teste oculto: observe a fila crescer durante cada onda do fechamento do mês.
- Troque o warehouse da referência por ClickHouse com 3 instâncias: mesma latência, cerca de US$ 890 por mês.
