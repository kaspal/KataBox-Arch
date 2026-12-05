# Bolsa com casamento de ordens

## O produto

Você mantém o núcleo de uma bolsa de valores. Os gateways das corretoras enviam ordens de compra e venda de ações, e a sua bolsa casa cada ordem contra o livro de ofertas do ativo dela: a lista de ordens abertas esperando um preço. Os traders se importam com velocidade, e mais ainda com as ordens lentas: uma ordem que fica parada algumas centenas de milissegundos enquanto o preço se move custa dinheiro a alguém. Toda ordem precisa chegar ao livro dela; nenhuma pode se perder.

## O que você precisa cumprir

| Objetivo | Meta |
| --- | --- |
| Tráfego de pico | 10.000 requisições/s |
| Latência p95 até concluir | 30 ms ou menos |
| Latência p99 até concluir | 50 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Orçamento | US$ 2.800 por mês |
| Mensagens perdidas | Nenhuma |

## O tráfego

Os gateways das corretoras chegam a um Order gateway, um App Server, normalmente por meio de um Load Balancer.

- **Enviar uma ordem** (100%). O Order gateway publica a ordem em um stream e responde na hora. Um Worker, o matcher, pega a ordem do stream e a casa no livro de ofertas, que fica em memória em um Cache. A latência é medida até a ordem chegar ao livro dela, não até o gateway responder.

Há 5.000 ativos, e a negociação deles segue uma curva Zipf 1,1: alguns ativos populares recebem uma grande parte das ordens. Nenhum provedor externo está envolvido.

Este é o primeiro problema com um limite de p99 além do p95. O p99 é o tempo que 99 de cada 100 ordens superam, então só 1 ordem em 100 pode ser mais lenta que ele. Um design com algumas ordens muito travadas pode passar no p95 e ainda falhar no p99.

Se os matchers pararem, as ordens esperando no stream continuam contando: quando um teste termina, toda ordem ainda não casada conta pela idade que atingiu até ali.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Uma sessão normal**: o tráfego descrito acima, no pico.

Há mais dois testes ocultos, dos quais você vê só o nome: **O mercado abre** e **Um matcher morre**. O seu design precisa passar nos três.
