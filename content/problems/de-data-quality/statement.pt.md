# Verificações de qualidade de dados e alertas

## O produto

Você cuida da plataforma de dados de uma loja online. Toda noite, um job de carga acrescenta os pedidos de ontem a uma tabela do lake (Apache Iceberg) que guarda um ano de pedidos, cerca de 12 GB por dia. Às 6:00, os relatórios financeiros e de vendas são gerados a partir dessa tabela, e uma carga ruim (linhas faltando, preços nulos, uma coluna de moeda cheia de zeros) colocaria números errados na frente da empresa inteira.

Por isso, entre a carga e os relatórios, um job de Batch Compute (Apache Spark no Amazon EMR) verifica os dados de ontem: contagem de linhas em comparação com o dia anterior, nulos, IDs de pedido duplicados, valores fora da faixa. Um Scheduler (Airflow) o inicia assim que a carga termina de chegar. Cada verificação envia o resultado ao serviço de alertas, que aciona o engenheiro de plantão e segura os relatórios quando uma verificação falha. A carga normalmente chega às 5:45, então as verificações têm 15 minutos. Em algumas noites ela chega atrasada, e as verificações ainda precisam terminar até as 6:00.

## O que você precisa cumprir

| Objetivo | Meta |
| --- | --- |
| Job | 200 tarefas de 2 segundos de executor cada, começando em 0 s |
| Prazo | o job inteiro termina em até 900 s após o início (300 s quando a carga atrasa) |
| Erros | 0,1% ou menos |
| Orçamento | US$ 1.100 por mês |

O custo mensal é o que os cards custariam se rodassem o mês inteiro, a mesma regra de todos os outros problemas (um nó de Batch Compute custa US$ 175 por mês; uma Lakehouse Table cobra os dados que armazena). Os preços são os preços didáticos do registro.

## O tráfego

Não há tráfego de usuários para servir: o job noturno de verificação é toda a carga de trabalho.

- **Verificar os pedidos de ontem** (um job). Ele começa em 0 s e se divide em 200 tarefas, uma por fatia dos dados de ontem. Cada tarefa espera um executor livre e o segura por 2 segundos de executor de verificações (cada execução varia um pouco), mais o overhead do card Batch para iniciar a tarefa (200 ms por padrão). Ela lê a sua parte da tabela na Lakehouse Table e depois envia os resultados ao serviço de alertas (cerca de 80 ms na mediana, 400 ms no p99). O job termina quando a última tarefa termina.

Como os cards se comportam aqui:

- A tabela guarda 365 dias de pedidos: 4.380 GB. As verificações só precisam de ontem, mas uma tarefa lê o que a tabela a obriga a ler. Com **Particionamento** `none` (o padrão), toda consulta lê a tabela inteira; com `day`, lê só os dias que o filtro pede; com `hour`, só as horas. A leitura do job é dividida igualmente entre as 200 tarefas.
- Uma tarefa lê a tabela a cerca de 0,5 GB por segundo, e abrir cada arquivo (128 MB, o **Tamanho-meta de arquivo** da tabela) custa um pouco mais.
- Um nó de Batch Compute tem 4 executores (mantenha "Executores por nó" em 4; mais são cobrados como uma máquina maior). Tarefas em paralelo = nós × executores por nó.
- Defina os **Dados armazenados (TB)** da tabela como o que ela guarda: 4,4 TB.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Uma noite normal: as verificações têm 15 minutos**: o job precisa terminar em até 900 s.

Mais um teste está oculto, e você vê apenas o nome dele: **A carga chega atrasada: as verificações têm 5 minutos**. O seu design precisa passar nos dois.
