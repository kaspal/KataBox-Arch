# Registro de pacotes

## O produto

Você opera o registro público dos pacotes de uma linguagem de programação. Toda instalação pergunta ao registro quais versões de um pacote existem e depois baixa o tarball da versão que escolheu. Os autores publicam versões novas o dia todo. Um tarball nunca muda depois de publicado, mas a lista de versões de um pacote muda a cada publicação. Quando um autor publica uma correção, a próxima instalação em qualquer lugar do mundo deveria pegá-la em segundos, não depois que um cache em algum lugar expira.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 2.000 requisições/s |
| Leituras | 99,9% das requisições |
| Latência p95 | 80 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Orçamento | US$ 4.500 por mês |

Uma consulta de versões está desatualizada quando responde a partir de uma cópia da lista de versões mais antiga que a última publicação do pacote. No dia de lançamentos, no máximo 2% das consultas podem estar desatualizadas.

## O tráfego

- **Resolver as versões de um pacote** (50%). Os gerenciadores de pacotes chegam a um App Server, a Registry API, normalmente por um Load Balancer. O App Server pode olhar primeiro em um Cache e, senão, lê a lista de versões de um banco de dados SQL. Há 500.000 pacotes, cada lista de versões tem cerca de 20 KB, e a popularidade deles segue uma curva Zipf 1,1: algumas centenas de pacotes recebem a maior parte das instalações.
- **Baixar um tarball** (49,9%). O gerenciador de pacotes busca o arquivo no armazenamento de objetos, diretamente ou por um componente de borda, como uma CDN. Há 2 milhões de tarballs, com o mesmo tipo de curva de popularidade. Um tarball nunca muda.
- **Publicar uma versão** (0,1%). O upload de um autor chega a um App Server, que guarda o tarball no armazenamento de objetos, grava a versão nova no primário do banco de dados SQL e pode então gravar a nova lista de versões no Cache. As publicações podem rodar em um App Server próprio, a Publish API. Pacotes populares publicam um pouco mais que os outros.

O armazenamento de objetos responde em cerca de 50 ms na mediana, com uma cauda lenta. O App Server mantém o seu slot enquanto espera as suas chamadas.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Mais um teste está oculto, e você vê apenas o nome dele: **Dia de lançamentos: uma onda de publicações**. Seu design precisa passar nos dois.
