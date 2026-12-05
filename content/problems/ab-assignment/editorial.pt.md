# Solução comentada

## Para onde vai a carga

A 10.000 requisições por segundo, 9.800 pedem as variantes de um usuário e 200 trazem um lote de exposições. Em um grande lançamento, 2,5 vezes isso: 24.500 requisições de variante por segundo.

A variante tem que ser fixa: o mesmo usuário, a mesma variante, sempre. O jeito óbvio de conseguir isso é guardar a atribuição de cada usuário e lê-la de volta, o que coloca uma consulta ao banco de dados na frente de cada visualização de página. Mas ser fixa não exige armazenamento. Um hash do id do usuário com o id do experimento sempre cai no mesmo bucket, e as regras do experimento dizem quais buckets recebem qual variante. Com as regras em memória, o App Server responde sem nenhuma chamada. As regras mudam algumas vezes por dia, e é para isso que serve um serviço de configuração: ele envia cada mudança para todos os App Servers, e nenhuma requisição espera por ele.

As exposições são a outra metade. 200 lotes por segundo não é muito, mas eles são escritos, não lidos, e o lugar deles é onde a equipe de dados trabalha: o lake. Eles podem esperar um pouco; uma visualização de página não pode esperar por eles. São só 2% das requisições, então o p95 nunca os vê: o limite de p99 de 1.000 ms é onde um pipeline de exposições lento aparece.

## O design de referência

Um Client passa por um AWS ALB até 3 App Servers Go. Eles mantêm as regras dos experimentos em memória, entregues por um card Config LaunchDarkly ao lado deles, e calculam cada atribuição a partir de um hash: a requisição de atribuição não faz nenhuma chamada. Os lotes de exposições são publicados em um Stream Apache Kafka com 96 partições; o Kafka Connect, 3 instâncias com concorrência de 32 (96 slots), os consome e os grava em uma Lakehouse Table Apache Iceberg. Isso custa cerca de US$ 854 por mês: armazenamento Iceberg US$ 236, os App Servers US$ 210, Kafka Connect US$ 210, Kafka US$ 153, o ALB US$ 25 e LaunchDarkly US$ 20.

As props alteradas em relação aos padrões: 3 instâncias de App Server, para aguentar o lançamento (cerca de 55% ocupados a 2,5 vezes o tráfego); 96 partições no Stream, porque um stream entrega uma mensagem por partição de cada vez e um lote leva cerca de 0,12 s no Kafka Connect, com o próprio trabalho e a escrita no lake, então as 6 partições padrão carregariam menos de 50 lotes por segundo, um quarto do que chega; e a concorrência de 32 do Kafka Connect (antes 4), para que os slots dele igualem as partições.

"Um dia normal" passa com um p95 de cerca de 18,6 ms, um p99 de cerca de 120 ms (as exposições) e nenhum erro; os App Servers ficam cerca de 31% ocupados e o Kafka Connect cerca de 26%.

"Um grande lançamento: 2,5 vezes o tráfego por 30 s" passa do mesmo jeito, com um p95 de cerca de 18,6 ms e nenhum erro. Os App Servers chegam a cerca de 55% ocupados e o Kafka Connect a cerca de 45%: mais visualizações de página só significam mais hashing.

"O banco de dados cai por 20 s" derruba todos os cards SQL e NoSQL de 20 s a 40 s. A referência não tem nenhum no caminho da requisição, então nada acontece: nenhum erro, o mesmo p95.

"A tabela do lake fica lenta por 20 s" soma 2 s a cada escrita na Lakehouse Table de 20 s a 40 s. Os lotes esperam no Stream enquanto o Kafka Connect os processa (cerca de 59% ocupado ao longo da execução), e eles chegam quando a tabela volta a ficar rápida. As visualizações de página nunca percebem: o p99 fica em cerca de 217 ms, sem erros e sem lotes perdidos.

Para o desafio de custo, a busca não encontrou nenhum design abaixo de 80% do custo da referência que passe em todos os testes (o melhor foi 98%), então este problema não tem desafio. Os App Servers aguentam o lançamento, e o Stream, o carregador e a tabela do lake carregam as exposições; tirar qualquer um deles reprova um teste.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum guarda a atribuição de cada usuário no PostgreSQL: o App Server a lê em cada visualização de página e grava cada lote de exposições no mesmo banco de dados. Ela usa o mesmo ALB e 3 App Servers Go, custa cerca de US$ 495 e passa em "Um dia normal" com um p95 de cerca de 28,8 ms. O PostgreSQL já fica cerca de 65% ocupado e os App Servers cerca de 71%, porque cada um agora segura seu slot enquanto espera o banco de dados.

No grande lançamento, chegam 24.500 consultas por segundo. Cada uma segura um slot de App Server durante uma ida e volta ao banco de dados, os App Servers ficam sem slots e descartam requisições, e 31,4% das requisições da execução falham. Adicionar uma réplica de leitura (US$ 755 no total) reduz pela metade a carga do banco de dados, mas os App Servers ainda esperam em cada consulta e o lançamento ainda falha com 31,2% de erros.

Quando o banco de dados cai por 20 s, toda visualização de página nesses 20 s falha, porque toda visualização de página precisa dele: 33,2% das requisições da execução falham. A réplica também não ajuda aqui: o teste derruba todos os cards de banco de dados.

Uma segunda tentativa aprende metade da lição: calcula as atribuições no App Server, mas grava os lotes de exposições na própria Lakehouse Table, em linha. Ela custa cerca de US$ 491 e passa nos três primeiros testes. Quando a tabela fica lenta, cada escrita segura um slot de App Server por mais de 2 s; 200 lotes por segundo seguram cerca de 400 slots, mais do que os 192 que 3 App Servers têm, então as visualizações de página não conseguem um slot, e 19,5% das requisições falham.

A questão é esta: fixo não significa guardado. Calcule a atribuição a partir de um hash e de regras mantidas em memória, para que nenhum banco de dados fique na frente de cada visualização de página, e envie o log de exposições de alto volume por um stream, para que um armazenamento lento só atrase a análise.

## O que o simulador deixa de fora

O card Config não está no caminho de nenhuma requisição aqui: ele representa as regras que cada App Server mantém, e o envio de novas regras não é simulado neste problema. Mudar a divisão de tráfego de um experimento move alguns usuários entre variantes; as plataformas reais mantêm o hash estável e só movem os buckets que mudam. Regras de segmentação (país, plano, só usuários novos), exclusão mútua entre experimentos e a estatística dos resultados não são simuladas. Cada lote de exposições é uma escrita de cerca de 16 KB; tamanhos de arquivo e compactação no lake não são avaliados neste problema.

## Coisas para testar

- Ligue os App Servers da referência direto na Lakehouse Table, remova o Stream e o Kafka Connect, e rode "A tabela do lake fica lenta por 20 s". Observe os slots dos App Servers.
- Volte o Stream para 6 partições e rode "Um dia normal". Qual card é o limite agora, e para onde vai o p99?
- Adicione PostgreSQL à referência e ligue os App Servers a ele. Mesmo sem nenhuma outra mudança, o que acontece com o p95, e com "O banco de dados cai por 20 s"?
