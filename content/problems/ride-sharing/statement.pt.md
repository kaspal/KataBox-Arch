# Corridas compartilhadas

## O produto

Você cuida de um app de corridas. Cada motorista em turno envia a sua posição a cada poucos segundos, então o serviço sempre sabe onde estão os carros. Quando um passageiro pede um carro, o serviço procura os motoristas perto dele e escolhe um. Os passageiros são o que as pessoas veem, mas os motoristas são o que os servidores sentem: os pings de localização superam de longe os pedidos de corrida, e cada um é uma escrita. Alguns motoristas ficam na rua muito mais que outros, então os pings deles são mais frequentes.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 15.000 requisições/s |
| Latência p95 | 60 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Orçamento | US$ 6.000 por mês |

## O tráfego

- **Um motorista informa a sua localização** (98%). A requisição passa por um componente de borda, como um Load Balancer, e depois chega a um App Server, que grava a nova posição no armazenamento de dados. Há 50.000 motoristas, e a atividade deles segue uma curva Zipf de 0,8.
- **Um passageiro pede um carro** (2%). A requisição passa pela borda, e depois o App Server lê um índice de motoristas próximos em um Cache, que aqui funciona como o armazenamento desse índice. Há 2.000 áreas para consultar.

Cada ping é uma escrita. Nada de uma localização vale a pena guardar em cache para depois: o próximo ping a substitui.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Mais dois testes são ocultos, e você só vê os nomes deles: **Pico em toda a cidade** e **Todo mundo no estádio**. O seu design precisa passar nos três.
