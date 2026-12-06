# Limitador de taxa

## O produto

Você cuida de uma API pública com 50 clientes pagantes. Cada cliente a chama com sua própria chave de API, e cada chamada faz um pequeno trabalho no seu banco de dados. A maioria dos clientes se comporta bem. Às vezes uma chave não: um loop de novas tentativas quebrado, um script esquecido rodando, ou alguém testando quanto você aguenta. Seu trabalho é manter a API rápida para todos os outros quando isso acontece, sem recusar os clientes que estão simplesmente ocupados.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 3.000 requisições/s |
| Latência p95 | 100 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Orçamento | US$ 1.200 por mês |

## O tráfego

- **Chamada à API** (99%). Chamadas das 50 chaves de clientes, cerca de 59 requisições/s por chave no pico. Cada chamada passa por pelo menos um componente de borda, depois por um App Server, que lê e grava no banco de dados.
- **Chamadas de uma chave abusiva** (1%). Chamadas de uma única chave extra, marcada como abusiva. Elas fazem a mesma rota. Bloqueá-las conta como sucesso; bloquear a chamada de um cliente real conta como erro.

Pelo menos um componente de borda é obrigatório na frente dos App Servers.

## Os testes

Um teste é visível, e você pode rodá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Outros dois testes são ocultos, e você vê só os nomes deles: **Uma chave inunda a API** e **O dia de lançamento de todos os clientes (×2 por 15 s)**. Seu design precisa passar nos três.
