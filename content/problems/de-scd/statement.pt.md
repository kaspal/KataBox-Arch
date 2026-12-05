# Dimensões de mudança lenta

## O produto

Você cuida do data warehouse de um varejista por assinatura com 5 milhões de clientes. Os clientes mudam: mudam de endereço, fazem upgrade do plano, passam para outra região de vendas. O warehouse mantém a dimensão de clientes com o seu histórico (uma dimensão de mudança lenta "tipo 2"): cada mudança fecha a versão atual do cliente e abre uma nova, com o momento em que passou a valer. Cada pedido é então contado na versão que era a atual quando ele foi feito, então a receita do mês passado por região não muda quando um cliente se muda hoje.

Hoje um job recarrega a tabela inteira de clientes no warehouse toda noite. A dimensão tem até um dia de atraso, e um cliente que mudou duas vezes em um dia mostra só a última mudança. O novo pipeline precisa capturar cada mudança assim que ela é confirmada. A Customer API grava no PostgreSQL; o PostgreSQL publica cada mudança confirmada (change data capture) em um stream Kafka; um processador de streams (Apache Flink) mescla cada mudança na dimensão no Amazon Redshift.

Duas regras vêm dos analistas. Uma mudança precisa estar na dimensão em até 30 s, porque os dashboards de suporte e de fraude a leem. E cada mudança precisa abrir exatamente uma versão: uma mudança mesclada duas vezes deixa o cliente com duas versões "atuais", e todo pedido desse cliente passa a ser contado duas vezes.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 20 mudanças de cliente/s |
| Tempo p95 do commit até a dimensão | 30 s ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 0,1% ou menos |
| Mudanças perdidas | nenhuma |
| Mudanças mescladas duas vezes | nenhuma |
| Orçamento | US$ 4.400 por mês |

## O tráfego

- **Alterar um cliente** (100%). A edição pode passar por um load balancer, chega aos seus App Servers e é gravada no SQL Database. A resposta da edição sai no commit; depois o banco de dados publica a mudança na sua ligação de CDC (uma ligação Publicar do banco de dados até um Stream), um Stream Processor a mescla, e ela é medida até estar no Data Warehouse. As mudanças de um mesmo cliente mantêm a ordem. Há 5.000.000 de clientes.

Como os cards se comportam aqui:

- **Janela** `none` mescla cada mudança sozinha, assim que ela chega. Com `tumbling`, o processador junta mudanças durante uma **Duração da janela** e as mescla todas juntas quando a janela fecha, mais o **Atraso do watermark** (5 s por padrão): um lote.
- Uma mesclagem em um nó Amazon Redshift leva cerca de 300 ms, e cada nó aceita 8 ao mesmo tempo (os padrões). Um slot do processador espera sua mesclagem terminar, então o processador precisa de tantos slots (**Concorrência por instância** × **Instâncias**) quanto mesclagens em andamento, e um Stream entrega uma mudança por partição de cada vez, então suas **Partições** limitam os slots que podem trabalhar. Uma instância de Stream Processor tem 4 slots; mais que isso é cobrado como uma máquina maior, proporcionalmente.
- Um Stream Processor salva seu progresso a cada **Intervalo de checkpoint** (60 s por padrão). Quando ele cai, reinicia a partir do último checkpoint e mescla de novo todas as mudanças desde então, a menos que o warehouse tenha **Escritas idempotentes (dedup)** ligado: uma mesclagem com a posição da mudança no log do banco de dados como chave, de modo que mesclar a mesma mudança de novo não muda nada.

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Mais dois testes são ocultos, e você vê só os nomes: **Vendas importa uma lista do CRM: 5 vezes as mudanças por 30 s** e **O job de mesclagem cai e reinicia**. Seu design precisa passar nos três.
