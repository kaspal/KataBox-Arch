# Inventário em vários armazéns

## O produto

Você opera o serviço de estoque de uma loja online que envia a partir de 5 armazéns. A loja vende 200.000 produtos, e o estoque de cada produto é contado separadamente em cada armazém: 1 milhão de registros de estoque. Cada página de produto mostra o estoque ("só restam 3, envio amanhã"), e ali uma contagem de alguns segundos atrás serve. Fazer um pedido reserva uma unidade em um armazém, e isso precisa ser exato: uma unidade só pode ser vendida uma vez. Se dois pedidos veem a última unidade e os dois a pegam, um cliente recebe um e-mail de "desculpe, vendemos além do estoque" um dia depois. Isso nunca pode acontecer.

Alguns poucos produtos recebem a maior parte da atenção. Quando um produto popular é lançado, sua página é aberta sem parar, e suas últimas unidades acabam em segundos.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 3.000 requisições/s |
| Latência p95 | 100 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 1% ou menos |
| Orçamento | US$ 1.800 por mês |

## O tráfego

As requisições dos compradores chegam aos seus App Servers, passando por uma borda se você quiser uma. Os registros de estoque ficam em uma tabela NoSQL. Uma tabela NoSQL espalha seus registros por partições, e cada registro fica sempre na mesma partição.

- **Mostrar o estoque na página de um produto** (90%). Um App Server lê o registro de estoque da tabela NoSQL, passando por um cache se você adicionar um (cache-aside). As visualizações de página são muito desiguais: alguns produtos populares recebem uma grande parte delas (uma popularidade Zipf de 1,2 sobre o 1 milhão de registros).
- **Reservar estoque para um pedido** (10%). Um App Server lê o registro de estoque e depois o grava de volta com uma unidade a menos. Os pedidos se espalham de forma mais uniforme que as visualizações de página, porque um pedido tira estoque do armazém mais próximo do cliente (uma popularidade Zipf de 0,8). Mas 20% dos pedidos são de um produto popular, e eles disputam o estoque dele nos 5 armazéns. Se dois pedidos leem a mesma contagem antes que qualquer um grave, os dois têm sucesso e a unidade é vendida duas vezes. O simulador conta isso como um conflito.

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Outros dois testes são ocultos, e você vê apenas os nomes: **Um lançamento de tênis** e **As últimas unidades de um item popular**. Seu design precisa passar nos três.
