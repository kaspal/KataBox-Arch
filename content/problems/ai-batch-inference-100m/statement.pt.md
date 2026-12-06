# Pontuar 100 milhões de itens em uma noite

## O produto

Um site de compras ordena todo o seu catálogo com um modelo: toda noite, cada um dos seus 100 milhões de itens recebe uma nova pontuação de relevância, e as páginas de busca e de recomendações da manhã leem essas pontuações. Os itens ficam no Object Storage em 100 shards de 1 milhão de itens cada. Um cluster de Batch Compute (Apache Spark no Amazon EMR) executa o trabalho: uma tarefa por shard lê o shard, roda o modelo de pontuação nos executores e grava as pontuações de volta no Object Storage. O modelo é um arquivo pequeno que cada executor carrega, então o trabalho é tempo de executor, não chamadas a um serviço de modelo.

A equipe quer o cluster em instâncias spot, porque são muito mais baratas. O preço do spot é que a nuvem pode tomar nós de volta a qualquer momento, e toda tarefa rodando neles para. As pontuações ainda precisam estar prontas de manhã.

**Tempo em escala.** O trabalho real tem uma janela de 6 horas. O simulador roda minutos, então o tempo é reduzido 36 vezes: a janela é de 600 segundos simulados, e 1 segundo simulado representa 36 segundos reais. Um shard precisa de 300 segundos-executor de trabalho no simulador (cerca de 3 horas reais em um executor, mais ou menos 90 itens por segundo). Todos os números abaixo estão em tempo simulado.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Trabalho | 100 tarefas de 300 segundos-executor cada, começando em 0 s |
| Prazo | o trabalho inteiro termina em até 600 s após o início |
| Erros | 0,1% ou menos |
| Orçamento | US$ 5.300 por mês |

O custo mensal é o que o cluster custaria se rodasse o mês inteiro, a mesma regra de todos os outros problemas. Um nó de Batch Compute custa US$ 175 por mês sob demanda; a parcela dos seus executores definida por "Parcela spot" roda em capacidade spot a 35% desse preço, então um nó com "Parcela spot" em 100% custa US$ 61,25 por mês. Os preços são os preços didáticos do registro.

## O tráfego

- **Pontuar os itens desta noite** (um trabalho). Começa em 0 s e se divide em 100 tarefas iguais, uma por shard. Cada tarefa espera um executor livre, fica com ele durante o seu trabalho (cada execução varia um pouco, até cerca de 1,5 vez no pior caso, mais o overhead da tarefa) e depois lê do Object Storage e grava nele. O trabalho termina quando a sua última tarefa termina.

Um nó de Batch Compute é uma máquina da classe m5.xlarge com 4 vCPUs, então mantenha "Executores por nó" em 4: o que você dimensiona é o número de nós. Mais executores por nó são cobrados como uma máquina maior, na mesma proporção. Tarefas em paralelo = nós × executores por nó.

Quando a nuvem toma capacidade spot de volta, uma parcela dos executores spot do cluster desaparece até a capacidade voltar, e a mesma parcela das tarefas rodando no card para e começa de novo. Executores sob demanda nunca são tomados de volta: com "Parcela spot" em 100%, metade dos executores spot é metade do cluster; em 50% é um quarto; e em 0% os testes não tomam nada. Sem checkpoints, uma tarefa interrompida começa de novo do zero. Com "Checkpoints" ligado no card de Batch Compute, ela recomeça do seu último checkpoint (um a cada 10% da tarefa).

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Uma noite tranquila**: o trabalho roda sem interrupções.

Outros dois testes são ocultos, e você vê apenas os nomes: **Tomam de volta metade dos executores spot no começo da noite** e **Tomam de volta metade dos executores spot no fim da noite**. O seu design precisa passar nos três.
