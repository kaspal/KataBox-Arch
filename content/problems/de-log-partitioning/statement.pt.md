# Busca em um ano de logs

## O produto

Quando algo quebra, os seus engenheiros buscam nos logs da aplicação. Os logs chegam a uma tabela Apache Iceberg em armazenamento de objetos, e a tabela guarda um ano deles: cerca de 100 MB de colunas comprimidas por dia, 36,5 GB no total. Os engenheiros a consultam pelo Google BigQuery, que lê a tabela onde ela está e cobra sob demanda: US$ 6,25 por cada TB que varre. Quase toda busca pergunta sobre as últimas 24 horas. De vez em quando alguém pergunta sobre o ano inteiro.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 2 consultas/s |
| Latência p95 | 2 s ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 1% ou menos |
| Orçamento | US$ 35.000 por mês |

O orçamento é conferido contra o custo de "Um dia de trabalho normal", como se o seu pico durasse o mês inteiro.

## O tráfego

- **Buscar nos logs das últimas 24 horas** (99%). O Client dos engenheiros chama o seu App Server, que envia a consulta a um Data Warehouse. O warehouse lê a Lakehouse Table à qual está ligado com uma conexão Consulta. A consulta filtra pelo timestamp do log, então precisa de um dia dos 365 da tabela: 0,1 GB.
- **Consultar o ano inteiro de logs** (1%). O mesmo caminho. Precisa dos 36,5 GB inteiros, seja qual for a organização da tabela.

O tempo de uma consulta no warehouse é o seu Overhead por consulta (300 ms) + os dados que ela varre ÷ a sua Taxa de varredura por consulta (1 GB/s) + 20 ms por cada arquivo que ela abre, 8 arquivos de cada vez. Enquanto roda, uma consulta segura um dos slots do warehouse (Instâncias × Concorrência por instância); as outras esperam na fila. A página de busca espera até 60 s, então defina o Timeout do Client em 60.000 ms. Depois disso a busca falha.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia de trabalho normal**: o tráfego acima, no pico, por 5 minutos.

Mais dois testes são ocultos, e você só vê os nomes deles: **Uma auditoria roda quinze vezes as consultas de um ano inteiro de sempre** e **Um incidente: todo mundo busca no último dia ao mesmo tempo**. Durante a auditoria, as consultas de um ano inteiro são bem mais que 5% do tráfego, e levam bem mais de meio minuto sozinhas, então esse teste admite um p95 de 45 s. O seu design precisa passar nos três.
