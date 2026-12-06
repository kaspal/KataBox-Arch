# Exportações diárias para parceiros

## O produto

Um marketplace de supermercado vende os produtos de 600 marcas. Toda manhã cada marca, um parceiro, recebe um arquivo com as vendas de ontem dos seus produtos: unidades, preços e lojas. Os arquivos vão para um bucket compartilhado de Object Storage (Amazon S3), uma pasta por parceiro, e os sistemas dos próprios parceiros os coletam às 06:00. As vendas do dia ficam prontas para exportar às 05:30, então a exportação tem uma janela de 30 minutos.

Hoje a exportação é um script em uma única máquina. Ele gera os arquivos um depois do outro: lê as vendas do parceiro, grava o arquivo, passa para o próximo parceiro. Normalmente termina em menos de 25 minutos. A equipe de dados quer um design que termine mesmo em uma noite ruim.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Job | 1.200 segundos de executor em 600 tarefas, uma por parceiro, começando em 0 s |
| Prazo | a exportação inteira termina em até 1.800 s (30 minutos) após o início |
| Erros | 0,1% ou menos |
| Orçamento | US$ 280 por mês |

O custo mensal é o que os cards custariam se rodassem o mês todo, a mesma regra de todos os outros problemas. Um nó de Batch Compute custa US$ 175 por mês. Os preços são os preços didáticos do registro.

## O tráfego

- **Gravar o arquivo de vendas desta noite para cada parceiro** (um job). Um scheduler o inicia em 0 s, e ele se divide em 600 tarefas, uma por parceiro. Gerar um arquivo leva cerca de 2 segundos de executor em média: o arquivo do maior parceiro leva cerca de 25 s, a maioria leva de 1 a 2 s. Cada execução de uma tarefa varia um pouco (até cerca de 1,5 vez no pior caso), e toda tarefa paga o overhead por tarefa do card Batch (0,2 s por padrão). Depois a tarefa grava seu arquivo no Object Storage, o que leva cerca de 50 ms. O job termina quando seu último arquivo é gravado.

Modele o job com um card Batch Compute ligado com Query a um card Object Storage; um card Scheduler ligado ao card Batch representa o agendamento. Um nó de Batch Compute é uma máquina da classe m5.xlarge com 4 vCPUs, então mantenha "Executores por nó" em 4 ou menos. Tarefas paralelas = nós × executores por nó. O script de hoje, que grava um arquivo por vez, é um card Batch com 1 nó e 1 executor.

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Uma noite normal**: a exportação roda sem nada dar errado.

Mais um teste está oculto, e você vê apenas seu nome: **O armazenamento dos parceiros está lento esta noite: cada upload leva 2 s a mais**. Seu design precisa passar nos dois.
