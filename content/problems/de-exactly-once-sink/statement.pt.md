# Destino de streaming exatamente uma vez

## O produto

Você cuida do pipeline de ganhos dos motoristas de uma empresa de transporte por aplicativo. Quando uma corrida termina, o serviço de corridas grava um evento "corrida finalizada" em um stream Kafka. Um processador de streams (Apache Flink) calcula os ganhos do motorista pela corrida (tarifa, taxas, gorjeta, bônus) e os grava em dois lugares:

- a tabela de **saldos dos motoristas** no PostgreSQL: o total acumulado que cada motorista vê no app, e o valor que o pagamento semanal envia para o banco dele. O processador soma os ganhos da corrida ao saldo do motorista;
- o **livro-razão de ganhos**, uma tabela Apache Iceberg no lake, particionada por dia: uma linha por corrida, lida pelo financeiro e pelos relatórios fiscais.

O processador é reiniciado de vez em quando: uma falha, um deploy, um nó perdido. Todo reinício volta ao último checkpoint e processa de novo as corridas desde então. A regra do financeiro é que uma corrida conta exatamente uma vez, nos dois lugares: uma corrida somada duas vezes a um saldo é dinheiro pago a um motorista que a empresa nunca ganhou, e o saldo deixa de bater com o livro-razão.

A equipe do livro-razão já deixou o livro-razão seguro: suas escritas têm o id da corrida como chave. Seu trabalho é o pipeline inteiro.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 200 corridas finalizadas/s |
| Tempo p95 do fim da corrida até as duas escritas | 30 s ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 0,1% ou menos |
| Corridas perdidas | nenhuma |
| Corridas contadas duas vezes (em qualquer destino) | nenhuma |
| Orçamento | US$ 2.000 por mês |

## O tráfego

- **Registrar uma corrida finalizada** (100%). O evento pode passar por um load balancer, chega aos seus App Servers, entra em um Stream e é processado por um Stream Processor, que grava o SQL Database (o saldo) e depois a Lakehouse Table (o livro-razão). Ele é medido até as duas escritas terminarem. Há 2.000.000 de motoristas.

Como os cards se comportam aqui:

- O processador não faz janelas (mantenha a **Janela** em `none`). Um slot do processador espera suas duas escritas, cerca de 60 ms por corrida no total, então um slot processa cerca de 15 corridas por segundo. O processador precisa de slots suficientes (**Concorrência por instância** × **Instâncias**), e um Stream entrega um evento por partição de cada vez, então suas **Partições** limitam os slots que podem trabalhar. Uma instância de Stream Processor tem 4 slots; mais que isso é cobrado como uma máquina maior, proporcionalmente.
- Um Stream Processor salva seu progresso a cada **Intervalo de checkpoint** (60 s por padrão). Quando ele é derrubado, reinicia a partir do último checkpoint e processa de novo todas as corridas desde então, e os resultados delas chegam aos destinos uma segunda vez. Um registro só está seguro se **todos** os armazenamentos de dados que o processador grava tiverem **Escritas idempotentes (dedup)** ligado: para o saldo, a atualização é aplicada junto com o id da corrida de onde veio, e um id de corrida já aplicado não muda nada.
- Quando um consumidor morre, o Stream espera o seu **Timeout de sessão** (45 s por padrão) antes de passar as partições desse consumidor para outro. As corridas nessas partições esperam até lá.
- As configurações do livro-razão (Particionamento `day`, Dados armazenados 2 TB, dedup ligado) já estão decididas.

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Uma noite normal**: o tráfego acima, no pico.

Mais dois testes são ocultos, e você vê só os nomes: **O processador de ganhos cai** e **Sexta à noite: o dobro de corridas, e o processador cai duas vezes**. Seu design precisa passar nos três.
