# Solução comentada

## Para onde vai a carga

Com 500 e-mails por segundo, o trabalho é esperar o provedor: um remetente segura um slot para cada chamada. Só pela mediana, 500 × 0,15 s mantém cerca de 75 slots ocupados, e a cauda lenta, de até 1,2 s, acrescenta muitos mais. O limite do provedor de 800 chamadas por segundo deixa folga em um dia normal.

Os testes ocultos tiram essa folga. Quando o limite cai para 250 chamadas por segundo, 500 e-mails ainda chegam a cada segundo, então cerca de 250 por segundo são recusados. Em 40 segundos, isso dá cerca de 10.000 e-mails que ainda não conseguem passar. Quando duas campanhas se sobrepõem, chegam 1.000 e-mails por segundo, mais do que os 800 do provedor. A questão é se esses e-mails ainda estão por aí quando puderem sair.

## O design de referência

Um Campaign scheduler, um card Airflow que dispara a cada segundo, publica os e-mails em uma Queue SQS com max_retries em 10. Uma Dead-letter Queue está ligada a partir dessa fila. 4 instâncias Celery de Mail sender, cada uma com concorrência de 64, a consomem: 256 slots no total, cerca de dois terços ocupados em um dia normal. Isso custa cerca de US$ 1.874 por mês, a maior parte pela fila, e o p95 da campanha normal é de cerca de 786 ms.

"O provedor reduz o seu limite de taxa" baixa o limite para 250 chamadas por segundo a partir dos 20 segundos, por 40 segundos, em uma execução de 120 segundos. Ele permite um p95 de 120 segundos e nenhum e-mail perdido. Chamadas recusadas que são tentadas de novo não são erros: o e-mail continua a caminho, então os Resultados as contam à parte como tentativas repetidas. Cada e-mail recusado volta para a fila e é tentado de novo depois de 1, 2, 4, 8, 16, 32, 32, 32, 32 e 32 segundos: 191 segundos no total, muito mais do que o corte. A fila acumulada se esvazia quando o limite volta para 800: o p95 é de cerca de 25 s, sem nada perdido. Qualquer coisa que ainda falhasse iria para a Dead-letter Queue.

"Duas campanhas se sobrepõem" dobra o tráfego por 30 segundos, a partir dos 20 segundos, com os mesmos limites. Os e-mails extras esperam na fila e saem conforme os remetentes e o provedor permitem, e o p95 é de cerca de 9,7 s.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é o mesmo design com o padrão da fila de 3 novas tentativas e sem Dead-letter Queue. Custa o mesmo e passa em "Uma campanha normal" com o mesmo p95.

Durante o corte de limite, um e-mail recusado é tentado de novo depois de 1, 2 e 4 segundos. Essas esperas somam só 7 segundos, enquanto o corte dura 40, então um e-mail que continua encontrando o limite cheio esgota as novas tentativas e é descartado: cerca de 1.891 e-mails são perdidos. O teste de sobreposição ainda passa, com o mesmo p95 de cerca de 9,7 s e nada perdido: ali o provedor ainda aceita 800 chamadas por segundo, então os e-mails recusados encontram espaço dentro das três novas tentativas.

A lição é esta: novas tentativas espalham a carga no tempo, então um limite menor significa uma campanha mais lenta, não e-mails perdidos, desde que as novas tentativas durem mais do que o problema. Uma Dead-letter Queue guarda o que ainda falhar.

## O que o simulador deixa de fora

Provedores reais mandam um cabeçalho Retry-After com um 429 e limitam por domínio de destino; aqui o backoff da fila é o único controle de ritmo. Devoluções, descadastramentos e reputação do remetente também não são simulados.

## Coisas para experimentar

- Defina o máximo de novas tentativas como 5 (31 segundos de espera) e execute o corte de limite de novo. É tempo suficiente para um corte de 40 segundos?
- Mantenha 10 novas tentativas, mas remova a Dead-letter Queue, e compare os resultados dos dois designs.
- Aumente os Mail senders para 8 instâncias e execute a sobreposição de novo. Observe se o p95 cai, ou se agora é o limite do provedor que o segura.
