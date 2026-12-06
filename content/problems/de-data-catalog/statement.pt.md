# Catálogo de dados

## O produto

Sua empresa tem dados em muitos lugares: dois data warehouses, um lake, uma dúzia de bancos de dados de produção. Juntos eles guardam cerca de 200.000 tabelas. Ninguém conhece todas, então os analistas perdem horas perguntando no chat onde está a tabela de pedidos "de verdade".

Você constrói o catálogo de dados: uma caixa de busca sobre todas as tabelas da empresa. Um analista digita algumas palavras ("reembolso", "churn por região") e recebe as tabelas correspondentes, com dono, descrição e colunas. O catálogo não guarda nenhum dado em si, só metadados: nomes, descrições, nomes de colunas e donos.

Esses metadados mudam o tempo todo, então o catálogo faz crawling deles. Um agendamento distribui as tabelas a rastrear, e conectores de crawling perguntam à API de metadados de cada fonte (o information schema de um data warehouse, o catálogo de um banco de dados) sobre uma tabela por vez e guardam no catálogo o que descobrem.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 250 requisições/s: 225 buscas e 25 rastreamentos de tabela por segundo |
| Latência p95 (buscas, e rastreamentos até a conclusão) | 1.000 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 0,1% ou menos |
| Rastreamentos perdidos | 0 |
| Orçamento | US$ 900 por mês |

## O tráfego

- **Pesquisar no catálogo** (90%). A busca de um analista pode passar por um load balancer e chega aos seus App Servers, que a executam em um Search Index ou no SQL Database onde o catálogo está guardado. Há cerca de 2.000.000 de buscas diferentes, e nenhuma é muito mais popular que as outras (uma popularidade Zipf de 0,6). Uma página de resultados tem cerca de 6 KB.
- **Rastrear os metadados de uma tabela** (10%). Um Scheduler publica a tabela a rastrear em uma Queue. Um Data Connector (Kafka Connect, por exemplo) a pega da Queue, pergunta à API de metadados da fonte sobre a tabela e grava a resposta no Search Index ou no SQL Database. Essa latência é medida até a conclusão: do momento em que o Scheduler distribui a tabela até os metadados dela estarem guardados.

Onde a busca roda importa:
- **No SQL Database**, algumas palavras em qualquer parte de um nome ou de uma descrição significam `WHERE description LIKE '%refund%'`. Um índice comum não ajuda com um curinga no início, então cada busca lê todas as linhas de metadados: cerca de 2,5 MB de texto. No simulador, o tempo de um SQL Database cresce com os dados que uma consulta lê, então uma busca leva cerca de 200 ms na mediana, enquanto uma consulta por chave leva 5 ms. Um card PostgreSQL roda 100 consultas ao mesmo tempo.
- **Em um Search Index**, as palavras foram indexadas quando os metadados foram gravados, e uma busca leva cerca de 20 ms na mediana.

As APIs de metadados das fontes respondem em cerca de 150 ms na mediana, e 1,2 s no percentil 99. Um slot de conector segura uma tabela do momento em que a pega até a escrita dela estar guardada, então o número de rastreamentos em andamento é limitado pelos slots do conector (instâncias × concorrência por instância).

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Um dia útil normal**: o tráfego acima, no pico.

Outros dois testes são ocultos, e você vê só os nomes deles: **Segunda de manhã: duas vezes e meia as buscas** e **Um novo data warehouse é conectado: cinco vezes os rastreamentos**. Cada um roda por 90 s. Seu design precisa passar nos três.
