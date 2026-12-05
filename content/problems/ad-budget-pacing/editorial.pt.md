# Solução comentada

## Para onde vai a carga

A 20.000 requisições por segundo, cerca de 19.200 são verificações de orçamento e cerca de 800 são registros de gasto. As verificações precisam ser rápidas: um servidor de anúncios que espera pelo orçamento perde o leilão. O gasto pode esperar um momento, mas não muito, porque cada segundo que o orçamento fica para trás é um segundo em que a campanha continua dando lances com dinheiro que já gastou.

A armadilha é a forma do tráfego. O orçamento de uma campanha é um número, então em um banco de dados ele é uma linha. Toda verificação a lê e toda impressão a altera. Em uma hora normal a campanha mais movimentada recebe cerca de um décimo do tráfego. Quando uma grande marca lança com Zipf de 1,6, a campanha dela recebe perto de metade, tudo no único shard que guarda sua linha.

## O design de referência

Um AWS ALB distribui as requisições das exchanges entre 6 servidores de anúncios Go. Uma verificação lê o orçamento restante da campanha de um Dragonfly Cache com TTL de 86.400 s, um dia, a vida de um orçamento diário. Uma impressão vencida é publicada em um stream Kafka com os valores padrão, e o servidor de anúncios responde na hora.

Um Stream Processor Flink com 2 instâncias consome o stream com janelas tumbling de 1 s. O tempo de evento de cada registro o coloca em uma janela; os resultados da janela vão para o cache quando ela fecha, 1 s depois de terminar (o watermark). Isso mantém o orçamento cerca de 1 a 2 s atrás do gasto. Uma impressão em app que chega depois que sua janela fechou ainda a atualiza, por até 60 s (o atraso permitido), então os celulares atrasados ainda contam.

O cache é Dragonfly e não Redis porque uma janela fecha com todas as suas escritas de uma vez. O Redis é single-threaded: com um Redis Cache no mesmo design, cerca de 13.534 dessas escritas foram descartadas em uma hora normal e tiveram que ser repetidas a partir do stream, e algumas verificações falharam atrás delas. As threads do Dragonfly aguentam a rajada.

Isso custa cerca de US$ 762 por mês: US$ 420 para os servidores de anúncios, US$ 153 para o Kafka, US$ 140 para o Flink, US$ 25 para o ALB e US$ 24 para o cache. Em uma hora normal o p95 fica em cerca de 23,2 ms e o p99 em cerca de 1,48 s. Quando a grande marca lança, com o dobro do tráfego por 20 s e Zipf de 1,6, nada muda: o p95 fica em cerca de 23,2 ms e os servidores de anúncios sobem de cerca de 37% para 50% ocupados. A campanha quente agora é só uma chave popular em um cache e uma chave movimentada em uma janela, e nenhuma das duas tem uma linha pela qual disputar.

"Os celulares voltam a ficar online" envia 20 vezes os registros tardios dos apps. Ele permite um p95 de 10 s, já que os registros de gasto agora são bem mais que 4% do tráfego, e avalia o gasto tardio. O atraso permitido de 60 s cobre a cauda longa dos celulares, e o teste passa com o p99 ainda em cerca de 1,48 s.

As configurações da janela ficam entre dois limites, e cada um é um teste oculto:
- Sem atraso permitido, os registros dos apps chegam depois que sua janela fechou e ficam de fora: até uma hora normal falha no limite de 1% de gasto tardio.
- Com um atraso permitido de 10 s, uma hora normal passa, mas "Os celulares voltam a ficar online" falha.
- Esperar pelos celulares, com um watermark de 30 s, coloca o p99 em cerca de 30,7 s. Janelas de 60 s o colocam em cerca de 48,3 s. O orçamento ficaria um minuto atrás.

Para o desafio de custo, um design de prova custa US$ 381, 50% da referência. Ele dispensa o stream: 5 servidores de anúncios subtraem eles mesmos o preço de cada impressão do contador da campanha em um pequeno Dragonfly Cache, sem janelas. Isso também mantém o orçamento fora do SQL, e aqui passa: uma chave de cache aguenta o lançamento da marca com facilidade, e sem janelas nada nunca chega tarde. O que ele abre mão é do registro de gasto. O contador vive só na memória do cache, então um reinício perde o gasto do dia, e a cobrança e as auditorias não têm nada para reproduzir; o simulador não testa nenhuma das duas coisas.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum mantém os orçamentos em uma tabela SQL particionada por campanha: Citus com seus 4 shards. Cada verificação lê a linha da campanha, e cada impressão subtrai seu preço dessa linha antes de o servidor de anúncios responder. 8 servidores de anúncios Go com concorrência de 128 garantem que os servidores de anúncios não sejam o limite. Custa cerca de US$ 845, e uma hora normal passa: p95 de cerca de 29,9 ms, p99 de cerca de 41,1 ms e o banco de dados cerca de 35% ocupado.

Quando a grande marca lança, cerca de 7,7% das requisições falham. O banco de dados está só cerca de 44% ocupado em média; o shard que guarda a linha da marca está cheio, e os outros três têm folga. Dobrar os shards para 8 não ajuda: custa US$ 1.105, acima do orçamento, e ainda falha em cerca de 5,3% das requisições, porque a linha quente continua vivendo em um shard.

A lição: um único número que todos leem e todos alteram é uma linha quente, e nenhuma quantidade de sharding divide uma linha. Mantenha-o fora do caminho da requisição. Leia uma cópia de um cache, envie as mudanças para um stream e deixe um consumidor somá-las em janelas curtas. Dimensione as janelas pelo quanto o orçamento pode ficar para trás, e o atraso permitido pelo quão tarde chegam os relatórios mais lentos.

## O que o simulador deixa de fora

Um controlador de ritmo real grava um total por campanha por janela; aqui cada registro de uma janela é gravado no cache quando a janela fecha, e é por isso que a rajada de escritas importa. Locks de linha não são simulados: a linha quente aparece como o único shard que a guarda ficando cheio. A aritmética do orçamento, o próprio gasto excedente e a curva de ritmo ao longo do dia não são simulados; o p99 representa o quanto o orçamento fica para trás. A contagem exactly-once também não é simulada.

## Coisas para testar

- Troque o Dragonfly Cache por Redis e veja as escritas descartadas do cache em uma hora normal.
- Defina o atraso permitido em 10 s e execute "Os celulares voltam a ficar online".
- Na primeira tentativa, aumente os shards para 16 e execute o lançamento. Depois olhe a conta.
