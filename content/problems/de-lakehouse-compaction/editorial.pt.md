# Solução comentada

## Para onde vai o tempo

Comece com uma consulta, sozinha no warehouse. O seu tempo é o overhead por consulta (300 ms), mais os dados que ela lê na taxa de varredura, mais cerca de 20 ms por arquivo que ela abre, 8 arquivos de cada vez.

Um dia normal tem 250 MB. Particionada por dia, a consulta lê só hoje: 250 MB a 5 GB/s são 0,05 s. Em arquivos de 500 KB, esses 250 MB são 512 arquivos, e abri-los leva 512 × 20 ms ÷ 8 ≈ 1,28 s. Os arquivos custam cerca de vinte e cinco vezes a leitura. Compactado em arquivos de 256 MB, o mesmo dia é um arquivo: alguns milissegundos. Então uma consulta leva cerca de 1,63 s nos arquivos pequenos e 0,35 s compactado.

Um dia de promoção tem 2,5 GB, e o pipeline o gravou nos mesmos arquivos de 500 KB: 5.120 arquivos, 12,8 s só para abri-los, e cerca de 13,6 s por consulta. Isso já passa do limite de 8 s antes de qualquer consulta esperar outra. Compactado, são 10 arquivos e cerca de 0,83 s.

Esse é o núcleo do problema: a contagem de arquivos põe um piso sob cada consulta, e nenhum número de instâncias de warehouse o baixa. As instâncias decidem quantas consultas rodam ao mesmo tempo, e quanto elas leem no total: as instâncias de um warehouse dividem a sua taxa de varredura entre as consultas rodando ao mesmo tempo. Os slots importam para a revisão de fim de mês, quando chegam quatro vezes mais consultas: cerca de 33 por segundo. A taxa de varredura total importa para o dia de promoção, quando cada consulta lê dez vezes mais.

## O design de referência

Um AWS ALB envia o tráfego a 2 App Servers Go. Os lotes de eventos vão para um stream Apache Kafka com 48 partições, consumido por 2 instâncias de Apache Flink (a concorrência padrão de 4) que gravam em uma Lakehouse Table (Delta Lake), particionada por dia, com Compactação em De hora em hora e um tamanho-meta de arquivo de 256 MB. Os App Servers enviam as consultas a um Data Warehouse (Databricks SQL) com 4 instâncias, concorrência de 8, taxa de varredura de 5 GB/s, o overhead por consulta padrão de 300 ms e o cache de resultados ligado, que lê a tabela no lugar. O Client espera até 60.000 ms.

Custa cerca de US$ 41.338 por mês: US$ 40.880 pelo warehouse, US$ 153 pelo stream, US$ 140 pelo processador de stream, US$ 140 pelos App Servers, US$ 25 pelo ALB e menos de US$ 1 pelo armazenamento da tabela. Um dia normal tem um p95 de cerca de 370 ms sem erros, e o warehouse fica ocupado cerca de 7% do tempo.

A taxa de varredura é o tamanho do warehouse, e ela é cobrada: uma instância no padrão de 1 GB/s custa US$ 2.044 por mês, uma a 5 GB/s cinco vezes isso, US$ 10.220. O dia de promoção a define: cerca de 8 consultas por segundo, uma em cinco respondida pelo cache de resultados, cada uma lendo 2,5 GB, cerca de 16,7 GB por segundo no total. As 4 instâncias a 5 GB/s leem 20 GB por segundo juntas. Com 4 instâncias a 4 GB/s (16 GB por segundo, US$ 33.162 no total), a fila cresce ao longo do dia de promoção e o p95 chega a cerca de 3,4 s; com 3 a 5 GB/s (US$ 31.118), cerca de 5,5 s. Os dois passam, mas com pouca folga; 5 instâncias a 4 GB/s custam o mesmo que a referência e chegam a cerca de 1,0 s.

"Um dia de promoção: dez vezes mais eventos, e os analistas olham para hoje" envia dez vezes mais lotes de eventos, e cada consulta lê o dia de promoção de 2,5 GB. O p95 é de cerca de 868 ms sem erros e sem eventos perdidos: cada consulta compactada leva cerca de 0,83 s, e as consultas leem cerca de 16,7 dos 20 GB por segundo do warehouse.

"Revisão de fim de mês: quatro vezes mais consultas" mantém o p95 em cerca de 370 ms. A cerca de 0,35 s por consulta, 33 consultas por segundo mantêm cerca de 10 dos 32 slots ocupados, e o cache de resultados responde uma em cinco quase na hora.

Para o desafio de custo, um design de prova fica em cerca de 10% do custo da referência (US$ 4.068), abaixo da meta de 50%. Ele mantém a tabela compactada, mas roda 1 App Server, 1 instância de Flink e 3 nós ClickHouse a 5 GB/s (US$ 3.750) em vez do Databricks SQL. No dia de promoção, os seus 15 GB por segundo ficam para trás e o p95 chega a cerca de 5,5 s.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é o mesmo design com Compactação em Nenhum: os arquivos do processador de stream ficam como foram gravados, e o tamanho-meta de arquivo não faz nada. Custa os mesmos US$ 41.338 e passa em "Um dia normal" com um p95 de cerca de 1.635 ms, mas cada consulta ocupa um slot quase cinco vezes mais tempo, e o warehouse fica ocupado cerca de 35% do tempo.

No dia de promoção, cada consulta leva cerca de 13,6 s sozinha. O p95 sobe para cerca de 50.287 ms e cerca de 2,6% das requisições falham: as consultas se acumulam umas atrás das outras, e as que esperam além do timeout de 60 s do Client desistem. Adicionar instâncias não ajuda: o mesmo design com 16 instâncias de warehouse (US$ 163.978, mais do que o dobro do orçamento) ainda tem um p95 de cerca de 13.610 ms no dia de promoção, porque é o tempo que uma consulta leva.

No fim do mês, quatro vezes mais consultas a cerca de 1,6 s cada precisam de cerca de 44 slots, e há 32. A fila cresce durante todo o teste e o p95 chega a cerca de 23.695 ms. Aqui mais instâncias ajudariam, mas custariam muito mais do que a compactação.

A questão é esta: a ingestão por streaming troca tamanho de arquivo por frescor, e todo leitor paga por isso em toda consulta. A compactação é o trabalho em segundo plano que paga isso de volta uma vez. Dimensione o warehouse para quantas consultas rodam ao mesmo tempo, mas corrija a contagem de arquivos primeiro, porque ela define quanto tempo cada uma leva.

## O que o simulador deixa de fora

Cada teste dura 60 s e representa uma hora desse tráfego; a tabela não cresce durante uma execução. Aqui a compactação é gratuita e completa: o trabalho que junta os arquivos não custa nada e não usa tempo do warehouse nem do processador de stream, e todo arquivo já está compactado, enquanto uma compactação real de hora em hora deixa a hora mais recente em arquivos pequenos até a próxima execução. As estatísticas de arquivo, o data skipping e o Z-ordering do Delta Lake, que deixam uma consulta pular arquivos dentro de uma partição, não são simulados. Os 20 ms por arquivo e os 8 leitores em paralelo são escolhas de modelagem, não medições. O Databricks SQL cobra só os segundos em que está ocupado mais o seu atraso de suspensão automática, mas este tráfego constante nunca o deixa suspender, então ele cobra todas as horas; uma varredura mais rápida é um tamanho maior, cobrado na mesma proporção. Os preços são os preços didáticos do registro.

## Coisas para testar

- Coloque Compactação em Nenhum e rode o dia de promoção com 4, depois 16 instâncias de warehouse. Observe o p95 parar de cair.
- Coloque o tamanho-meta de arquivo em 32 MB. Calcule a contagem de arquivos de um dia de promoção e compare o p95.
- Coloque Particionamento em Nenhum. Cada consulta agora lê todos os 7,5 GB em vez de um dia: compare o p95 com o efeito da compactação.
