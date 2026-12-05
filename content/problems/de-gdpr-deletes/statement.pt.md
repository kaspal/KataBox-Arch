# Exclusões pelo direito ao apagamento

## O produto

O seu app guarda dados dos usuários em três lugares: uma tabela Apache Iceberg no data lake (todo evento que eles já geraram), um warehouse Snowflake (as tabelas que os analistas consultam) e uma tabela DynamoDB (o perfil deles). A lei de privacidade dá a cada usuário o direito de ter esses dados apagados. A lei permite até um mês; a sua empresa promete 24 horas, e precisa cumprir essa promessa em todas as requisições, não na média.

Um usuário clica em "Excluir meus dados". O App Server publica uma requisição de exclusão em uma fila e responde na hora. Um Worker pega a requisição, procura onde estão os dados do usuário e os exclui de cada armazenamento, um de cada vez: a tabela do lago, o warehouse e o armazenamento NoSQL. Uma requisição só está concluída quando o último armazenamento a excluiu.

**O tempo está em escala reduzida.** Um teste dura um ou dois minutos, então o prazo de 24 horas é representado aqui como **30 segundos** desde o clique até o último armazenamento terminar. A regra que vale é a mesma em qualquer escala: quando as exclusões chegam mais rápido do que você as termina, a fila acumulada cresce e, quando ela fica mais velha que o prazo, toda requisição atrás dela atrasa.

## O que você precisa cumprir

| Objetivo | Meta |
| --- | --- |
| Tráfego de pico | 20 requisições de exclusão/s |
| Prazo | toda requisição concluída em até 30 s (p99), do clique até o último armazenamento excluí-la |
| Disponibilidade | 99,9% ou mais |
| Erros | 0,1% ou menos |
| Requisições perdidas | nenhuma |
| Orçamento | US$ 6.500 por mês |

## O tráfego

- **Excluir meus dados** (100%). O cliente web chama os seus App Servers, que publicam em uma fila. Um Worker consome a requisição e faz três escritas, uma depois da outra: em uma Tabela lakehouse, em um Data warehouse e em um Armazenamento NoSQL. Cada requisição é medida até a terceira escrita terminar.

O que cada passo custa aqui:
- O Worker gasta o tempo de serviço padrão de 100 ms encontrando os registros do usuário, e segura a vaga enquanto espera cada escrita.
- Uma escrita na Tabela lakehouse leva cerca de 50 ms. Uma Tabela lakehouse aceita mil escritas ao mesmo tempo, então as escritas nunca esperam espaço ali.
- Uma escrita no Data warehouse (um DELETE por linha) leva cerca de 300 ms, e um Data warehouse roda "Concorrência por instância" consultas ao mesmo tempo em cada instância (8 por padrão). O Snowflake cobra uma instância pelo tempo em que ela está rodando, e um warehouse que nunca tem 60 s de descanso nunca é suspenso.
- Uma escrita no DynamoDB leva alguns milissegundos.

Quando um passo do Worker falha, a fila tenta a requisição de novo depois de 1, 2, 4, 8, 16 e depois 32 segundos, até o "Máximo de novas tentativas" dela (3 por padrão). Uma requisição que falha em todas as novas tentativas vai para uma Fila de mensagens mortas, se houver uma conectada à fila; senão, ela se perde. Uma exclusão perdida é uma promessa quebrada: os dados desse usuário ficam.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego descrito acima, no pico, por um minuto.

Há mais dois testes ocultos, dos quais você vê só o nome: **Uma notícia sobre privacidade viraliza** e **As reescritas da tabela do lago ficam lentas**. O seu design precisa passar nos três.
