# Página de status

## O produto

Você tem um produto SaaS e está adicionando uma página de status pública. Ela mostra se cada parte do produto está funcionando, e as notas que a sua equipe publica durante um incidente. Em um dia tranquilo, pouca gente a olha. Quando o produto quebra, todo mundo olha: clientes, agentes de suporte e jornalistas abrem a página ao mesmo tempo, e continuam atualizando.

Monitores que verificam os componentes do produto mandam os resultados para a página de status o tempo todo. A página só é útil se continuar funcionando, e continuar recebendo esses resultados, enquanto o próprio produto está fora do ar.

O produto guarda os dados em um cluster PostgreSQL. Neste problema, qualquer card de banco de dados SQL que você colocar é esse cluster: a empresa roda um só para tudo.

## O que você precisa cumprir

| Objetivo | Meta |
| --- | --- |
| Tráfego de pico | 400 requisições/s em um dia tranquilo |
| Visualizações de página | 99% das requisições |
| Latência p95 | 100 ms ou menos |
| Erros | 0,1% ou menos |
| Disponibilidade | 99,9% ou mais |
| Orçamento | US$ 1.600 por mês |

## O tráfego

- **Consultar a página de status** (99%). Há 200 páginas: a página principal, uma página por componente e os incidentes recentes. A página principal recebe a maior parte das visualizações (uma popularidade Zipf de 1,2). Essas respostas podem ir para cache, então uma CDN pode servi-las. Em uma falha de cache, a requisição vai para um App Server, que pode ler um Cache e depois lê um armazenamento de dados.
- **Um monitor informa o status de um componente** (1%, cerca de 4 por segundo). Um App Server grava o resultado em um armazenamento de dados.

## Os testes

Dois testes são visíveis. Você pode executá-los quantas vezes quiser:

- **Um dia tranquilo**: o tráfego acima, no pico.
- **Espalha-se a notícia de uma lentidão**: a partir dos 20 s, por 30 s, todo o tráfego fica 20 vezes maior.

Mais um teste está oculto, e você vê apenas o nome dele: **O banco de dados do produto cai**. O seu design precisa passar nos três.
