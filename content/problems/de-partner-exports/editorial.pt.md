# Solução comentada

## Para onde vai o tempo

A exportação são 600 arquivos independentes. Cada um custa seu trabalho (cerca de 2 segundos de executor em média, 1.200 no total), o overhead por tarefa do card Batch (0,2 s, ou seja, 120 s ao longo da noite), um pouco de ruído e seu upload para o Object Storage (cerca de 50 ms). Feitos um depois do outro, isso soma cerca de 1.370 s: 23 minutos de uma janela de 30 minutos. Cabe, com cerca de 7 minutos de sobra.

Esses 7 minutos são o problema. Qualquer coisa que custe um pouco por arquivo custa isso 600 vezes seguidas. Em uma noite em que cada upload leva 2 s a mais, a exportação serial precisa de 600 × 2 s = 1.200 s a mais, e os parceiros coletam pastas meio vazias às 06:00.

Os arquivos não dependem uns dos outros, então o job pode gerar vários ao mesmo tempo. Com o trabalho espalhado por tarefas paralelas, a duração do job é aproximadamente o trabalho total dividido pelos executores, e um atraso por arquivo é dividido da mesma forma.

## O design de referência

Um Scheduler Airflow ligado com HTTP a um card Batch Compute Apache Spark on Amazon EMR com 1 instância e 4 executores por nó (os executores padrão; o número de instâncias muda do padrão de 4 para 1), ligado com Query a um card Object Storage Amazon S3. Custa cerca de US$ 199 por mês: US$ 175 para o nó Batch, US$ 20 para o scheduler e US$ 4 para os uploads.

"Uma noite normal" termina em cerca de 348 s, menos de 6 dos 30 minutos. "O armazenamento dos parceiros está lento esta noite: cada upload leva 2 s a mais" adiciona 1.200 s de espera, mas quatro tarefas esperam ao mesmo tempo, então o job termina em cerca de 652 s, ainda menos de 11 minutos. O arquivo do maior parceiro, cerca de 25 s de trabalho, nunca dita o ritmo: os outros três executores continuam trabalhando enquanto ele roda.

Por que 1 nó e não os 4 padrão? Um nó já tem 4 vCPUs, e 4 tarefas paralelas dão à noite lenta uma margem de quase 20 minutos. Os 4 nós padrão (16 executores) custariam US$ 700 por mês só pelo card Batch, acima do orçamento, para economizar minutos de que ninguém precisa.

Não há desafio de custo para este problema: o design mais barato que a busca encontrou que passa em todos os testes custa 90% da referência, não abaixo dos 80% de que um desafio precisa.

## Por que a primeira tentativa quebra

A primeira tentativa mantém o script de hoje: um card Batch com 1 nó e 1 executor por nó. Custa os mesmos US$ 199 por mês, porque a máquina é a mesma; ela só usa uma das suas quatro vCPUs. Passa em "Uma noite normal" em cerca de 1.370 s, com o card Batch ocupado 72% do teste.

"O armazenamento dos parceiros está lento esta noite: cada upload leva 2 s a mais" a quebra. Cada um dos 600 uploads espera 2 s a mais, um depois do outro, 1.200 s a mais no total. Aos 1.800 s ele ainda está gravando arquivos, e o job perde seu prazo (um SLO violado). A máquina não é o problema: três das suas quatro vCPUs ficam ociosas a noite toda.

Outras primeiras tentativas:

- **Dois executores.** 1 nó com 2 executores termina uma noite normal em cerca de 687 s e a noite lenta em cerca de 1.300 s: passa, com 8 minutos de sobra. Três executores terminam a noite lenta em cerca de 868 s.
- **Mais máquinas, um arquivo cada.** 4 nós com 1 executor cada custam cerca de US$ 724 por mês, acima do orçamento: quatro máquinas fazendo o que uma consegue fazer.

## O que o simulador deixa de fora

Ler as vendas de cada parceiro faz parte do trabalho da tarefa aqui, não é uma chamada separada a um banco de dados ou warehouse. Uma exportação real também precisa lidar com um parceiro cujo arquivo falha: o simulador refaz uma tarefa cujo upload falha, enquanto um job real pode precisar enviar um arquivo atrasado a um parceiro, ou marcá-lo como incompleto. A lentidão do upload é um valor fixo de 2 s somado a cada escrita; o throttling real de armazenamento vai e vem, e muitas vezes atinge alguns prefixos mais do que outros. Exportações reais também costumam gravar um arquivo marcador (um objeto `_SUCCESS`) quando a pasta de um parceiro está completa, para que o parceiro nunca leia um arquivo gravado pela metade. O custo mensal assume que o nó Batch roda o mês todo; um job noturno real pode rodar em um cluster que começa às 05:30 e para quando termina.

## Coisas para tentar

- Configure "Executores por nó" da referência em 1 e rode o teste oculto: a mesma máquina, agora com um arquivo por vez.
- Tente 2 executores: passa, mas compare a noite lenta dele (cerca de 1.300 s) com a da referência (cerca de 652 s).
- Calcule antes de rodar: com 4 executores, quanto mais cada upload poderia levar antes que a referência estoure os 1.800 s?
