# Rastreamento de entregas de comida

## O produto

Você cuida de um app de entrega de comida. Enquanto um pedido está a caminho, o celular do entregador envia a sua posição a cada poucos segundos, e o cliente vê uma pequena moto se mover pelo mapa. O cliente mantém uma conexão WebSocket aberta, e cada nova posição do seu entregador é enviada por ela. Ninguém mais acompanha esse entregador.

Só a última posição importa. Quando chega uma nova, a antiga não vale nada: a tela mostra onde o entregador está agora, não onde estava. O histórico da viagem é guardado por outro sistema e não faz parte deste problema.

As noites são movimentadas, e o mau tempo as deixa ainda mais: quando chove, todo mundo pede ao mesmo tempo.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 10.000 requisições/s e 40.000 conexões abertas |
| Latência p95 | 250 ms ou menos |
| Erros | 0,1% ou menos |
| Disponibilidade | 99,9% ou mais |
| Clientes conectados | 99% ou mais em cada segundo |
| Orçamento | US$ 720 por mês |

## O tráfego

- **O celular de um entregador envia a sua posição** (96%, 9.600 por segundo). A requisição pode passar por um load balancer e chega a um App Server, que grava a posição, ou em um cache usado como armazenamento, ou em um banco de dados. Há 40.000 pedidos a caminho, e cada entregador envia mais ou menos o mesmo número de atualizações, então nenhuma chave é mais quente que outra.
- **Um cliente abre a tela de rastreamento** (4%, 400 por segundo). Um App Server lê a última posição do entregador do pedido, de um cache ou de um banco de dados.
- **Clientes acompanhando o seu pedido**. 40.000 clientes mantêm uma conexão WebSocket, por um load balancer até um gateway de WebSocket, desde o início. Cada um recebe a nova posição do seu entregador a cada 4 segundos em média: 10.000 envios por segundo no total. Para eles, a latência é o tempo para entregar uma posição, e uma conexão recusada conta como erro.

Não há serviços externos neste problema.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um jantar em dia de semana**: o tráfego acima, no pico.

Mais um teste é oculto, e você só vê o nome dele: **Chuva numa sexta à noite**. O seu design precisa passar nos dois.
