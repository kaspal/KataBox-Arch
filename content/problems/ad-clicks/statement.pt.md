# Agregador de cliques em anúncios

## O produto

Você cuida da contagem de cliques de uma rede de anúncios. Cada vez que alguém clica em um anúncio, o servidor de anúncios que o exibiu informa o clique a você, e você o soma aos totais desse anúncio. Os anunciantes pagam por clique, então os totais são dinheiro: eles podem ficar um pouco atrasados por um tempo, mas um clique nunca pode se perder. Os anunciantes e a equipe de faturamento consultam de vez em quando os totais de um anúncio. Poucos anúncios ficam com a maioria dos cliques, e os avisos nem sempre chegam em ritmo constante.

## O que você precisa cumprir

| Objetivo | Meta |
| --- | --- |
| Tráfego de pico | 10.000 requisições/s |
| Latência p95 até concluir | 30 s ou menos |
| Disponibilidade | 99,9% ou mais |
| Orçamento | US$ 2.000 por mês |
| Mensagens perdidas | Nenhuma |

## O tráfego

Os servidores de anúncios chegam a um Click collector, um App Server, normalmente por meio de um Load Balancer.

- **Registrar um clique** (99%). O collector publica o clique em um stream e responde na hora. Um Worker, o agregador, pega o clique do stream e soma um ao contador do anúncio, que o seu design guarda em um Cache ou em um banco de dados. A latência é medida até o clique ser contado, não até o collector responder.
- **Ler os totais de um anúncio** (1%). O collector lê o contador do anúncio de onde o seu design guarda os contadores.

Há 100.000 anúncios, e os cliques deles seguem uma curva Zipf 1,1: um pequeno grupo de anúncios fica com a maioria. Nenhum provedor externo está envolvido.

O limite de 30 s é generoso de propósito. Ninguém precisa que um clique seja contado em milissegundos; o que importa é que todos sejam contados, mesmo quando muitos chegam ao mesmo tempo.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego descrito acima, no pico.

Há mais dois testes ocultos, dos quais você vê só o nome: **Um anúncio viraliza** e **Eventos atrasados chegam de uma vez**. O seu design precisa passar nos três.
