# Wiki com muitas leituras

## O produto
Você opera uma grande wiki comunitária: um milhão de artigos, escritos e corrigidos por voluntários. Quase todo mundo que visita só lê. A maioria dos leitores não fez login, e todos eles veem a mesma página para um artigo. Leitores logados veem os próprios menus, lista de páginas vigiadas e configurações na página, então uma cópia compartilhada da página inteira não os atende, mas o texto do artigo também é o mesmo para eles.

Um artigo tem cerca de 48 KB de texto, guardado em um banco de dados SQL. Quando um editor salva uma mudança, o texto novo vai para o primário do banco de dados. Os leitores esperam ver a mudança quase na hora: ninguém pode receber um artigo mais de 5 segundos depois que uma edição o substituiu. Durante uma notícia de última hora, os artigos famosos são editados a cada segundo, mais rápido do que dá para mandar uma CDN descartar as suas cópias, então os 5 segundos são todo o orçamento de qualquer cópia, na borda ou no seu cache.

## O que você precisa cumprir
| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 4.000 requisições/s |
| Leituras | 99,8% das requisições |
| Latência p95 | 150 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 0,5% ou menos |
| Leituras desatualizadas | 2% ou menos |
| Orçamento | US$ 66.000 por mês |

## O tráfego
Toda requisição pode passar por componentes de borda, como uma CDN e um Load Balancer, e então chega a um App Server da wiki.
- **Ler um artigo, anônimo** (85,8%). O App Server pode olhar em um cache e depois lê o artigo do banco de dados SQL. A página é a mesma para todo leitor anônimo, então pode ir para cache na borda.
- **Ler um artigo, logado** (14%). As mesmas leituras, mas a página é montada para um leitor, então não pode ir para cache na borda.
- **Salvar uma edição** (0,2%). O App Server grava o texto novo no primário do banco de dados SQL e pode então gravá-lo em um cache.

Há 1.000.000 de artigos, e os famosos recebem a maior parte das leituras (uma popularidade Zipf de 1,0); eles também são os mais editados. Uma leitura está desatualizada quando retorna o texto de um artigo de antes de uma edição salva há mais de 5 segundos. As leituras desatualizadas são contadas onde quer que uma leitura seja respondida: a CDN, o seu cache ou o seu banco de dados.

## Os testes
Um teste é visível. Você pode executá-lo quantas vezes quiser:
- **Uma noite normal**: o tráfego acima, no pico.

Mais dois testes estão ocultos, e você vê apenas os nomes deles: **Uma pessoa famosa morre** e **Os editores correm para atualizar a notícia**. Seu design precisa passar nos três.
