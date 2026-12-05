# Importação de arquivos de parceiros

## O produto

A sua empresa recebe dados de centenas de parceiros. O servidor de cada parceiro envia arquivos para a sua Upload API: tabelas de preços, pedidos, contagens de estoque. A API guarda o arquivo no armazenamento de objetos, adiciona uma mensagem para ele em uma fila e responde na hora. Workers pegam as mensagens, leem o arquivo de volta do armazenamento de objetos, interpretam-no e carregam as linhas no PostgreSQL. Os parceiros também acompanham as importações: uma página de status lê o PostgreSQL. Um arquivo que nunca é carregado são pedidos de um parceiro que nunca são enviados, e ninguém percebe até o parceiro ligar.

## O que você precisa cumprir

| Objetivo | Meta |
| --- | --- |
| Tráfego de pico | 50 requisições/s |
| Latência p95 | 30 s ou menos, do upload até as linhas estarem no PostgreSQL |
| Disponibilidade | 99,9% ou mais |
| Erros | 0,1% ou menos |
| Arquivos perdidos | nenhum |
| Arquivos na fila de mensagens mortas | nenhum |
| Orçamento | US$ 4.200 por mês |

## O tráfego

- **Enviar um arquivo** (78%). O servidor do parceiro chama os seus App Servers, que escrevem o arquivo (256 KB) no armazenamento de objetos e publicam uma mensagem em uma fila. Um Worker a consome, lê o arquivo do armazenamento de objetos e escreve as linhas no PostgreSQL. O p95 é medido até essa escrita terminar. Interpretar um arquivo normal leva o tempo de serviço padrão do Worker, 100 ms.
- **Enviar um arquivo gigante** (2%). O mesmo caminho, mas o arquivo dá 25 vezes o trabalho em cada passo depois da fila: interpretar, ler de volta e escrever as linhas.
- **Consultar o status de uma importação** (20%). O servidor do parceiro chama os seus App Servers, que leem a linha da importação no PostgreSQL.

Quando um passo do Worker falha, a fila tenta a mensagem de novo depois de 1, 2, 4, 8, 16 e depois 32 segundos, até o "Máximo de novas tentativas" dela (3 por padrão: 7 segundos de espera no total). Uma mensagem que falha em todas as novas tentativas vai para uma Fila de mensagens mortas, se houver uma conectada à fila; senão, ela se perde. Um arquivo em uma Fila de mensagens mortas é guardado, não carregado: alguém precisa reenviá-lo à mão. O avaliador conta os dois: nenhum arquivo pode se perder, e nenhum pode acabar na Fila de mensagens mortas. Busque novas tentativas que durem mais que uma falha por conta própria, para que a Fila de mensagens mortas fique vazia.

Um cartão PostgreSQL conectado com Replicar a um segundo mantém uma cópia. Se o primário morre, a réplica continua servindo leituras, e é promovida para aceitar escritas depois do "Tempo de failover" do primário (30 s por padrão). Um PostgreSQL sozinho que morre leva todas as leituras e escritas com ele.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego descrito acima, no pico.

Há mais dois testes ocultos, dos quais você vê só o nome: **Um parceiro envia um mês de arquivos gigantes** e **O primário do banco de dados morre**. O seu design precisa passar nos três.
