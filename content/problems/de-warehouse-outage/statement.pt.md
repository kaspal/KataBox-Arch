# O warehouse cai

## O produto

Os seus apps mobile e web enviam os seus eventos (telas vistas, botões tocados, compras) a uma frota de coletores de eventos. Cada coletor junta cerca de 500 eventos e os envia adiante como um lote, e todo lote precisa acabar no data warehouse, o Snowflake, onde os analistas o consultam. Em uma hora movimentada são 30 lotes por segundo; no pico da noite, 45.

O Snowflake nem sempre está lá. Uma janela de manutenção, uma implantação ruim do job de carga ou um incidente na nuvem podem tirá-lo do ar por um tempo. Quando isso acontece, nenhum lote pode ser perdido, e quando o Snowflake volta, o warehouse precisa se recuperar rápido: um analista que abre um painel depois do incidente deve ver dados frescos de novo, não dados ainda muito atrasados.

Quedas reais como esta duram dezenas de minutos, e a recuperação uma hora ou algo assim. Os percentis do simulador param em cerca de um minuto, então o problema está em escala reduzida: aqui o warehouse fica fora do ar por **60 s**, e a fila acumulada precisa ser processada em até **50 s** depois da volta dele.

## O que você precisa cumprir

| Objetivo | Meta |
| --- | --- |
| Tráfego | 30 lotes/s em uma hora movimentada, 45 no pico da noite |
| Frescor (p95 no teste inteiro, do coletor até o lote estar no warehouse) | 10 s ou menos |
| Recuperação depois de uma queda no pico | a partir de 50 s depois da volta do warehouse, em cada segundo, 95% dos lotes carregados esperaram menos de 60 s |
| Disponibilidade | 99,9% ou mais |
| Erros (lotes recusados) | 0,1% ou menos |
| Lotes perdidos | 0 |
| Orçamento | US$ 11.000 por mês |

## O tráfego

- **Carregar um lote de eventos** (100%). Um coletor envia o lote; ele pode passar por um Load Balancer e chega aos seus App Servers. De lá ele vai para o Data Warehouse, seja diretamente (o App Server o grava e responde quando ele está carregado), seja por meio de um Stream: o App Server publica o lote e responde na hora, e um consumidor (um Data Connector como o Kafka Connect, um Worker ou um Stream Processor) o pega do Stream e o carrega. Há 1.000.000 de chaves de lote diferentes, com probabilidades mais ou menos iguais.

A latência é medida até a conclusão: desde o momento em que o coletor envia o lote até ele estar no warehouse.

Uma carga no Snowflake leva cerca de 300 ms na mediana, com uma cauda lenta. Uma instância (um cluster X-Small) roda 8 cargas ao mesmo tempo; mantenha a **Concorrência por instância em 8** e acrescente instâncias para mais cargas. O Snowflake cobra uma instância por cada segundo em que ela está ocupada, mais o tempo de Suspender automaticamente após, então um warehouse que carrega o dia inteiro custa o mês completo.

Quando o Snowflake está fora do ar, uma carga falha na hora. Um Stream guarda cada registro até ele ter sido carregado: um consumidor cuja carga falha tenta de novo mais tarde, esperando 1 s, depois 2, 4, 8, 16 e no máximo 32 s entre as tentativas, e a Retenção do Stream (7 dias por padrão) dura mais do que qualquer queda aqui. Um Stream entrega um registro por partição de cada vez.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: 30 lotes por segundo durante 60 s.

Mais dois testes estão ocultos, e você vê apenas os nomes deles: **O warehouse fica fora do ar por 60 s** e **O warehouse fica fora do ar por 60 s no pico da noite: 1,5 vez os eventos**. Os dois duram 2.400 s (40 minutos), e a queda começa aos 20 s, então o limite de recuperação acima vale a partir dos 130 s. O seu design precisa passar nos três.
