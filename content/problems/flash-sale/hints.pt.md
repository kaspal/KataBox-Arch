## 1

Nos primeiros segundos de uma venda, o que quase todo mundo está fazendo, e qual parte do seu design precisa responder a todos eles?

## 2

Sirva as páginas dos eventos a partir da borda, para que a multidão nunca chegue aos seus servidores, e deixe uma fila profunda nivelar as compras: aceite cada pedido rápido e depois cobre no ritmo que o provedor de pagamentos permitir.

## 3

Coloque uma CDN com um TTL curto (um minuto basta) na frente do Object Storage com as páginas dos eventos, e deixe-a encaminhar o checkout a um Load Balancer e a alguns servidores de Checkout API. Dê à Queue na frente dos Payment Workers uma profundidade máxima muito grande, para que ela nunca recuse um pedido.
