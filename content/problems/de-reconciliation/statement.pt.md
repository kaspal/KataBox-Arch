# Conciliação financeira

## O produto

Você mantém a plataforma de dados financeiros de uma empresa de pagamentos. Toda noite o processador de cartões envia um arquivo de liquidação: cada transação que ele liquidou para os seus lojistas naquele dia, com o valor e as taxas. Antes de a empresa pagar os lojistas, um trabalho de Batch Compute (Apache Spark no Amazon EMR) confronta cada transação do arquivo com o seu próprio livro-razão, lojista por lojista, e grava o resultado em um Data Warehouse (Snowflake): conciliada, faltando de um dos lados, ou com valores diferentes. O financeiro revisa as divergências, e o arquivo de pagamentos vai para o banco antes do horário de corte das 6 da manhã. Perca o horário de corte e milhares de lojistas recebem com um dia de atraso.

O arquivo de liquidação costuma chegar à meia-noite, o que deixa seis horas. De vez em quando o processador tem uma noite ruim e o arquivo chega com horas de atraso. O horário de corte não muda.

O trabalho é dividido por lojista, uma tarefa por grupo de lojistas. Os seus lojistas são muito desiguais: a maioria são lojas pequenas, e um é uma grande plataforma de transporte por aplicativo que sozinha tem cerca de 12% de todas as transações.

**Tempo em escala.** A janela real é de 6 horas. O simulador roda minutos, então o tempo é reduzido 30 vezes: 1 segundo simulado representa 30 segundos reais, e a janela é de 720 segundos simulados. O trabalho inteiro é de 3.200 segundos-executor de trabalho no simulador (cerca de 27 horas-executor reais). Todos os números abaixo estão em tempo simulado.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Trabalho | 3.200 segundos-executor em 2.000 tarefas desiguais, começando em 0 s |
| Prazo | o trabalho inteiro termina em até 720 s após o início (240 s quando o arquivo chega quatro horas atrasado) |
| Erros | 0,1% ou menos |
| Orçamento | US$ 2.600 por mês |

O custo mensal é o que os cards custariam se rodassem o mês inteiro, a mesma regra de todos os outros problemas (um nó de Batch Compute custa US$ 175 por mês sob demanda; o Snowflake só cobra enquanto está acordado). Os preços são os preços didáticos do registro.

## O tráfego

- **Conciliar as liquidações da noite passada com o livro-razão** (um trabalho). Começa em 0 s e se divide em 2.000 tarefas, uma por grupo de lojistas. Os tamanhos das tarefas seguem as transações dos lojistas: a tarefa da plataforma de transporte tem cerca de 391 segundos-executor de trabalho, a seguinte cerca de metade disso, e a maioria das tarefas leva bem menos de um segundo. Cada tarefa espera um executor livre, fica com ele durante o seu trabalho (cada execução varia um pouco, até cerca de 1,5 vez no pior caso, mais o overhead da tarefa) e depois lê o arquivo de liquidação e o extrato do livro-razão no Object Storage e grava o seu resultado no Data Warehouse. O trabalho termina quando a sua última tarefa termina.

Um nó de Batch Compute é uma máquina da classe m5.xlarge com 4 vCPUs, então mantenha "Executores por nó" em 4: o que você dimensiona é o número de nós. Mais executores por nó são cobrados como uma máquina maior, na mesma proporção. Tarefas em paralelo = nós × executores por nó. Uma tarefa roda em um executor: mais executores nunca deixam uma única tarefa mais curta.

O card de Batch Compute tem uma configuração para isso:

- **Salting (dividir tarefas quentes)**: o join adiciona um "salt" aleatório às chaves mais quentes, então cada uma das 1% maiores tarefas é dividida nesse número de pedaços iguais, que rodam em executores diferentes.

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Uma noite comum**: o arquivo chega na hora, e o trabalho tem 720 s.

Outro teste é oculto, e você vê apenas o nome: **O arquivo de liquidação chega quatro horas atrasado, e o horário de corte do banco não muda**. O seu design precisa passar nos dois.
