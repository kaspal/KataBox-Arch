# Reservas temporárias de assentos

## O produto

Você cuida do backend de venda de ingressos para shows. Um fã abre um evento, olha o mapa de assentos e clica em um assento. O assento fica então reservado para esse fã por 10 minutos enquanto ele paga. Se ele pagar a tempo, o assento é dele; se não, a reserva expira e o assento volta à venda. Uma reserva é temporária por natureza, então ela vive só em um armazenamento em memória com expiração, nunca no banco de dados. Dois fãs nunca podem reservar o mesmo assento ao mesmo tempo: quem pagar em segundo lugar seria cobrado por um assento já vendido. O mapa de assentos pode estar um ou dois segundos atrasado; a reserva é o que decide.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 4.000 requisições/s |
| Latência p95 | 150 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 1% ou menos |
| Orçamento | US$ 1.500 por mês |

## O tráfego

As requisições dos fãs chegam aos seus App Servers, passando por uma borda se você quiser uma.

- **Mostrar o mapa de assentos** (70%). Um App Server lê o mapa de assentos de um setor do banco de dados SQL. As leituras podem ir para qualquer membro do cluster do banco de dados. Um mapa de assentos tem cerca de 64 KB, e há 2.000 setores nos eventos à venda; os grandes eventos recebem a maioria das visualizações.
- **Reservar um assento** (25%). Um App Server lê a reserva do assento no cache em memória, depois grava a reserva lá. Há 50.000 assentos à venda. 30% das reservas são para um dos 20 assentos da primeira fila que todo mundo quer. Se duas reservas leem "livre" antes de qualquer uma gravar, os dois fãs ouvem que o assento é deles. O simulador conta isso como um conflito.
- **Comprar um assento reservado** (5%). Um App Server confere a reserva no cache, depois grava o pedido no primário do banco de dados SQL.

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Uma hora normal de vendas**: o tráfego acima, no pico.

Mais dois testes são ocultos, e você vê só os nomes: **Uma turnê de estádios começa a ser vendida** e **Todo mundo clica na primeira fila**. Seu design precisa passar nos três.
