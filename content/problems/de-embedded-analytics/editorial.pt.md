# Solução comentada

## Para onde vai a carga

Um warehouse esgota duas coisas diferentes, e dashboards embarcados as usam em uma mistura incomum.

**Slots.** Toda consulta ocupa um slot enquanto roda, e um bloco pequeno é quase só overhead: 0,3 s + 0,03 GB ÷ 1 GB/s ≈ 0,33 s quando varre, 30 ms quando o cache de resultados o responde. Em um dia normal chegam cerca de 50 blocos pequenos por segundo: 15 varrem (15 × 0,33 ≈ 5 slots) e 35 repetem (35 × 0,03 ≈ 1 slot). O bloco do maior lojista leva cerca de 0,6 s quando varre, meio segundo de um slot. No total, cerca de 6 ou 7 slots ficam ocupados ao mesmo tempo. Os três vezes mais lojistas do ano que vem precisam de cerca de 18.

**Taxa de varredura.** As instâncias dividem 1 GB por segundo cada. Um dia normal traz 15 × 0,03 = 0,45 GB por segundo dos blocos pequenos e 0,5 × 0,3 = 0,15 GB do maior lojista: 0,6 GB por segundo. Três vezes mais lojistas trazem cerca de 1,5 GB por segundo. Quando a rede dá o dashboard aos gerentes de loja, os blocos dela sobem seis vezes: 0,45 + 0,9 ≈ 1,35 GB por segundo.

Então os lojistas pequenos são um problema de slots, e o grande é um problema de varredura. O cache de resultados ajuda nos dois: sem ele, todo bloco pequeno varreria e ocuparia seu slot por 0,33 s, e três vezes mais lojistas trariam 4,5 GB por segundo.

## O design de referência

Os navegadores dos lojistas chegam a um AWS ALB e 2 App Servers Go, que enviam todo bloco para um Data Warehouse Snowflake com 2 instâncias, Concorrência por instância 32 (64 slots) e o Cache de resultados ativado (o padrão).

Custa cerca de US$ 3.085 por mês: US$ 2.920 pelo Snowflake (US$ 1.460 por instância), US$ 140 pelos App Servers e US$ 25 pelo ALB. A concorrência não custa nada aqui: o preço acompanha as instâncias.

"Um dia normal" tem p95 de cerca de 349 ms, com cerca de 10% dos slots ocupados. "No ano que vem: três vezes mais lojistas" tem p95 de cerca de 452 ms com cerca de 32% dos slots ocupados. "O maior lojista dá o dashboard a todos os gerentes de loja" tem p95 de cerca de 608 ms, que são os próprios blocos da rede: agora eles são cerca de 10% do tráfego, e cada um varre 0,3 GB. Nenhum teste tem erros.

Cada propriedade faz por merecer:
- **Concorrência por instância 32.** Com o padrão 8, duas instâncias têm 16 slots para cerca de 18 consultas ocupadas; o ano que vem falha com 43,4% de erros. Concorrência 16 também passa (cerca de 64% dos slots ocupados); 32 deixa folga.
- **2 instâncias.** Uma instância com Concorrência 32 tem os slots, mas só varre 1 GB por segundo: o ano que vem falha com 71,3% de erros e a distribuição da rede com 42,4%.
- **Cache de resultados ativado.** Com ele desativado, o mesmo warehouse passa no dia normal (p95 de cerca de 712 ms), mas falha no ano que vem com 94,8% de erros e na distribuição com 91,2%: todo bloco repetido varre e ocupa seu slot de novo.

Três instâncias com a Concorrência padrão também passam em todos os testes, mas custam cerca de US$ 4.545, acima do orçamento de US$ 4.200: uma instância é o jeito caro de comprar slots.

Para o desafio de custo, um design de prova custa cerca de US$ 595, 19% da referência: o mesmo formato em 2 instâncias ClickHouse (US$ 250 cada) com Concorrência 32 e um App Server. No simulador o ClickHouse varre e enfileira como o Snowflake, então o mesmo dimensionamento passa por um preço muito menor.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum coloca uma instância Snowflake com os padrões atrás dos App Servers: 8 slots, 1 GB por segundo, cache de resultados ativado. Custa cerca de US$ 1.625 e passa em "Um dia normal" com p95 de cerca de 632 ms, mas seus slots já ficam cerca de 87% ocupados: 6 ou 7 consultas rodando ao mesmo tempo de 8.

Os três vezes mais lojistas do ano que vem precisam de cerca de 18 slots e 1,5 GB por segundo. Os 8 slots enchem, a fila atrás deles enche, e o warehouse recusa o resto; os App Servers, esperando por ele, ficam 99% ocupados. Cerca de 69,9% dos blocos falham, com p95 perto do timeout de 5 s.

A distribuição da rede traz 1,35 GB por segundo para uma instância que varre 1. Toda varredura espera atrás das varreduras de 0,3 GB da rede, incluindo os blocos dos lojistas pequenos, e 37,7% dos blocos falham.

A lição é esta: muitos inquilinos pequenos em um warehouse é um problema de slots, não de dados. Conte as consultas rodando ao mesmo tempo, deixe o cache de resultados responder as repetições, compre slots com concorrência e compre taxa de varredura com instâncias só quando os GB por segundo exigirem.

## O que o simulador deixa de fora

O Snowflake real divide a CPU e a memória de uma instância entre as consultas em execução: a partir de certo ponto, mais concorrência deixa cada consulta mais lenta, e os warehouses multi-cluster do Snowflake adicionam clusters quando as consultas ficam na fila. Aqui a Concorrência por instância só limita as consultas que ocupam um slot, então é gratuita; a taxa de varredura compartilhada é o que as deixa lentas. O cache de resultados é modelado por uma parcela fixa de repetições; na vida real ele depende do texto exato da consulta, do papel do usuário e de a tabela não ter mudado desde então, e uma carga a cada hora o invalida, então a parcela cai logo depois de cada carga. Os inquilinos não ficam separados aqui: todo bloco chega ao mesmo warehouse, e filtrar as linhas de um lojista (ou agrupar as tabelas por lojista) já está embutido nos 0,03 GB de cada bloco. Muitas plataformas dão aos maiores clientes um warehouse próprio, para isolamento e para cobrar deles; o simulador não consegue rotear um inquilino separado dos outros neste problema. O preço do ClickHouse é um preço didático, e o simulador trata as varreduras dele como as do Snowflake.

## Coisas para testar

- Volte a Concorrência por instância para 8 e execute o teste do ano que vem. Depois tente 3 instâncias no lugar e compare o custo.
- Desative o Cache de resultados e execute o dia normal, depois o teste do ano que vem.
- Reduza para 1 instância com Concorrência 32 e execute a distribuição da rede.
