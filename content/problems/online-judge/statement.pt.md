# Juiz online

## O produto

Você cuida de um juiz online para treino e competições de programação. Um usuário envia uma solução, o juiz a compila, a roda contra um conjunto de testes em um sandbox e guarda um veredito: aceito, resposta errada, tempo limite excedido. Rodar uma submissão é trabalho lento, alguns segundos cada. Os usuários aceitam uma espera curta pelo veredito, mas não uma longa, e com certeza não uma submissão perdida. A maior parte do dia é tranquila. As competições não são.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 40 submissões/s |
| Tempo p95 até a conclusão | 20 s ou menos |
| Disponibilidade | 99,9% ou mais |
| Orçamento | US$ 3.000 por mês |

A latência aqui é medida até o veredito estar guardado, não até a submissão ser aceita.

## O tráfego

- **Julgar uma submissão** (100%). A requisição passa por um componente de borda, como um Load Balancer, e então chega à Submit API em um App Server, que coloca a submissão em uma Queue. Os Judge Workers pegam submissões da Queue e as rodam. Cada submissão leva cerca de 2 segundos, e uma instância de Judge Worker roda 8 ao mesmo tempo. Quando termina, o Worker grava o veredito no banco de dados.

As submissões continuam chegando haja ou não um juiz livre. O que ainda não pode rodar precisa esperar em algum lugar.

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Uma tarde tranquila**: o tráfego acima, no pico.

Outros dois testes são ocultos, e você vê só os nomes deles: **A competição começa** e **Uma máquina do juiz cai**. Seu design precisa passar nos três.
