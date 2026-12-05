# Solução comentada

## Para onde vai a carga

20 mudanças por segundo é trabalho leve para a API, o PostgreSQL e o Kafka. O change data capture não acrescenta nada à edição em si: a resposta sai no commit, e o banco de dados publica a mudança a partir do seu log depois. O trabalho é a mesclagem: cada mudança fecha uma versão e abre outra no Redshift, cerca de 300 ms. A 20 mudanças por segundo isso dá 20 × 0,3 = 6 mesclagens em andamento; durante a importação do CRM, a 100 por segundo, dá 30. Um slot do processador espera sua mesclagem, uma partição do Stream entrega uma mudança de cada vez, e um nó Redshift aceita 8 mesclagens ao mesmo tempo, então os três precisam permitir mais de 30.

O frescor depende de quando uma mudança é mesclada. Mesclada assim que chega, uma mudança alcança a dimensão em menos de um segundo. Juntada em lotes, ela espera o seu lote: uma recarga noturna espera até um dia, e uma janela tumbling de 60 s espera até 60 s mais o atraso do watermark. Fazer lotes também não economiza trabalho aqui: as mesmas mesclagens acontecem, só que todas de uma vez.

Depois, o reinício. Um processador de streams salva seu progresso a cada checkpoint e, depois de uma queda, mescla de novo todas as mudanças desde o último. Em uma tabela de histórico isso não é inofensivo: cada mudança repetida fecha a versão que ela mesma abriu e abre uma cópia, então o cliente fica com duas versões atuais e os pedidos dele contam duas vezes. A mesclagem precisa ser idempotente, com a posição da mudança no log do banco de dados (seu LSN) como chave, para que uma segunda mesclagem da mesma mudança não faça nada.

## O design de referência

Um AWS ALB envia as edições para 2 App Servers Go, que gravam no PostgreSQL. O PostgreSQL tem uma ligação Publicar (CDC) até um Stream Apache Kafka com 40 partições. Um Stream Processor Apache Flink com Janela `none`, 2 instâncias e Concorrência por instância 20 (40 slots) o consome, com um Intervalo de checkpoint de 10 s, e mescla cada mudança em um Data Warehouse Amazon Redshift com 5 instâncias (40 mesclagens ao mesmo tempo) e "Escritas idempotentes (dedup)" ligado. Isso custa cerca de US$ 3.258 por mês: US$ 25 pelo ALB, US$ 140 pelos App Servers, US$ 260 pelo PostgreSQL, US$ 153 pelo Kafka, US$ 700 pelo Flink (20 slots por instância são cobrados como uma máquina cinco vezes maior) e US$ 1.980 pelo Redshift.

Em um dia normal o p95 do commit até a dimensão é de cerca de 0,64 s, e o processador e o warehouse ficam cada um cerca de 16% ocupados.

"Vendas importa uma lista do CRM" envia 5 vezes as mudanças (100 por segundo) de 20 s a 50 s, em uma execução de 90 s. 40 slots movem cerca de 130 mesclagens por segundo, então a importação cabe: o processador e o warehouse ficam cerca de 39% ocupados e o p95 fica em cerca de 0,67 s.

"O job de mesclagem cai e reinicia" derruba o Stream Processor aos 50 s por 10 s, em uma execução de 120 s. As mudanças esperam no Kafka, então nenhuma se perde. No reinício o processador mescla de novo tudo desde o último checkpoint, e o warehouse descarta as repetições: nenhuma mudança é mesclada duas vezes. O p95 sobe para cerca de 5,7 s enquanto a fila acumulada esvazia. Sem dedup o mesmo design mescla cerca de 209 mudanças duas vezes; o checkpoint de 10 s mantém a repetição curta, mas só o dedup a zera.

O Intervalo de checkpoint de 10 s não muda as duplicatas aqui (o dedup as zera em qualquer intervalo); ele limita quanto trabalho um reinício refaz, e portanto quanto tempo a fila acumulada leva para esvaziar.

Para o desafio de custo, a busca encontrou um design a cerca de 47% do custo da referência (US$ 1.538): um App Server, Amazon Aurora PostgreSQL, uma instância Flink de 20 slots e 3 nós ClickHouse, ainda com dedup. A meta é 50% do custo da referência.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum vem da recarga noturna e mantém o hábito em escala menor: os mesmos cards e a mesma capacidade, mas o processador junta as mudanças em uma janela tumbling de 60 s e mescla o lote de cada minuto de uma vez. O checkpoint fica no padrão de 60 s, e o dedup fica desligado ("a recarga substituía a tabela inteira, então repetições nunca importaram"). Custa os mesmos US$ 3.258.

Ela está desatualizada desde o início. Em um dia normal uma mudança espera o seu minuto acabar, depois o watermark, depois a sua vez em um lote de cerca de 1.200 mesclagens que chegam juntas ao warehouse: o p95 é de cerca de 63,8 s contra um limite de 30 s (veredito "SLO violado"). Os lotes também transbordam a fila do warehouse a cada descarga (cerca de 484 mesclagens recusadas e tentadas de novo pelo stream). Durante a importação do CRM o p95 é de cerca de 62,5 s.

O reinício acrescenta a segunda falha. A queda vem aos 50 s, antes do primeiro checkpoint aos 60 s, então o processador mescla de novo tudo desde o início: cerca de 1.000 mudanças mescladas duas vezes (veredito "Requisições descartadas"; o limite é 0), cada uma um cliente com duas versões atuais.

Uma janela mais curta ajuda o frescor, mas não conserta o design. Com uma janela de 20 s o p95 é de cerca de 24,2 s em um dia normal e 25,1 s durante a importação, abaixo do limite mas ocupando a maior parte dele, e o reinício ainda mescla mudanças duas vezes sem dedup.

A questão é esta: uma dimensão de mudança lenta precisa de cada mudança, uma vez, logo. O change data capture entrega cada mudança em ordem; mesclar cada uma assim que chega mantém a dimensão fresca; e uma mesclagem com a posição da mudança no log como chave torna inofensivas as repetições de um reinício.

## O que o simulador deixa de fora

O simulador não guarda versões: uma mesclagem é uma escrita no warehouse de cerca de 300 ms, enquanto uma mesclagem tipo 2 real atualiza a versão antiga e insere a nova, muitas vezes em um único comando MERGE. Warehouses reais preferem lotes pequenos a mesclagens de uma linha, e as equipes costumam mesclar a cada poucos segundos; o simulador cobra o mesmo por toda mesclagem, então fazer lotes aqui só custa frescor. A ordem das mudanças de um cliente é mantida pelo stream, o que o simulador verifica; um design que perdesse a ordem (mais de um stream, ou nenhuma chave) não é modelado. O dedup é de graça aqui; uma mesclagem idempotente real precisa da posição no log guardada com cada versão e de uma verificação em toda escrita. A recarga noturna em si não é simulada: ela é o sistema antigo que o enunciado descreve.

## Coisas para testar

- Mude a Janela da referência para `tumbling` com uma Duração da janela de 20 s. O p95 sobe para cerca de 24 s, perto do limite, e cada lote chega ao warehouse de uma vez.
- Desligue o dedup na referência e rode o reinício: cerca de 209 mudanças são mescladas duas vezes com um checkpoint de 10 s.
- Dê à referência 3 instâncias Redshift e 24 slots, e rode a importação do CRM: compare quão ocupado o warehouse fica com os 39% da referência.
