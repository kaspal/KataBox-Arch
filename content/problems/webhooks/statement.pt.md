# Entrega de webhooks

## O produto

Você cuida de uma plataforma que avisa os seus clientes quando algo acontece: um pedido é pago, um arquivo fica pronto, um usuário se cadastra. Cada cliente lhe dá um endpoint HTTPS, e você envia cada evento para ele como um webhook. A sua Events API recebe o evento, o coloca em uma fila e responde na hora; os Senders o entregam por trás dela. Você não controla os servidores dos clientes. Alguns são lentos, alguns caem, e o seu maior cliente, a Acme, recebe quase um terço de todos os eventos. Aconteça o que acontecer do lado deles, um evento nunca pode sumir em silêncio.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 2.000 eventos/s |
| Latência p95 de conclusão | 5 s ou menos |
| Disponibilidade | 99,9% ou mais |
| Orçamento | US$ 10.000 por mês |
| Mensagens perdidas | Nenhuma |

## O tráfego

Cada evento segue o mesmo caminho. A Events API, um App Server, o publica em uma fila e termina. Um Worker o pega da fila e chama o endpoint do cliente. A latência é medida até o endpoint aceitar o evento.

- **Entregar um evento** (70%). Vai para os endpoints dos clientes em geral. Eles respondem em cerca de 200 ms na mediana, com uma cauda lenta que chega a 2 s.
- **Entregar um evento à Acme** (30%). O endpoint da Acme responde em cerca de 100 ms na mediana.

Um Worker mantém o seu slot durante a chamada inteira, então um endpoint lento segura um slot pelo tempo que levar para responder. Uma chamada a um endpoint fora do ar só falha depois de um timeout de conexão de 1 s.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Mais dois testes são ocultos, e você só vê os nomes deles: **O endpoint da Acme cai por um minuto** e **Os endpoints dos clientes ficam lentos**. O seu design precisa passar nos três.
