# Solução comentada

## Para onde vai o tempo

As verificações em si são pequenas: 200 tarefas de 2 segundos de executor, 400 segundos de executor no total. Em 16 executores (4 nós de 4), isso dá cerca de 25 s de trabalho, mais o overhead de 200 ms para iniciar cada tarefa.

A leitura é o que pode ser grande. As verificações filtram por ontem, mas uma tabela só pula o que o layout dela permite pular. Com Particionamento `none`, toda consulta lê a tabela inteira: o job lê os 4.380 GB, divididos entre 200 tarefas, então cada tarefa lê cerca de 22 GB. A 0,5 GB por segundo, isso dá cerca de 44 s por tarefa, para 2 s de verificações: os executores passam 95% da noite lendo dados que ninguém olha. Com Particionamento `day`, a tabela mantém os arquivos de cada dia separados, e uma consulta de um dia abre só esse dia: 12 GB para o job, 0,06 GB por tarefa, cerca de 0,12 s.

O custo de uma varredura completa também cresce a cada dia que a tabela cresce. Uma verificação que lê um dia custa o mesmo daqui a um ano; uma verificação que lê a tabela inteira fica mais lenta a cada noite.

## O design de referência

Um Scheduler Airflow inicia um card Batch Compute Apache Spark no Amazon EMR com os 4 nós padrão de 4 executores (16 tarefas ao mesmo tempo). O card Batch lê uma Lakehouse Table Apache Iceberg com Particionamento `day` e Dados armazenados em 4,4 TB (o que ela guarda; o padrão de 10 TB cobraria dados que ela não tem), e cada tarefa envia os resultados ao serviço de alertas. Isso custa cerca de US$ 824 por mês: US$ 20 pelo Airflow, US$ 700 pelos 4 nós Spark e US$ 104 pelos 4,4 TB da tabela.

Em uma noite normal, o job termina cerca de 33 s depois de começar, contra um prazo de 900 s. Quando a carga chega atrasada, os mesmos 33 s cabem com folga nos 300 s que restam. A leitura não é mais o trabalho do job: as verificações é que são.

Para o desafio de custo, a busca encontrou um design a cerca de 34% do custo da referência (US$ 279): um único nó Spark, com a mesma tabela particionada por dia. Os 4 executores dele levam cerca de 126 s, ainda dentro dos 300 s da noite atrasada. A meta é 50% do custo da referência.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum tem os mesmos cards e os mesmos 4 nós, e deixa a tabela no Particionamento padrão `none`. Custa os mesmos US$ 824 e passa em "Uma noite normal": o job termina em cerca de 606 s, dentro da janela de 900 s, então nada parece errado.

Cada um desses 606 s é gasto lendo. Cada tarefa segura o executor por cerca de 44 s de varredura e 2 s de verificações, e 16 executores percorrem 200 tarefas em cerca de 13 rodadas. Quando a carga chega atrasada e as verificações têm 300 s, o job está só pela metade: ainda está rodando quando o teste termina (veredito "SLO violado"), e os relatórios sairiam sem verificação ou atrasados.

Mais nós não resolvem dentro do orçamento. Com varreduras completas, o job precisa de cerca de 10 nós para caber em 300 s, e 10 nós custam US$ 1.874 por mês, contra um orçamento de US$ 1.100. Particionar por dia não custa nada e deixa o job cerca de 18 vezes mais rápido.

A lição é esta: uma verificação de qualidade lê a fatia que verifica, então a tabela precisa estar organizada pela coluna pela qual a verificação filtra. Particione pela data da carga, e uma verificação noturna custa o mesmo no primeiro dia e no último.

## O que o simulador deixa de fora

O simulador não executa as verificações: ele não sabe se uma verificação passa, então toda tarefa envia um resultado e nada é segurado. A poda é modelada como uma parte da tabela: `day` lê os dias de que o filtro precisa (pelo menos um), `hour` as horas; motores reais também pulam arquivos pelas estatísticas das colunas, o que ajuda menos uma tabela inteira do que as partições. A taxa de leitura é fixa em 0,5 GB por segundo por tarefa; leituras reais dependem do formato do arquivo, das colunas lidas e da rede. Varrer não custa nada por byte aqui (uma tabela do lake cobra só o que armazena); em um serviço cobrado por byte varrido, a varredura completa também apareceria na conta toda noite. O job de carga e os relatórios das 6:00 não são simulados: a carga atrasada é modelada como um prazo mais curto.

## Coisas para experimentar

- Defina o Particionamento da referência como `hour`. As verificações pedem dias inteiros, então leem os mesmos 12 GB e o job leva o mesmo tempo.
- Monte o design do desafio (um nó Spark com a tabela particionada por dia) e compare os 126 s dele com os 33 s da referência.
- Dê 10 nós à primeira tentativa. Ela cumpre a noite atrasada, a US$ 1.874 por mês.
