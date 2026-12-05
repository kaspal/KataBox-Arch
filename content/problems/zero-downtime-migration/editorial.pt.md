# Solução comentada

## Para onde vai a carga

O primário tem 32 slots, e tudo os divide. Os comandos ao vivo são curtos: cerca de 5 ms cada. À noite, 1.000 requisições por segundo mantêm cerca de 5 slots ocupados; de manhã, 3.000 por segundo mantêm cerca de 15 ocupados. Um bloco do backfill é o oposto: uma atualização de 25 MB ocupa um slot por cerca de 2 s. Então cada executor que está gravando um bloco tira um slot do tráfego ao vivo enquanto grava, e uma tarefa passa a maior parte do tempo fazendo justamente isso.

Isso transforma o número de executores no limite de velocidade do backfill, e o único que importa:
- **Demais**, e de manhã os 15 slots do tráfego ao vivo mais os do backfill não deixam espaço no primário. Os comandos ao vivo ficam na fila atrás de blocos que levam 2 s cada.
- **De menos**, e os 600 blocos não terminam em 6 horas. 600 tarefas de cerca de 2,25 s cada são 1.350 executor-segundos: em 360 s, isso dá 3,75 executores sem margem nenhuma, e escritas reais têm uma cauda lenta.

A resposta certa fica no meio: o mais devagar possível, ainda terminando bem dentro do prazo.

## O design de referência

O caminho ao vivo é um AWS ALB e os App Servers Go nas 2 instâncias padrão, lendo e gravando no primário PostgreSQL, com a concorrência nos 32 que o enunciado fixa. O backfill roda em um cartão Batch Apache Spark no Amazon EMR com **2 instâncias** dos 4 executores padrão: 8 blocos de cada vez, ligado ao primário com uma conexão Consulta.

Custa cerca de US$ 775 por mês: US$ 350 pelo cartão Batch, US$ 260 pelo primário, US$ 140 pelos App Servers e US$ 25 pelo Load Balancer.

"O backfill em uma noite tranquila" roda o tráfego ao vivo a 1.000 requisições por segundo. O backfill termina em cerca de 200 a 210 s, bem dentro do prazo de 360 s. O p95 ao vivo é de cerca de 28,8 ms, sem erros, e o primário fica cerca de 31% ocupado ao longo do teste.

"O pico da manhã chega no meio do backfill" triplica o tráfego ao vivo a partir dos 30 s e o mantém assim. Os 8 slots do backfill e os cerca de 15 do tráfego ao vivo ainda cabem em 32 com espaço para rajadas. O p95 ao vivo fica em cerca de 28,8 ms, sem erros, e o backfill termina em cerca de 210 a 230 s, um pouco mais lento por causa do primário mais ocupado. O primário fica cerca de 69% ocupado ao longo do teste.

Propriedades alteradas em relação ao padrão:
- **Instâncias do Batch 2** (padrão 4). Esse é o limitador de ritmo. 8 executores ocupam cerca de 8 dos 32 slots do primário. Com 1 instância (4 executores) o backfill perde o prazo de 360 s, já na noite tranquila. Com 3 instâncias (12 executores) ele ainda passa, com p95 de manhã de cerca de 30,5 ms, mas mais perto do limite. Com as 4 instâncias padrão ele quebra a manhã, como mostra a próxima seção.
- **Concorrência do SQL 32**, o tamanho de instância que o enunciado fixa.

Não há desafio de custo para este problema: o design mais barato que a busca encontrou e que passa em todos os testes custa US$ 635, 82% da referência, não abaixo da linha de 80%.

## Por que a primeira tentativa quebra

A primeira tentativa óbvia roda o backfill em um cartão Batch deixado com os padrões: 4 instâncias de 4 executores, 16 blocos de cada vez, tão rápido quanto o cluster vai. Custa cerca de US$ 1.125 por mês. Na noite tranquila parece ótimo: o backfill termina em cerca de 100 a 120 s, um terço da janela, e o p95 ao vivo é de cerca de 28,8 ms. A noite tem espaço para 16 blocos: 5 slots ao vivo mais 16 dá 21 de 32.

Então o tráfego da manhã chega enquanto o backfill ainda está gravando. O tráfego ao vivo precisa de cerca de 15 slots, e o backfill ocupa cerca de 16, cada um por 2 s de cada vez. O primário fica sem folga. Os comandos ao vivo esperam atrás dos blocos, os App Servers mantêm seus slots enquanto esperam, e as filas deles transbordam. Cerca de 1,5% de todas as requisições no teste falham, e o p95 ao vivo chega a cerca de 434 ms. Os clientes veem erros no checkout enquanto o backfill continua gravando.

A lição é esta: um backfill é um job em segundo plano em um banco de dados compartilhado e ao vivo, e a velocidade dele é uma configuração que você escolhe, não "o mais rápido que der". Dê a ele o ritmo que cumpre o prazo com margem, e deixe o resto do primário para o tráfego para o qual ele existe. Terminar cedo não compra nada; tomar os slots do primário na hora errada quebra o produto.

## O que o simulador deixa de fora

A carga de um backfill real é principalmente I/O, write-ahead log e tráfego de replicação, além de locks de linha que podem bloquear atualizações ao vivo dos mesmos pedidos. Aqui são só os slots que cada bloco ocupa. Limitadores de ritmo reais muitas vezes são uma pausa entre blocos, um tamanho de bloco menor ou uma verificação do atraso das réplicas, ajustados enquanto o job roda; aqui o único limitador é o número de executores, fixo durante toda a execução. O resto de uma migração online (adicionar a coluna, gravar pelos caminhos de código antigo e novo, validar os dados e depois adicionar a restrição) acontece fora deste problema. A janela de 6 horas é escalada para 360 segundos simulados.

## Coisas para testar

- Defina o cartão Batch com 4 instâncias e execute o teste visível, depois o oculto. Compare o tempo de término do backfill com o p95 ao vivo de manhã.
- Defina-o com 1 instância e execute a noite tranquila. Quão além do prazo o backfill termina?
- Comece com 3 instâncias e observe a parcela de ocupação do primário quando o pico da manhã começa.
