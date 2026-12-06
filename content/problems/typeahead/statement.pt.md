# Autocompletar

## O produto

Você opera a caixa de sugestões embaixo de um campo de busca. Enquanto alguém digita, cada tecla envia o prefixo atual, e você responde com uma lista curta de complementos prováveis. A resposta precisa chegar antes de a próxima tecla ser pressionada, ou a lista parece travada. Todo mundo começa com as mesmas poucas letras, então um pequeno conjunto de prefixos curtos forma a maior parte do que você recebe, enquanto uma cauda longa de prefixos mais raros aparece de vez em quando.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 6.000 requisições/s (uma por tecla) |
| Latência p95 | 60 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Orçamento | US$ 3.000 por mês |

## O tráfego

- **Sugestões para um prefixo** (100%). A requisição pode passar por um componente de borda como um Load Balancer, depois chega a um App Server. O App Server pode consultar um Cache primeiro e, senão, pergunta ao Search index. Há 200.000 prefixos, e a popularidade deles segue uma curva Zipf 1,1: prefixos curtos e comuns dominam. A resposta para um prefixo muda devagar, então pode ir para cache.

A latência é medida até as sugestões voltarem ao Client.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Mais dois testes são ocultos, e você vê só os nomes deles: **Todo mundo digita a mesma coisa** e **O índice é reconstruído**. Seu design precisa passar nos três.
