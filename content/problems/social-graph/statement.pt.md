# Grafo social (seguidores)

## O produto
Você opera o grafo de seguidores de um app social com 50 milhões de membros. Os membros seguem uns aos outros, e todo perfil mostra quantos seguidores aquela pessoa tem. Alguns membros são famosos e seguidos por milhões; a maioria tem algumas centenas de seguidores.

O app também sugere "pessoas que você talvez conheça": contas seguidas pelas pessoas que você segue, que você ainda não segue. Essa é uma pergunta de amigos de amigos. Um membro segue cerca de 60 contas, então respondê-la significa olhar cerca de 60 + 60 × 60 = 3.660 relacionamentos de seguir. As sugestões precisam incluir os follows feitos há um instante, então são calculadas quando o membro pede, não guardadas de antemão.

O time mediu essa pergunta nos dois tipos de armazenamento:
- Em um banco de dados SQL, é um self-join na tabela de follows. Ele lê as linhas e as entradas de índice de todos os 3.660 follows, cerca de 384 KB, então o banco de dados leva cerca de 7 vezes o tempo de uma leitura de uma linha.
- Um banco de dados de grafos guarda os follows de cada membro junto do membro e os percorre diretamente. Ele visita os mesmos 3.660 relacionamentos, na taxa definida pelos relacionamentos por ms do card.

## O que você precisa cumprir
| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 12.000 requisições/s |
| Leituras | 93% das requisições |
| Latência p95 | 150 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 0,5% ou menos |
| Orçamento | US$ 1.400 por mês |

## O tráfego
As requisições dos membros chegam aos seus App Servers, por uma borda se você quiser uma. Os membros, os perfis deles e os follows ficam em um armazenamento de dados à sua escolha: um banco de dados SQL ou um banco de dados de grafos.
- **Ver um perfil** (85%). Um App Server pode olhar em um cache, depois lê o perfil e a contagem de seguidores do armazenamento. Os perfis são pequenos, cerca de 2 KB, e os membros famosos recebem a maior parte das visualizações (uma popularidade Zipf de 1,1).
- **Pessoas que você talvez conheça** (8%). Um App Server pede ao armazenamento os amigos de amigos, como descrito acima. Todo membro pede as próprias sugestões, então essas requisições se espalham por muito mais membros que as visualizações de perfil (uma popularidade Zipf de 0,8).
- **Seguir alguém** (7%). Um App Server grava o follow no armazenamento e pode então gravar o novo perfil e a nova contagem do membro seguido em um cache.

## Os testes
Um teste é visível. Você pode executá-lo quantas vezes quiser:
- **Uma noite normal**: o tráfego acima, no pico.

Mais dois testes estão ocultos, e você vê apenas os nomes deles: **As sugestões vão para a tela inicial** e **Uma celebridade entra**. Seu design precisa passar nos três.
