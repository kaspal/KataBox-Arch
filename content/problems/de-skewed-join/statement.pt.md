# Um join com uma chave gigante

## O produto

Um marketplace monta todas as noites o relatório diário de vendas dos seus vendedores. Um trabalho de Batch Compute (Apache Spark on Amazon EMR) faz o join dos pedidos do dia, guardados no Object Storage, com a tabela de vendedores, agrupa-os por vendedor e grava o resultado em um Data Warehouse (Snowflake). Analistas e vendedores abrem o relatório logo cedo, então ele precisa estar pronto até lá.

Os dados são desbalanceados. A maioria dos 2.000 vendedores vende pouco, alguns vendem muito, e a loja própria do marketplace vende tanto que concentra cerca de 12% de todos os pedidos. O join divide o trabalho por vendedor, uma tarefa por partição de vendedores, então essa única chave torna uma tarefa muito maior do que todas as outras.

O cluster roda em instâncias spot, porque elas são muito mais baratas. A nuvem pode retomá-las a qualquer momento, e todas as tarefas que rodam nelas param.

**Tempo em escala.** O trabalho real tem uma janela de 4 horas. O simulador roda minutos, então o tempo é reduzido 30 vezes: a janela é de 480 segundos simulados, e 1 segundo simulado representa 30 segundos reais. O join inteiro tem 2.700 segundos-executor de trabalho no simulador (cerca de 22 horas-executor reais). Todos os números abaixo estão em tempo simulado.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Trabalho | 2.700 segundos-executor em 2.000 tarefas desbalanceadas, começando em 0 s |
| Prazo | o trabalho inteiro termina em até 480 s do seu início |
| Erros | 0,1% ou menos |
| Orçamento | US$ 1.880 por mês |

O custo mensal é o que os cartões custariam se rodassem o mês todo, a mesma regra de todos os outros problemas (um nó de Batch Compute custa US$ 175 por mês sob demanda, e a parte dos seus executores definida por "Parcela spot" roda em capacidade spot a 35% desse valor, então um nó a 100% custa US$ 61,25; o Snowflake só cobra enquanto está acordado). Os preços são os preços didáticos do registro.

## O tráfego

- **Fazer o join dos pedidos desta noite com os vendedores** (um trabalho). Ele começa em 0 s e se divide em 2.000 tarefas, uma por partição de vendedores. O tamanho das tarefas acompanha as vendas dos vendedores: a maior tarefa, a loja própria do marketplace, tem cerca de 330 segundos-executor de trabalho; a segunda, cerca da metade disso; a maioria das tarefas leva menos de um segundo. Cada tarefa espera um executor livre, ocupa-o durante o seu trabalho (cada execução varia um pouco, até cerca de 1,5 vez no pior caso, mais o overhead por tarefa), depois lê do Object Storage e grava no Data Warehouse. O trabalho termina quando a última tarefa termina.

Um nó de Batch Compute é uma máquina da classe m5.xlarge com 4 vCPUs, então mantenha "Executores por nó" em 4: o que você dimensiona é o número de nós. Mais executores por nó são cobrados como uma máquina maior, na mesma proporção. Tarefas em paralelo = nós × executores por nó. Uma tarefa roda em um único executor: mais executores nunca deixam uma tarefa isolada mais curta.

O cartão de Batch Compute tem três configurações para esse tipo de trabalho:

- **Salting (dividir tarefas quentes)**: o join adiciona um "salt" aleatório às chaves mais quentes, de modo que cada uma das 1% maiores tarefas é dividida nesse número de pedaços iguais, que rodam em executores diferentes.
- **Execução especulativa**: perto do fim do trabalho (95% das tarefas concluídas), uma tarefa que roda muito mais do que a típica ganha uma segunda cópia, e a primeira cópia a terminar vence.
- **Checkpoints**: uma tarefa parada por uma interrupção spot recomeça do seu último checkpoint (um a cada 10% da tarefa) em vez de do zero.

Quando a nuvem retoma capacidade spot, essa parcela dos executores spot do cartão desaparece até a capacidade voltar, e a mesma parcela das suas tarefas em execução para e recomeça. Executores sob demanda nunca são retomados: com "Parcela spot" em 100% o cluster inteiro fica exposto, em 0% nada fica.

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Uma noite normal**: o trabalho roda sem interrupções.

Mais dois testes são ocultos, e você vê apenas os nomes deles: **Todos os executores spot são retirados por duas horas, no início da noite** e **Todos os executores spot são retirados por 15 minutos, no fim da noite**. Seu design precisa passar nos três.
