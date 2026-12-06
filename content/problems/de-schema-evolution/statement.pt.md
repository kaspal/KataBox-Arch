# Evolução de esquema em um stream

## O produto

Você opera a plataforma de dados de um app de delivery de comida. Toda vez que um pedido muda de estado (aceito, em preparo, retirado, entregue), o serviço de pedidos publica um evento em um Stream (Kafka). Um atualizador de rastreamento consome o stream e grava o estado mais recente de cada pedido em uma tabela de rastreamento NoSQL, que o app do cliente lê para mostrar "Seu entregador está a 3 minutos".

Os eventos são codificados com um esquema, e o atualizador de rastreamento os decodifica com a versão com que foi construído. O serviço de pedidos pertence a outra equipe. Eles publicam versões várias vezes por dia, e um dia uma versão renomeia um campo. O serviço deles funciona, os testes deles passam, e eles não veem erros. O seu consumidor não consegue ler os novos eventos.

Um consumidor não pode pular um registro que não consegue ler: ele descartaria a mudança de estado de um pedido sem saber qual era. Então ele tenta de novo, e de novo. Um Stream entrega cada partição a um slot de consumidor por vez, em ordem, então cada evento atrás desse registro na sua partição espera.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 400 eventos/s |
| Tempo p95 para um evento chegar à tabela de rastreamento | 2 s ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 0,1% ou menos (8% durante uma versão ruim) |
| Eventos perdidos | nenhum |
| Orçamento | US$ 2.400 por mês |

## O tráfego

- **Publicar uma mudança de status de um pedido** (100%). A requisição pode passar por um load balancer e chega ao serviço de pedidos (seus App Servers), que publica o evento no Stream. Um Worker o consome e o grava na tabela de rastreamento NoSQL. O tempo é medido do momento em que o serviço de pedidos recebe a mudança até a tabela de rastreamento tê-la.

O atualizador de rastreamento gasta cerca de 0,1 s por evento. Um Stream entrega cada partição a um slot de consumidor por vez, então as Partições do Stream limitam quantos eventos são trabalhados ao mesmo tempo.

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Uma noite normal**: o tráfego acima, no pico.

Mais um teste está oculto, e você vê apenas seu nome: **Uma versão do serviço de pedidos grava um quinto dos seus eventos em um formato novo e é revertida após 20 s**. Seu design precisa passar nos dois.

Durante essa versão, o serviço de pedidos pode devolver erros para os eventos que não conseguiu publicar (até 8% das requisições do teste): a outra equipe percebe os erros e reverte. O que a tabela de rastreamento nunca pode fazer é ficar minutos atrasada.
