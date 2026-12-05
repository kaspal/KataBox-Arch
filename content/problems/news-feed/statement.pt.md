# Feed de notícias

## O produto

Você cuida do feed inicial de um app social. As pessoas o abrem muitas vezes por dia e esperam ver na hora os posts mais recentes das contas que seguem. A maior parte do trabalho é leitura: um feed é aberto com muito mais frequência do que alguém posta. Quando alguém posta, todos que o seguem devem encontrar o post no seu feed pouco depois. A maioria das contas tem um punhado de seguidores, mas algumas têm muitíssimos.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 10.000 requisições/s |
| Leituras | 97% das requisições |
| Latência p95 | 100 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Orçamento | US$ 3.000 por mês |

## O tráfego

- **Abrir o seu feed** (97%). A requisição pode passar por um componente de borda, como um Load Balancer, e depois chega a um App Server. O App Server pode consultar primeiro um Cache e, caso contrário, lê o armazenamento de dados. Há 1 milhão de usuários, e a frequência com que cada feed é aberto segue uma curva Zipf de 1,0. Cada página de feed tem cerca de 16 KB.
- **Publicar um post** (3%). O App Server grava o post no banco de dados primário e o publica em um broker, e o autor está liberado. Um Worker o pega e o grava no feed de cada seguidor, seja em um Cache, seja no banco de dados. Um post tem 10 seguidores em média, mas algumas contas têm cerca de 50 vezes mais.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Mais dois testes são ocultos, e você só vê os nomes deles: **Todo mundo abre o app ao mesmo tempo** e **Notícia de última hora**. O seu design precisa passar nos três.
