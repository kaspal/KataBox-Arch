# Solução comentada

## Para onde vai a carga

Cada um dos dois domínios grandes carrega cerca de 7,7 lotes e roda cerca de 7,7 consultas de dashboard por segundo. Uma carga ocupa um slot do warehouse por cerca de 0,3 s e uma consulta por cerca de 0,35 s (300 ms mais 0,05 GB a 1 GB/s), então um domínio grande mantém ocupados cerca de 5 dos 8 slots de uma instância Snowflake. Marketing, em um dia normal, mantém menos de um ocupado. Uma instância por domínio, ou duas instâncias compartilhadas para a empresa toda, aguentam um dia normal.

Os dois testes ocultos perguntam o que um dia ruim em um domínio faz com os outros.

Quando um warehouse fica fora por 30 s, toda consulta de dashboard nele falha. Em um único warehouse compartilhado, isso são os dashboards de todos os domínios: metade das requisições, por um quarto do teste, cerca de 12,5%, contra um limite de 10%. No warehouse próprio de um domínio, são só os dashboards desse domínio: para Pedidos, cerca de 24% das requisições por um quarto do teste, cerca de 6%. As cargas não falham em nenhum dos casos: esperam no Stream e o conector as tenta de novo.

No fechamento do mês, Marketing roda cerca de 3 análises por minuto, cada uma varrendo 10 GB. As instâncias de um warehouse dividem a sua taxa de varredura entre as consultas rodando nelas, então uma consulta pequena de dashboard que chega atrás de uma análise espera essa varredura: cerca de 10 s em uma instância, 5 s em duas. Em um warehouse compartilhado, essa espera cai nos dashboards de todos os domínios; no warehouse próprio de Marketing, só nos poucos de Marketing.

## O design de referência

Um AWS ALB envia as requisições de cada domínio ao seu próprio serviço: 2 App Servers Go para Pedidos, 2 Generic Microservices para Marketing, AWS Lambda para Logística. O Timeout dos clientes é de 60.000 ms, já que uma análise de fechamento do mês leva mais que os 5 s padrão. Cada domínio tem a sua própria plataforma:
- um Stream Apache Kafka (6 partições), no qual o seu serviço publica cada lote;
- Kafka Connect com concorrência de 8, que consome o Stream e carrega cada lote;
- um warehouse Snowflake com 1 instância, que o conector carrega e o serviço consulta.

Nada é compartilhado além do load balancer.

Custa cerca de US$ 5.369 por mês: US$ 4.380 pelos três warehouses Snowflake, US$ 459 pelos três Streams Kafka, US$ 210 pelos três conectores, US$ 140 cada pelos serviços de Pedidos e Marketing, US$ 25 pelo ALB e US$ 15 pelo Lambda.

Em "Um dia normal" o p95 é de cerca de 698 ms, sem erros. Os warehouses de Pedidos e Logística ficam cada um cerca de 69% ocupados, o de Marketing cerca de 5%. O conector de cada domínio grande fica cerca de 40% ocupado; com a sua concorrência padrão de 4, ficaria cerca de 80% ocupado e o p95 subiria para cerca de 1,1 s, e é por isso que ele tem 8.

"Um warehouse fica fora por 30 s" derruba o primeiro warehouse do arquivo, o de Pedidos, dos 30 s aos 60 s, em uma execução de 120 s. As consultas de dashboard de Pedidos falham enquanto ele está fora: cerca de 5,88% das requisições, abaixo do limite de 10%. Logística e Marketing nem percebem. As cargas de Pedidos esperam no seu Stream e entram quando o warehouse volta, então nada se perde; o p95 do teste inteiro é de cerca de 16,9 s, abaixo dos 60 s que este teste permite.

"Fechamento do mês: Marketing analisa um ano de campanhas" envia cerca de 3 análises por minuto ao warehouse de Marketing por 180 s. Esse warehouse fica cerca de 40% ocupado, e as poucas consultas de dashboard de Marketing esperam atrás das varreduras, mas são menos de 2% das requisições. Os warehouses de Pedidos e Logística nunca veem uma análise: o p95 fica em cerca de 726 ms, sem erros.

Para o desafio de custo, a busca encontrou um design que passa em todos os testes por cerca de US$ 2.555 (48% da referência). O desafio é chegar a 50% do custo da referência: em um data mesh, cada domínio escolhe os seus próprios produtos.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é a plataforma central que a empresa já tem: os três serviços publicam em um Stream Kafka (12 partições), um Kafka Connect (3 instâncias) carrega um warehouse Snowflake com 2 instâncias, e os três serviços o consultam. Custa cerca de US$ 3.603 e passa em "Um dia normal" com um p95 de cerca de 645 ms; o warehouse fica cerca de 69% ocupado.

"Um warehouse fica fora por 30 s" leva o único warehouse. As consultas de dashboard de todos os domínios falham por 30 s: cerca de 12,4% das requisições, contra o limite de 10%. As cargas sobrevivem no Stream, mas a empresa inteira ficou às cegas durante a queda.

"Fechamento do mês: Marketing analisa um ano de campanhas" envia as análises ao warehouse compartilhado. Cada varredura de 10 GB segura os dashboards dos três domínios, o warehouse fica cerca de 95% ocupado, as cargas se acumulam atrás das consultas, e o p95 chega a cerca de 34,5 s, contra 2 s. O trabalho de Marketing trava Pedidos e Logística.

Um warehouse compartilhado maior não resolve os dois. Com 3 instâncias (US$ 5.063, mais ou menos o preço da referência), o fechamento do mês ainda chega a um p95 de cerca de 3,5 s; com 4 (US$ 6.523), cerca de 2,1 s, e a queda ainda faz falhar cerca de 12,4% das requisições em qualquer caso, porque continua havendo um único warehouse.

Warehouses compartilhados de reserva sobrevivem à queda, mas não ao fechamento do mês. Três warehouses Snowflake de 1 instância, cada um conectado aos três serviços (US$ 5.063), fazem falhar só cerca de 0,31% das requisições na queda, porque os dashboards passam para os outros dois. No fechamento do mês, as análises se espalham pelos três, e os dashboards de todos os domínios esperam atrás delas: um p95 de cerca de 35,2 s. Dois warehouses compartilhados de 2 instâncias (US$ 6.523) fazem o mesmo, com um p95 de cerca de 3,9 s no fechamento do mês.

A questão é esta: uma plataforma compartilhada compartilha os seus dias ruins. Capacidade de reserva consegue absorver uma queda, mas espalha o trabalho pesado de um domínio por todos. Dar a cada domínio o seu próprio stream, conector e warehouse mantém os dois tipos de problema dentro do domínio que os causou ou sofreu, e deixa cada domínio dimensionar a sua própria plataforma para a sua própria carga.

## O que o simulador deixa de fora

Um data mesh é sobretudo uma escolha organizacional: os domínios são donos dos seus produtos de dados, os publicam com contratos, e uma equipe de plataforma self-service fornece as ferramentas. Nada disso é simulado; só o isolamento da infraestrutura é. Domínios reais também leem os produtos de dados uns dos outros (Logística cruzando com Pedidos, por exemplo), o que os acopla de novo; aqui não há consultas entre domínios. Um warehouse compartilhado real poderia isolar cargas de trabalho com virtual warehouses separados ou filas de recursos sobre o mesmo armazenamento, o que se aproxima do que o warehouse de cada domínio faz aqui. Os multi-cluster warehouses do Snowflake, que adicionam clusters sob carga, não são modelados. A espera entre tentativas (1 s dobrando até 32 s) é a do simulador. O preço do Kafka Connect é um valor didático.

## Coisas para testar

- Conecte os três serviços a um único warehouse na referência e rode o fechamento do mês. Os dashboards de quem ficam lentos?
- Monte o grupo de três warehouses compartilhados e rode os dois testes ocultos. Qual passa, e por quê?
- Coloque o warehouse de Marketing primeiro no arquivo e rode a queda. Quantas requisições falham agora?
