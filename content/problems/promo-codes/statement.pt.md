# Cupons promocionais

## O produto

Você mantém o serviço de cupons promocionais de uma loja online. No checkout, um comprador digita um cupom e a loja pergunta ao seu serviço se ele é válido e quantos usos ainda tem. Alguns cupons só podem ser usados um número definido de vezes: "os primeiros 500 pedidos ganham 20% de desconto". Quando um comprador faz o pedido, a loja resgata o cupom, e o seu serviço tira um uso dele. Um cupom usado mais vezes do que permite custa dinheiro de verdade à loja, então um cupom limitado nunca pode ser resgatado além do limite. O checkout também precisa continuar funcionando quando o banco de dados tem um dia ruim.

## O que você precisa cumprir

| Objetivo | Meta |
| --- | --- |
| Tráfego de pico | 2.000 rps |
| Latência p95 | 100 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Taxa de erros | 1% ou menos |
| Orçamento | US$ 1.000 por mês |

## O tráfego

As requisições dos compradores chegam aos seus App Servers, por uma borda se você quiser uma.

- **Verificar um cupom no checkout** (95%). Um App Server procura o cupom, por meio de um cache se você adicionar um, no armazenamento de dados. Há 5.000 cupons, e alguns populares recebem a maioria das verificações.
- **Resgatar um cupom de usos limitados** (5%). Um App Server lê os usos restantes do cupom no armazenamento de dados e depois escreve a nova contagem. 30% dos resgates são de um cupom que todo mundo está usando agora. Se dois resgates leem "1 uso restante" antes que qualquer um escreva, os dois dão certo, e o cupom é usado uma vez a mais do que permite. O simulador conta isso como um conflito.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego descrito acima, no pico.

Há mais dois testes ocultos, dos quais você vê só o nome: **Uma influenciadora compartilha um cupom** e **O primário do banco de dados falha**. O seu design precisa passar nos três.
