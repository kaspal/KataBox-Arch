# Pipeline de logs e métricas

## O produto

Você cuida da plataforma de logs de uma empresa com centenas de serviços. Cada serviço junta suas linhas de log e as envia para você em lotes. Seu pipeline guarda cada lote em um arquivo de longo prazo barato, e os engenheiros buscam nos logs quando algo dá errado. O fluxo é pesado e constante, e fica mais pesado exatamente quando as coisas quebram: um incidente faz todo serviço registrar mais logs. Um lote que nunca chega ao arquivo é um buraco no registro do que aconteceu, então nenhum pode se perder.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 1.000 requisições/s |
| Latência p95 (lotes medidos até serem arquivados) | 2 s ou menos |
| Disponibilidade | 99,9% ou mais |
| Orçamento | US$ 18.500 por mês |
| Mensagens perdidas | Nenhuma |

## O tráfego

Os serviços chegam a um Collector, um App Server, normalmente por um Load Balancer.

- **Enviar um lote de linhas de log** (99%). Cada lote tem cerca de 256 KB. O Collector publica o lote em um stream e responde na hora. Um Worker o pega do stream e o grava em um Object Store, o arquivo. A latência é medida até o lote ser arquivado, não até o Collector responder.
- **Buscar nos logs** (1%). Um engenheiro roda uma consulta, e o Collector pede as linhas correspondentes a um Search index.

Nenhum provedor externo está envolvido. Se o pipeline parar de enviar, os lotes esperando no stream ainda contam: quando um teste termina, todo lote ainda não arquivado conta com a idade que atingiu até lá.

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Dia normal**: o tráfego acima, no pico.

Mais dois testes são ocultos, e você vê só os nomes: **Um incidente triplica os logs** e **Um consumidor morre e o grupo é rebalanceado**. Seu design precisa passar nos três.
