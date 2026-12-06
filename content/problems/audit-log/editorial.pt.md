# Solução comentada

## Para onde vai a carga

A 2.000 requisições por segundo, 97% são eventos novos: cerca de 1.940 por segundo, cada um uma escrita no índice de busca. As buscas são só 60 por segundo. Então o índice passa quase todo o tempo indexando, e a questão é o que acontece quando ele não consegue acompanhar.

Os testes ocultos perguntam exatamente isso. Quando um job em lote registra tudo de uma vez, o tráfego triplica por 20 segundos: cerca de 5.800 eventos por segundo, uns 116.000 eventos no total. Quando o cluster de busca fica fora do ar por 30 segundos, cerca de 58.000 eventos chegam sem ter onde ser gravados. Se o App Server grava ele mesmo no índice, cada um desses eventos espera pelo índice ou falha. Se o evento antes fica seguro em outro lugar, ele pode ser indexado depois.

## O design de referência

Um Client chama um AWS ALB na frente de 2 App Servers Go. Para cada evento, o App Server publica em um Stream Apache Kafka com 128 Partições e responde na hora. 6 instâncias de indexador Celery, cada uma com uma Concorrência por instância de 32 e um Tempo de serviço de 5 ms, consomem o stream e gravam no OpenSearch com 6 Shards. As buscas vão direto dos App Servers para o OpenSearch. Isso custa cerca de US$ 1.488 por mês: OpenSearch US$ 750, os indexadores US$ 420, Kafka US$ 153, os App Servers US$ 140 e o ALB US$ 25.

Em "Um dia normal" o p95 é de cerca de 24 ms sem erros. O OpenSearch fica cerca de 61% ocupado e os indexadores cerca de 33%.

Por que 128 partições? Um stream entrega cada partição a um consumidor por vez. Com as 6 padrão, só 6 eventos estão sendo indexados ao mesmo tempo, e os indexadores dariam conta de só algumas centenas de eventos por segundo, muito abaixo de 1.940. Com 128, os 192 slots de indexador têm trabalho suficiente para dividir.

"Um job em lote registra tudo de uma vez" triplica o tráfego a partir dos 15 segundos, por 20 segundos: cerca de 6.000 eventos por segundo. Os App Servers só publicam, então a resposta não espera pelo índice: o p95 é de cerca de 25 ms sem erros. O stream guarda o que o índice ainda não consegue receber, e os indexadores alcançam depois da rajada.

"O cluster de busca fica fora do ar por 30 s" para o OpenSearch a partir dos 20 segundos, em uma execução de 120 segundos. Ele permite 5% de erros e 95% de disponibilidade. As buscas durante a queda falham, e nada pode corrigir isso: elas são 3% do tráfego durante um quarto da execução, cerca de 0,78% de erros no total. Nenhum evento se perde. O Kafka guarda todo registro, e os indexadores tentam de novo os que falharam até o OpenSearch voltar: um stream não descarta um registro em que seu consumidor falhou.

Para o desafio de custo, um design de prova fica em 76% do custo do design de referência, abaixo da meta de 80%. Ele mantém o mesmo formato, com menos App Servers e menos instâncias de indexador.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum são 4 App Servers Go que gravam cada evento no OpenSearch em linha, com 6 Shards, e um card Celery deixado no canvas mas não ligado. Ela custa cerca de US$ 1.475, quase o mesmo que o design de referência, e passa em "Um dia normal" com um p95 de cerca de 65 ms.

No job em lote, chegam cerca de 6.000 eventos por segundo, e o OpenSearch não consegue indexar tantos. Toda requisição espera pela sua escrita, as esperas se acumulam e muitas estouram o timeout: 26,8% de erros, com um p95 de cerca de 786 ms. Quando o cluster de busca fica fora do ar, todo evento nesses 30 segundos é recusado, porque não há outro lugar onde colocá-lo: 25% de erros, muito acima dos 5% que o teste permite.

A questão é esta: confirme um evento assim que ele estiver durável em um log, e indexe-o a partir do log no ritmo do próprio índice. O stream absorve tanto uma rajada quanto uma queda, e o custo é o mesmo.

## O que o simulador deixa de fora

A replicação do Kafka e suas configurações de acks não são simuladas: um evento é durável no momento em que é publicado. A retenção também não: os registros são guardados durante o teste inteiro. A ordem dentro de uma partição, a indexação em bulk do OpenSearch, e a imutabilidade e a evidência de adulteração de que um log de auditoria real precisa (cadeias de hash, armazenamento WORM) também ficam de fora.

## Coisas para testar

- Volte as Partições do Stream para 6 e rode "Um dia normal". Veja a parcela de ocupação dos indexadores e o quanto a indexação fica para trás.
- Remova o Stream e ligue os App Servers direto ao OpenSearch, depois rode o job em lote. Compare os erros com o design de referência.
- Reduza os indexadores para 2 instâncias e rode "O cluster de busca fica fora do ar por 30 s". Veja quanto tempo a fila acumulada leva para esvaziar depois que o OpenSearch volta.
