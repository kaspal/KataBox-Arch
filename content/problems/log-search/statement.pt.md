# Busca de logs

## O produto

Você opera a busca de logs de um time de engenharia de algumas centenas de pessoas. Todo servidor envia suas linhas de log novas em lotes, e cada lote precisa ser indexado para que os engenheiros possam buscá-lo: "todo erro do serviço de pagamentos nos últimos dez minutos". A busca só é útil se estiver atualizada. Quando algo quebra, os engenheiros buscam o que acabou de acontecer, e uma linha que ainda não está no índice é como se não existisse.

Os dias difíceis são aqueles em que sai um deploy ruim. Serviços quebrados geram muito mais log que o normal, e no mesmo momento todo mundo abre a página de busca para descobrir por quê.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 800 requisições/s |
| Requisições de indexação | 95% das requisições |
| Latência p95 (lotes medidos até poderem ser buscados) | 1 s ou menos |
| Erros | 0,1% ou menos |
| Disponibilidade | 99,9% ou mais |
| Orçamento | US$ 2.000 por mês |
| Lotes perdidos | Nenhum |

No dia de um deploy ruim, o p95 pode subir para 10 s: uma linha nova precisa poder ser buscada em até 10 segundos mesmo assim.

## O tráfego

Servidores e engenheiros chegam aos seus App Servers, geralmente por um Load Balancer.

- **Indexar um lote de linhas de log** (95%). Um App Server, o Collector, publica o lote em um stream e responde na hora. Um Worker, o Indexer, pega o lote do stream e o grava em um Search index. A latência é medida até o lote estar no índice, não até o Collector responder. Quando um teste termina, todo lote ainda não indexado conta com a idade que tiver alcançado até ali.
- **Buscar nos logs** (5%). Um App Server pede ao Search index as linhas correspondentes.

Um cartão Search divide seu índice em shards. Cada lote e cada busca cai em um shard, escolhido pela chave, e todo shard tem seus próprios servidores. Um segundo cartão Search ligado com Replicar é uma réplica: as buscas se espalham pelos dois cartões, e toda escrita vai para o primeiro.

Nenhum provedor externo está envolvido.

## Os testes

Dois testes são visíveis. Você pode executá-los quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.
- **Todo mundo busca ao mesmo tempo**: seis vezes as buscas habituais, durante todo o teste.

Mais um teste é oculto, e você vê só o nome dele: **Um deploy ruim inunda os logs**. Seu design precisa passar nos três.
