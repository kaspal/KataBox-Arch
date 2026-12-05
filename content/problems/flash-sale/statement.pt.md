# Venda relâmpago de ingressos

## O produto

Você vende ingressos para grandes eventos. A maioria dos dias é tranquila: as pessoas olham as páginas dos eventos e de vez em quando compram um lugar. Então um show popular abre as vendas em um horário marcado, e uma multidão que estava esperando com a página aberta chega toda junta. Comprar um ingresso significa cobrar o comprador por meio de um provedor de pagamentos externo, que é lento e tem o seu próprio limite de taxa. O comprador não precisa que a cobrança termine antes de ver uma resposta, só precisa saber que o pedido foi recebido.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico antes da venda | 2.000 requisições/s |
| Navegação | 90% das requisições |
| Latência p95 | 100 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Orçamento | US$ 11.000 por mês |

## O tráfego

- **Ver a página do evento** (90%). A requisição pode passar por um componente de borda, como uma CDN, e depois é servida por uma origem: um App Server ou o Object Storage. Há 200 páginas de eventos, e toda página pode ir para o cache.
- **Comprar um ingresso** (10%). A requisição pode passar pela borda e depois chega à Checkout API em um App Server, que coloca o pedido em uma Queue. O comprador recebe uma resposta assim que o pedido entra na fila. Depois, Payment Workers cobram no provedor de pagamentos, que leva cerca de 300 ms na mediana e aceita até 2.000 cobranças por segundo, e gravam o ingresso no banco de dados.

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Antes da venda**: o tráfego acima, no pico.

Outros dois testes são ocultos, e você vê apenas os nomes: **A venda abre** e **O provedor de pagamentos fica lento**. O seu design precisa passar nos três.
