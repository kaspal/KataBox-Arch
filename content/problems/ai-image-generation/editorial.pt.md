# Solução comentada

## Para onde vai a carga

Uma imagem tem cerca de 400 tokens. Com B dos 64 slots de uma GPU ocupados, cada imagem é escrita a 80 × (1 − 0,5 × B ÷ 64) tokens por segundo, então uma GPU cheia escreve 64 × 40 = 2.560 tokens por segundo: 6,4 imagens por segundo, cada uma levando cerca de 10 s. Duas GPUs produzem no máximo cerca de 12,8 imagens por segundo.

Uma noite normal tem 8 imagens por segundo, cerca de 3.200 tokens por segundo: as duas GPUs ficam cerca de 37% ocupadas, e nada espera. A corrida do plano gratuito tem 4 imagens pagas e 20 gratuitas por segundo, 24 no total, quase o dobro do que as GPUs conseguem produzir. Chegam cerca de 11 jobs por segundo a mais do que saem, então uma fila acumulada cresce durante todo o teste. Nada pode fazê-la sumir a não ser comprar GPUs: ela precisa esperar em algum lugar. O design decide quem espera.

## O design de referência

O cliente Web envia prompts a um cartão App Server Go (2 instâncias), que publica cada job em uma Queue RabbitMQ com "Ao vivo antes do volume (prioridade)" ligado. Workers Celery (2 instâncias, Concorrência por instância 64) pegam os jobs e chamam um cartão NVIDIA Triton com 2 Instâncias (2 GPUs), Slots de lote por GPU em 64 e Tipo de modelo "Chat (geração de texto)". Custa cerca de US$ 1.818 por mês: US$ 1.468 para as 2 GPUs, US$ 140 para os App Servers, US$ 140 para os Workers e US$ 70 para a Queue.

Em uma noite normal as GPUs ficam cerca de 37% ocupadas e o p95 pago fica em cerca de 7,4 s. Na corrida, as GPUs rodam cheias (cerca de 97% ocupadas) e a fila acumulada de jobs gratuitos cresce na Queue. Cada job pago é entregue antes de todos os jobs gratuitos, então ele espera só o próximo slot se liberar, uma fração de segundo, e depois leva cerca de 10 s em um lote cheio. O p95 pago fica em cerca de 10,7 s, 54% do limite. Na promoção, 8 imagens pagas e 4 gratuitas por segundo mantêm as GPUs quase cheias, e o p95 pago fica em cerca de 9,5 s.

Por que cada prop mudou:
- **"Ao vivo antes do volume (prioridade)" na Queue.** Esta é a lição: os jobs pagos passam na frente de todos os jobs gratuitos, por maior que seja a fila acumulada gratuita.
- **Concorrência por instância 64 nos Workers.** Um Worker mantém seu slot durante toda a chamada ao modelo, então os Workers decidem quantos jobs estão nas GPUs. 2 × 64 = 128 slots de Worker correspondem a 2 × 64 = 128 slots de GPU: as GPUs ficam cheias, e todo job excedente espera na Queue, onde a prioridade se aplica.
- **Tipo de modelo "Chat (geração de texto)" no cartão Triton.** O modo padrão do cartão, Classificador, escreve um token por requisição; o modelo de imagem escreve 400.

Outros tamanhos trocam uma coisa por outra:
- **Menos slots de Worker que slots de GPU** deixa os lotes mais leves e cada imagem mais rápida. Com 32 por instância (64 jobs nas GPUs), o p95 pago na corrida cai para cerca de 7,4 s, mas as GPUs produzem no máximo cerca de 9,6 imagens por segundo em vez de 12,8, então a fila acumulada gratuita esvazia mais devagar. Com o padrão de 8 por instância (16 jobs nas GPUs), as GPUs produzem cerca de 3 imagens por segundo e até uma noite normal falha, com p95 pago de cerca de 23,7 s.
- **Mais slots de Worker que slots de GPU** quebra a prioridade. Com 128 por instância, 128 jobs excedentes esperam no próprio cartão de GPU, em ordem de chegada, e a maioria deles é gratuita. O p95 pago na corrida fica em cerca de 20,6 s, acima do limite.
- **Uma GPU** passa na noite normal e na corrida (os usuários gratuitos esperam mais), mas falha na promoção: 8 imagens pagas por segundo são mais que 6,4, e o p95 pago fica em cerca de 34,5 s. A promoção existe para que um design não consiga passar deixando os usuários gratuitos esperando para sempre.

O desafio de custo não encontrou nenhum design abaixo de 80% do custo da referência que passe (o melhor custou 90%): duas GPUs são a maior parte da conta, e uma não basta.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é o mesmo design com o padrão da Queue: jobs em ordem de chegada. Custa os mesmos US$ 1.818 e passa em "Uma noite normal" com o mesmo p95 de cerca de 7,4 s, porque em uma noite normal nada espera. Também passa na promoção (cerca de 9,5 s): 12 imagens por segundo ainda cabem.

Na corrida, todo job pago entra no fim da mesma fila que os jobs gratuitos. A fila cresce cerca de 11 jobs por segundo, então um job pago que chega depois de um minuto espera atrás de várias centenas de gratuitos. O p95 pago fica em cerca de 56,6 s, quase três vezes o limite. Adicionar GPUs não resolve dentro do orçamento: com 3 GPUs (cerca de US$ 2.622 por mês, acima do orçamento) a fila ainda cresce e o p95 pago fica em cerca de 31,9 s; 4 GPUs passam na corrida (cerca de 9,2 s) a cerca de US$ 3.426 por mês.

A lição é esta: quando a demanda é maior do que as GPUs conseguem produzir, alguém espera, e você escolhe quem. Uma fila com prioridade na frente das GPUs deixa os usuários que pagam furarem a fila, e só funciona se a fila estiver na Queue: dê aos Workers tantos slots quanto as GPUs têm, não mais.

## O que o simulador deixa de fora

A qualidade da imagem e os detalhes de um modelo de difusão não são simulados: uma imagem é um número fixo de tokens de saída, escritos na velocidade do cartão, desacelerados por um lote cheio em linha reta (uma escolha de modelagem). Os jobs gratuitos são medidos pela resposta ao envio, então o avaliador não vê quanto tempo um usuário gratuito espera; o teste da promoção impede que as GPUs sejam poucas demais. Uma fila com prioridade real pode deixar o trabalho em volume sem atendimento para sempre sob uma enxurrada de pagos; aqui isso só apareceria como fila acumulada. A memória da GPU não é simulada: o limite de 64 imagens por GPU vem do enunciado. Os preços são os valores didáticos do registro.

## Coisas para testar

- Desligue a prioridade da Queue na referência e execute a corrida. Veja o p95 pago subir conforme a fila cresce.
- Defina a Concorrência por instância dos Workers em 128 com a prioridade ligada. Onde os jobs excedentes esperam?
- Defina-a em 32 e compare o p95 pago na corrida com o da referência. Do que você abriu mão para isso?
