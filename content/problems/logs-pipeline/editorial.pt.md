# Solução comentada

## Para onde vai a carga

A 1.000 requisições/s, cerca de 990 são lotes de log e cerca de 10 são buscas. A 256 KB por lote, são cerca de 250 MB de logs por segundo, uns 22 TB por dia. Um Shipper gasta 5 ms em cada lote e o grava no S3 (cerca de 50 ms na mediana). Com os saltos e a cauda lenta das escritas, um lote leva cerca de 65 ms para ser arquivado.

Um stream entrega uma mensagem por partição de cada vez, então as partições limitam quantos lotes estão em andamento. A cerca de 65 ms por lote, 128 partições arquivam cerca de 2.000 lotes por segundo, e 96 cerca de 1.500. Um dia normal cabe de qualquer jeito. Um incidente que triplica os logs, cerca de 2.970 por segundo, não cabe em nenhum dos dois, então o stream guarda uma fila acumulada até ela esvaziar.

## O design de referência

O Collector, 2 instâncias Go atrás de um Load Balancer, publica cada lote em um stream Kafka com 128 partições. Dois cards Celery Shipper o consomem, Shippers A e Shippers B, cada um com 10 instâncias na concorrência padrão do Celery de 8: 160 slots no total, mais que as 128 partições, então qualquer um dos cards aguenta um dia normal sozinho. Os dois gravam em um arquivo S3; as buscas vão para o Elasticsearch. Isso custa cerca de US$ 14.814 por mês, principalmente o arquivo: cerca de US$ 12.800, porque o S3 cobra US$ 5 por milhão de escritas e 990 lotes por segundo são cerca de 2,6 bilhões de escritas por mês. Em um dia normal o p95 é de cerca de 152 ms.

"Um incidente triplica os logs" roda o triplo do tráfego por 10 segundos, a partir dos 20 segundos, e permite um p95 de 15 segundos. Chegam cerca de 1.000 lotes por segundo a mais do que 128 partições conseguem arquivar, então mais ou menos 10.000 ficam na fila do stream. Depois, a folga de 1.000 por segundo os elimina em cerca de 10 segundos: o p95 é de cerca de 5,4 s.

"Um consumidor morre e o grupo é rebalanceado" derruba o primeiro card de Worker, Shippers A, aos 20 segundos para sempre, em uma execução de 120 segundos, com o mesmo limite de 15 s. Os lotes que A estava segurando continuam atribuídos a ele até o timeout de sessão de 45 segundos do Kafka acabar, depois vão para Shippers B, que enquanto isso recebe todos os lotes novos. Seus 80 slots aguentam um dia normal sozinhos, então só os lotes que A estava segurando atrasam, e eles são poucos demais para mexer no p95: ele fica perto de 0,15 s.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum usa 96 partições e um único card Shipper de 12 instâncias: 96 slots, por cerca de US$ 14.254 por mês. Ela passa em "Dia normal" com o mesmo p95. Até passa no incidente, embora sua fila acumulada maior esvazie mais devagar e o p95 chegue a cerca de 10,5 s.

O teste de rebalanceamento é onde ela reprova. Quando o único card Shipper morre, o stream não tem mais ninguém para quem entregar os lotes. Nada é arquivado dos 20 segundos em diante; todo lote espera até a execução terminar e conta com a idade que tem nesse momento. O p95 chega a cerca de 125 segundos. Nenhum lote se perde; o stream guarda todos.

## O que o simulador deixa de fora

Shippers reais comprimem os logs e agrupam muitos lotes em um objeto maior, o que reduz tanto os bytes quanto o número de escritas; aqui cada lote é uma escrita, a menos que um card Shipper defina "Resultados por escrita (lote)": a 100 lotes por objeto, o arquivo paga um PUT a cada cem, e cada lote espera até a "Espera do lote" para o seu objeto ser gravado, segurando seu slot. A retenção de logs também é simplificada. O índice de busca é um armazenamento separado que as consultas leem: o simulador não indexa cada lote, então este problema mede o caminho do arquivo e seus consumidores.

## Coisas para testar

- Junte os dois cards Shipper em um card de 20 instâncias e rode o teste de rebalanceamento de novo. Mesmos slots, mesmo custo, resultado diferente.
- Mantenha dois cards mas baixe para 96 partições. Observe quanto tempo a fila acumulada do incidente leva para esvaziar.
- Reduza os dois cards Shipper para 6 instâncias e rode o teste de rebalanceamento: observe o que a fila do sobrevivente faz enquanto os lotes de A esperam o timeout de sessão.
