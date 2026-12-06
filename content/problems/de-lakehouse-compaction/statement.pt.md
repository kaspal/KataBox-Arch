# Consultas interativas em uma tabela de lake com streaming

## O produto

Os analistas do seu produto exploram o comportamento dos usuários em notebooks SQL: escrevem uma consulta sobre os eventos de hoje, olham a resposta e escrevem a próxima. Eles só mantêm o ritmo se uma resposta voltar em poucos segundos. Os eventos chegam até eles por um pipeline de streaming: coletores enviam lotes de eventos do produto à sua API, um processador de stream os grava em uma tabela de lake a cada poucos segundos, e um SQL warehouse lê essa tabela no lugar. Gravar a cada poucos segundos mantém os dados frescos, mas deixa a tabela cheia de arquivos pequenos, e uma consulta precisa abrir cada arquivo que lê.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 10 requisições/s |
| Latência p95 | 8.000 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 1% ou menos |
| Eventos perdidos | 0 |
| Orçamento | US$ 71.700 por mês |

O p95 é calculado sobre todas as requisições. A maioria das requisições são consultas, então na prática ele é a espera dos analistas.

## O tráfego

- **Enviar um lote de eventos do produto** (16%). Um lote de cerca de 128 KB pode passar por um load balancer e chega aos seus App Servers, que o publicam em um stream. Um processador de stream o consome e o grava na tabela de lake. A sua latência é medida até a escrita terminar.
- **Rodar uma consulta interativa sobre hoje** (83,5%). Um App Server envia a consulta ao warehouse, que lê a tabela de lake. A tabela guarda 30 dias de eventos, cerca de 250 MB por dia nas colunas que uma consulta lê, então cerca de 7,5 GB no total. Uma consulta filtra por hoje: um dia dos 30. Uma consulta em cinco repete exatamente uma anterior.
- **Rodar uma consulta interativa sobre um dia de promoção** (0,5%). O mesmo tipo de consulta, olhando para o último dia de promoção: esse dia tem 2,5 GB de eventos, dez vezes um dia normal, e a tabela cerca de 9,75 GB.

O processador de stream confirma um arquivo a cada poucos segundos para cada uma das suas tarefas de escrita, então os dados novos caem em arquivos de cerca de 500 KB. Em um dia de promoção, o pipeline roda dez vezes mais tarefas de escrita para dar conta, então os arquivos continuam com cerca de 500 KB e há dez vezes mais deles. Abrir um arquivo no object storage leva cerca de 20 ms, e uma consulta abre até 8 arquivos ao mesmo tempo. Os outros custos de uma consulta são o overhead por consulta do warehouse e os dados que ela lê na sua taxa de varredura. As instâncias de um warehouse dividem a sua taxa de varredura entre as consultas rodando ao mesmo tempo.

Os notebooks esperam até 60 s por uma resposta: coloque o timeout do Client em 60.000 ms.

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Outros dois testes são ocultos, e você vê apenas os nomes: **Um dia de promoção: dez vezes mais eventos, e os analistas olham para hoje** e **Revisão de fim de mês: quatro vezes mais consultas**. O seu design precisa passar nos três.
