# Solução comentada

## Para onde vai a carga

As escritas são fáceis aqui. Chegam cerca de 1.000 lotes por segundo, e o Grafana Mimir grava um em cerca de um quarto de milissegundo: uma instância tem espaço para muito mais.

As leituras são o que importa, e uma leitura do banco de séries temporais custa 2 ms para cada hora que cobre:
- um painel de 6 horas: 1 ms + 6 × 2 ms ≈ 13 ms;
- um painel de 30 dias: 1 ms + 720 × 2 ms ≈ 1,44 s, com uma cauda lenta.

Uma leitura ocupa um dos 64 slots da instância durante todo o seu tempo. Em um dia normal chegam cerca de 11 painéis de mês por segundo: 11 × 1,44 ≈ 16 slots ocupados, um quarto da instância. A revisão de capacidade multiplica os painéis de mês por 6: cerca de 66 por segundo, 66 × 1,44 ≈ 95 slots, mais que os 64 que existem. As escritas dos agentes precisam dos mesmos slots, então também ficam na fila atrás dos painéis.

Um gráfico de 30 dias não precisa dos pontos brutos. Ele desenha um valor por minuto, 43.200 valores por série, enquanto os dados brutos guardam seis vezes mais pontos e o banco percorre cada hora deles. Somar os pontos uma vez, à medida que chegam, transforma cada leitura de painel em uma leitura de linhas já somadas.

## O design de referência

Um Load Balancer NGINX envia toda requisição para os App Servers Go (2 instâncias). Os App Servers publicam cada lote em um Stream Apache Kafka com 16 partições. O Apache Flink, 4 instâncias com os 4 slots padrão cada (16 slots), o consome e, para cada lote, grava os pontos brutos no Grafana Mimir e os soma à linha agregada do minuto no PostgreSQL. Os App Servers leem todo painel, de 6 horas e de 30 dias, dos agregados no PostgreSQL; só o Flink grava no Mimir.

Custa cerca de US$ 1.042 por mês: US$ 280 pelo Flink, US$ 260 pelo PostgreSQL, US$ 184 pelo Mimir, US$ 153 pelo Kafka, US$ 140 pelos App Servers e US$ 25 pelo Load Balancer.

"Um dia normal" tem p95 de cerca de 31 ms sem erros e nada perdido. O Flink fica cerca de 64% ocupado, o PostgreSQL cerca de 7%. "Revisão de capacidade: todo mundo abre os painéis de 30 dias" dá os mesmos números: um painel de 30 dias agora é alguns milissegundos de PostgreSQL, como um de 6 horas, então seis vezes mais deles quase não aparecem.

Por que 16 partições e 16 slots do Flink? Cada lote ocupa seu slot por cerca de 10 ms (as duas escritas e os saltos entre elas), então cerca de 1.000 por segundo precisam de cerca de 10 lotes em andamento. O Stream entrega um lote por partição de cada vez, então as partições limitam esse número tanto quanto os slots. Com os padrões (6 partições, 2 instâncias do Flink) o pipeline fica para trás em um dia normal e os lotes esperam no Stream: o p95 chega a cerca de 35,9 s. 4 instâncias do Flink com 6 partições não são melhores (35,9 s), e 16 partições com 2 instâncias ainda chegam a cerca de 16,3 s. Os dois precisam crescer.

Os painéis de 6 horas também leem os agregados. Eles poderiam ler os pontos brutos de forma barata (13 ms), mas uma chamada vai para todo armazenamento ao qual o App Server está ligado naquela etapa, então ligar o App Server também ao Mimir mandaria metade dos painéis de 30 dias de volta aos pontos brutos. Os pontos brutos ficam no Mimir para as regras de alerta e para dar zoom em um minuto, o que este problema não simula.

Para o desafio de custo, um design de prova custa cerca de US$ 832, 80% da referência: um App Server, 3 instâncias do Flink (12 slots, suficientes para os 10 em andamento) e Aurora PostgreSQL (US$ 190) em vez de PostgreSQL.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum envia tudo para o banco de séries temporais: os App Servers gravam cada lote no Mimir e leem todo painel dele. Custa cerca de US$ 349 e passa em "Um dia normal": o p95 é de cerca de 26 ms, com 0,026% de erros, e o Mimir fica cerca de 33% ocupado. Os painéis de mês são só 1% do tráfego, então seus 1,4 s ficam acima do p95.

A revisão de capacidade o quebra. Cerca de 95 slots de painéis de mês encontram 64 slots, a fila enche, e o banco recusa o que não cabe. Os App Servers, cada um esperando uma leitura lenta, também enchem (99% ocupados). Cerca de 40,6% das requisições falham, entre elas envios dos agentes, com p95 de cerca de 2,5 s. Os dashboards de um time derrubaram junto o monitoramento de todos os servidores.

Mais instâncias do Mimir aguentariam os painéis por um tempo, mas cada nova instância paga para percorrer de novo um mês de pontos brutos a cada painel, e a próxima revisão traz mais painéis. A lição é esta: pré-calcule o que as leituras de longo alcance precisam. Guarde os pontos brutos para o detalhe recente, grave agregados por minuto à medida que os dados chegam e leia os agregados para tudo que passe de algumas horas.

## O que o simulador deixa de fora

As janelas do Flink não são usadas aqui. Um job de agregação real agrupa os pontos em janelas de um minuto e grava uma linha por série por minuto quando a janela fecha; no simulador um job com janela envia todo registro aos seus destinos no fechamento, de uma vez, o que transformaria cada minuto em uma rajada de dezenas de milhares de escritas. Aqui o job soma cada lote à linha do minuto dele à medida que chega (um agregado incremental). Ele grava tantas linhas quanto lotes, o que exagera as escritas de agregados, e o PostgreSQL ainda tem espaço para elas. A leitura de agregados é uma linha por minuto, e o tamanho dela não muda o tempo do armazenamento aqui. A retenção não é simulada: sistemas reais guardam pontos brutos por dias ou semanas e agregados por meses ou anos, que é a outra metade do motivo de os agregados existirem. O Grafana Mimir e outros TSDBs conseguem fazer downsampling sozinhos (compactor ou recording rules); o simulador não tem essa configuração, então os agregados ficam em um armazenamento separado.

## Coisas para testar

- Religue o App Server da referência para ler do Mimir além do PostgreSQL, e execute a revisão. Observe os painéis se dividindo entre os dois armazenamentos.
- Volte o Kafka para 6 partições e execute "Um dia normal". Compare o p95 com a meta de 500 ms, e observe a fila acumulada do Stream.
- Na primeira tentativa, dê 2 instâncias ao Mimir e execute a revisão de novo.
