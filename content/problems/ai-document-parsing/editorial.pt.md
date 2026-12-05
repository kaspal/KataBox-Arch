# Solução comentada

## Para onde vai a carga

Seis documentos por segundo é tráfego leve; o que leva tempo é o trabalho por documento. Um Worker lê o arquivo (cerca de 50 ms), espera o serviço de OCR (cerca de 1,5 s na mediana) e depois espera o modelo: cerca de 1,1 s até o primeiro token, cerca de 0,3 s para ler 1.500 tokens e cerca de 1,5 s para escrever 150 tokens a 100 tokens por segundo. São cerca de 4,5 s por documento, então cerca de 6 × 4,5 ≈ 27 documentos estão em um Worker a qualquer momento. A conta do modelo está longe do limite: 6 × 1.650 × 60 ≈ 600.000 tokens por minuto de 2.000.000.

A parte difícil são as falhas, e há dois tipos. Uma queda do OCR é temporária: o mesmo documento passa assim que o serviço volta. Um arquivo danificado é permanente: falha em toda tentativa. A Queue não consegue distingui-los, então uma única configuração, o "Máximo de novas tentativas", tem que servir para os dois.

A Queue espera 1, 2, 4, 8, 16 e depois 32 segundos entre tentativas. Depois de n novas tentativas, um documento esperou:

| Novas tentativas | Espera total |
| --- | --- |
| 3 | 7 s |
| 4 | 15 s |
| 5 | 31 s |
| 6 | 63 s |
| 8 | 127 s |

Para atravessar uma queda de 30 segundos, as esperas precisam somar mais de 30 segundos. Mas um documento danificado passa todo esse tempo falhando, e até a última tentativa ele não está concluído: conta como documento atrasado.

## O design de referência

Um cliente Web envia para um App Server Go (2 instâncias), que guarda o arquivo no Amazon S3 e publica o documento em uma Queue Amazon SQS com o "Máximo de novas tentativas" em 6, conectada a uma Dead-Letter Queue. Dois Workers Celery com Concorrência por instância de 32 a consomem; cada um lê o arquivo do S3, chama o serviço de OCR e um cartão Claude API, e salva os campos em um banco de dados de sinistros PostgreSQL.

Custa cerca de US$ 76.183 por mês, 76% do orçamento: US$ 75.545 de tokens, US$ 260 para o PostgreSQL, US$ 140 cada para o App Server e os Workers, US$ 80 para o S3 e US$ 18 para o SQS. Um dia normal tem p95 de cerca de 7,5 s do envio até os campos salvos, sem erros. Os Workers ficam cerca de 44% ocupados.

Cada prop alterada em relação ao padrão tem um motivo:
- **Dead-Letter Queue conectada à Queue.** Um documento danificado que falha na última tentativa fica guardado ali para a equipe de sinistros, não é descartado.
- **Máximo de novas tentativas: 6.** 63 segundos de espera, cerca do dobro da queda. Com 5 (31 s) a referência passa na queda por pouco, com um segundo de sobra; com 4 (15 s), documentos legíveis esgotam as tentativas enquanto o serviço de OCR está fora do ar e caem na Dead-Letter Queue, e o teste falha por causa deles. No outro extremo, 8 novas tentativas (127 s) mantêm cada documento danificado falhando por mais de dois minutos, e o teste de arquivos danificados chega a um p95 de cerca de 53,4 s.
- **Concorrência por instância: 32.** O padrão de 8 dá 16 slots para cerca de 27 documentos em andamento: a Queue cresce durante toda a execução e um dia normal chega a um p95 de cerca de 62,5 s. Um slot passa a maior parte do tempo esperando o OCR e o modelo, então mais slots por instância não custam nada a mais.

"O scanner de um parceiro envia arquivos danificados" roda por três minutos com cerca de um documento em cada dez danificado. Cada documento danificado falha no Worker em cerca de 100 ms, antes de qualquer chamada de OCR ou ao modelo, então as novas tentativas quase não custam nada aos Workers. Depois da sexta nova tentativa, cerca de 63 segundos após o envio, ele vai para a Dead-Letter Queue. Cerca de 90 a 95 documentos danificados terminam ali, abaixo da tolerância do teste de 160 (ele permite os danificados, já que é ali que eles devem ficar). Os documentos legíveis não são atrasados: o p95 fica em cerca de 7,8 s, e nada se perde.

"O serviço de OCR fica fora do ar por 30 s" faz toda chamada de OCR falhar dos 20 aos 50 segundos (cada uma depois de um timeout de conexão de 1 segundo). Os Workers ficam cerca de 53% ocupados, com as chamadas que falham e as novas tentativas. Todo documento legível que falha ainda está dentro dos seus 63 segundos de novas tentativas quando o serviço volta, e passa nesse momento. Esse teste permite um p95 de 75 s, porque durante uma queda os documentos precisam esperar; a referência tem cerca de 44,7 s, sem erros, nada perdido e nada na Dead-Letter Queue.

Para o desafio de custo não há meta: a busca não encontrou nada mais barato que a referência por uma margem útil (a melhor prova custou 100% dela). Os tokens são 99% da conta.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é o mesmo pipeline com os padrões da Queue: 3 novas tentativas e nenhuma Dead-Letter Queue. Custa os mesmos US$ 76.183 e passa em um dia normal exatamente como a referência.

Os arquivos danificados a quebram. Cada um falha, espera 1, 2 e 4 segundos, falha na terceira nova tentativa e não tem para onde ir, então é descartado. Cerca de 106 documentos se perdem em três minutos, e não resta nada que diga à equipe de sinistros quais sinistros estão sem um documento. A queda do OCR também a quebra, por um segundo motivo: 7 segundos de novas tentativas são bem menos que 30 segundos de queda, e cerca de 109 documentos legíveis se perdem.

Corrigir só uma metade também não funciona:
- **Uma Dead-Letter Queue com 3 novas tentativas** passa nos arquivos danificados, mas na queda os documentos legíveis esgotam as tentativas e vão para a Dead-Letter Queue: sinistros que ninguém processou.
- **20 novas tentativas e nenhuma Dead-Letter Queue** sobrevivem à queda, mas um documento danificado agora falha por minutos antes de finalmente ser descartado. O teste de arquivos danificados chega a um p95 de mais de um minuto, contra 30 s.

A lição é esta: novas tentativas servem para falhas que passam, e uma dead-letter queue serve para as que não passam. Dimensione as novas tentativas a partir do backoff para durar mais que as quedas que você espera, não mais que isso, e dê a toda mensagem um lugar para ir depois da última tentativa, onde uma pessoa possa vê-la.

## O que o simulador deixa de fora

Um arquivo danificado falha no Worker assim que é aberto; um real poderia passar parcialmente pelo OCR (e ser cobrado por isso) antes de falhar. Filas reais costumam contar entregas em vez de novas tentativas (o `maxReceiveCount` do SQS), e o backoff delas é definido pelo timeout de visibilidade em vez de uma duplicação fixa. Um pipeline real também distinguiria as duas falhas: um arquivo que não pode ser aberto não precisa de nova tentativa nenhuma e pode ir direto para a Dead-Letter Queue, enquanto um timeout do OCR recebe o backoff completo. Ninguém lê a Dead-Letter Queue aqui; na prática, configure alertas sobre ela e dê à equipe de sinistros um jeito de reprocessar um documento depois de corrigido. Os preços de OCR não são simulados, e a qualidade da extração não é medida de forma alguma.

## Coisas para testar

- Defina o "Máximo de novas tentativas" em 4 e execute a queda do OCR. Depois tente 5, e compare a espera total com a queda.
- Defina o "Máximo de novas tentativas" em 8 e execute os arquivos danificados. Descubra quanto tempo um documento danificado agora passa falhando.
- Remova a Dead-Letter Queue e conte os documentos perdidos em cada teste oculto.
