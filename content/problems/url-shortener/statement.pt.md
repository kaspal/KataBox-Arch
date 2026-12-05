# Encurtador de URLs

## O produto

Você opera um serviço que transforma endereços web longos em curtos. Alguém cola um link longo e recebe um código curto para compartilhar. Quase todo o tráfego vem do outro lado: pessoas que seguem esses links curtos e esperam chegar à página original na hora. Cada redirecionamento é pequeno, mas são muitos, e alguns links populares recebem muito mais cliques que o resto.

## O que você precisa atender

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 12.000 requisições/s |
| Leituras | 95% das requisições |
| Latência p95 | 80 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Orçamento | US$ 2.100 por mês |

## O tráfego

- **Seguir um link curto** (95%). A requisição pode passar por um componente de borda, como um Load Balancer, e então chega a um App Server. O App Server pode consultar primeiro um Cache e, se não encontrar, lê o armazenamento de dados. Há 10 milhões de links, e a popularidade deles segue uma curva Zipf 1,1: um pequeno grupo de links recebe a maioria dos cliques.
- **Criar um link curto** (5%). O App Server grava o novo link no banco de dados principal.

## Os testes

Dois testes são visíveis. Você pode executá-los quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.
- **Um link que todos clicam**: o mesmo volume, com os cliques ainda mais concentrados nos links mais populares.

Outros dois testes são ocultos, e você vê apenas os nomes deles: **Um link viraliza** e **O banco de dados principal cai**. Seu design precisa passar nos quatro.
