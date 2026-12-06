# Eventos de faturamento, exatamente uma vez

## O produto

Você cuida do pipeline de faturamento de uma empresa de software que cobra por uso. Cada coisa faturável que um cliente faz (uma chamada de API além do plano gratuito, um gigabyte armazenado, um assento adicionado) vira um evento de faturamento. Os serviços que os produzem enviam cada evento a um serviço de ingestão em Go, que o grava em um stream Kafka. Um processador de streams lê o stream, enriquece cada evento (tabela de preços, moeda, conta do cliente) e o grava como uma linha no livro-razão de faturamento, uma tabela em um data warehouse. No fim do mês as faturas são somadas a partir dessa tabela.

O financeiro tem uma regra acima de todas as outras: **cada evento está no livro-razão exatamente uma vez**. Uma linha faltando é receita perdida; uma linha repetida é um cliente cobrado duas vezes, e um chamado de suporte, e um reembolso. Então o pipeline não pode perder nada nem duplicar nada, mesmo quando o processador de streams cai e reinicia. As faturas não são urgentes, mas o painel de receita ao vivo do financeiro lê o livro-razão, então um evento deve chegar a ele em até 30 s.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 40 eventos/s |
| Tempo p95 do evento até o livro-razão | 30 s ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 0,1% ou menos |
| Eventos perdidos | nenhum |
| Linhas duplicadas no livro-razão | nenhuma |
| Orçamento | US$ 4.900 por mês |

## O tráfego

- **Registrar um evento de faturamento** (100%). O evento pode passar por um load balancer, chega aos seus App Servers, entra em um Stream, é processado por um Stream Processor e é gravado em um Data Warehouse. Ele é medido até estar no warehouse. Cada evento tem o seu próprio id (10.000.000 deles em jogo).

Como os cartões se comportam aqui:

- O processador de streams não usa janelas (mantenha a **Janela** em `none`): cada evento é enriquecido e gravado sozinho. Um slot do processador espera a sua gravação terminar, então o processador precisa de tantos slots (**Concorrência por instância** × **Instâncias**) quantas gravações houver em andamento, e um Stream entrega um evento por partição de cada vez, então as suas **Partições** limitam os slots que podem trabalhar.
- Uma gravação em um nó do Data Warehouse leva cerca de 300 ms, e cada nó aceita 8 gravações ao mesmo tempo (os padrões).
- Um Stream Processor salva o seu progresso a cada **Intervalo de checkpoint**. Quando ele cai, reinicia do último checkpoint e processa de novo tudo desde então, e essas linhas chegam ao livro-razão uma segunda vez, a menos que o warehouse tenha **Escritas idempotentes (dedup)** ligado (uma gravação com o id do evento como chave: gravar o mesmo evento de novo não muda nada).
- Quando os produtores fazem novas tentativas, eles enviam os mesmos eventos de novo. O simulador não acompanha os ids dos eventos, então trata cada evento reenviado como um evento novo: uma tempestade de novas tentativas é mais carga, não mais duplicatas. Aqui as duplicatas vêm só das repetições do processador de streams.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Mais dois testes são ocultos, e você só vê os nomes deles: **O processador de streams cai** e **Uma tempestade de novas tentativas: 3 vezes os eventos por 30 s, e o processador cai no meio**. O seu design precisa passar nos três.
