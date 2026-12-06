# Solução comentada

## Para onde vai o tempo

O job são 900 tarefas iguais, e cada uma segura um executor durante a vida inteira: cerca de 2 s de trabalho de features, 0,2 s de overhead, a sua leitura do lake e uma escrita curta no S3. O trabalho de features é fixo. A leitura é o que o design decide.

O conjunto de treinamento precisa dos últimos 90 dias de uma tabela que guarda 730. Com o Particionamento em Nenhum (o padrão), a tabela não tem ideia de qual arquivo guarda qual dia, então cada tarefa lê toda a sua parte da tabela, 7.300 ÷ 900 ≈ 8,1 GB, e joga fora os 640 dias de que não precisa. A 0,5 GB/s, isso dá cerca de 16,2 s, mais cerca de 65 arquivos de 128 MB para abrir (cerca de 0,16 s, 8 por vez). Uma tarefa leva cerca de 18,6 s, e o job cerca de 900 × 18,6 ≈ 16.700 executor-segundos.

Com o Particionamento em Por dia, os arquivos são agrupados pela data do evento e uma tarefa abre só os 90 dias de que precisa: cerca de 8,1 × 90 ÷ 730 ≈ 1 GB, cerca de 2 s de leitura, e 8 arquivos. Uma tarefa leva cerca de 4,3 s, e o job cerca de 3.900 executor-segundos: quatro vezes menos, por uma mudança que não custa nada.

Depois, os nós. 32 executores transformam 3.900 executor-segundos em cerca de 120 s. Sem particionamento, os mesmos 32 precisam de cerca de 520 s: dentro dos 900 s da noite, muito fora dos 225 s da urgência.

## O design de referência

Um card Batch Compute Spark on EMR com 8 nós de 4 executores (32 executores) lê a Lakehouse Table Iceberg e grava os arquivos do snapshot no Object Storage S3. O Particionamento da tabela está em Por dia, e os seus Dados armazenados (TB) em 7,3, o tamanho real da tabela (o padrão de 10 cobraria 2,7 TB que não existem).

Ele custa cerca de US$ 1.584 por mês: US$ 1.400 pelos 8 nós (US$ 175 cada), US$ 172 pelo armazenamento da tabela e US$ 12 pelo S3. Os nós são cobrados pelo mês inteiro; o job os usa por alguns minutos por noite.

"O snapshot desta noite" termina em cerca de 125 s, contra 900 s. O teste oculto, "Um modelo piora: retreine agora, o snapshot é necessário em até 30 minutos", roda o mesmo job e também o termina em cerca de 125 s, contra 225 s.

Por que 8 nós: com 4, o job leva cerca de 246 s e perde o prazo urgente. Com 5, leva cerca de 198 s, dentro dos 225 s, mas com pouca folga.

Por que por dia e não por hora: o conjunto de treinamento são 90 dias inteiros, então agrupar por hora abre os mesmos arquivos. O job leva cerca de 125 s de qualquer jeito. Partições por hora ajudam uma consulta que precisa de parte de um dia.

Para o desafio de custo, a busca encontrou um design que passa em todos os testes por cerca de US$ 1.058 (67% da referência): a mesma tabela com 5 nós (e Cloudflare R2 para os arquivos), que termina o snapshot urgente em cerca de 198 s. O desafio é chegar a 70% do custo da referência.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum deixa a tabela como foi criada, sem particionamento, e roda o job nos mesmos 8 nós. Toda noite ela lê a tabela inteira, dois anos de eventos, para ficar com 90 dias deles. Custa os mesmos US$ 1.584 e passa em "O snapshot desta noite": o job termina em cerca de 540 s, dentro dos 900 s da janela noturna, com os nós cerca de 55% ocupados no teste.

O snapshot urgente falha. O job é o mesmo, então ainda leva cerca de 540 s, mais que o dobro dos 225 s que o time pode esperar. Cada tarefa gasta cerca de 14 dos seus 16 s de leitura em dias que o conjunto de treinamento não usa.

Mais nós são a saída cara. Com 20 nós o job termina em cerca de 225 s, bem no limite, por cerca de US$ 3.684 por mês; com 24 nós, cerca de 188 s por cerca de US$ 4.384. Os dois ficam muito acima do orçamento de US$ 2.200, e toda noite ainda leem 7.300 GB para ficar com 900.

A questão é esta: um job de lote que precisa de um intervalo de tempo de uma tabela deveria ler só esse intervalo. Particione a tabela pela coluna em que o job filtra, e o job lê os dias de que precisa em vez de copiar o histórico inteiro toda vez. Aí o cluster é dimensionado para o trabalho que importa.

## O que o simulador deixa de fora

Uma tabela Iceberg real também faz poda com estatísticas de arquivo (as datas mínima e máxima de cada arquivo), então mesmo uma tabela sem partição gravada em ordem de data pula alguns arquivos; aqui uma tabela sem partição é lida inteira. A viagem no tempo do Iceberg (ler a tabela como estava em um snapshot id), que torna um conjunto de treinamento reprodutível sem copiá-lo, não é modelada; o job grava o seu snapshot no S3 em vez disso. O shuffle do Spark, o cálculo das features em si e o tamanho dos arquivos de saída não são simulados: o trabalho de cada tarefa é fixo em 2 executor-segundos. Um cluster EMR real pode ser iniciado para o job e desligado depois dele, o que cobra só os minutos em que roda; aqui os nós são cobrados o mês inteiro. O tempo está em escala: 1 segundo simulado representa 8 segundos reais.

## Coisas para tentar

- Coloque os nós da primeira tentativa em 20 e execute o snapshot urgente. Compare o custo com a referência.
- Na referência, defina o Particionamento em Por hora. Por que o job não fica mais rápido?
- Reduza a referência para 5 nós, depois 4. Onde o snapshot urgente deixa de caber?
