# Uma plataforma de dados, duas jurisdições

## O produto

Você cuida da plataforma de dados de um app de fitness com usuários nos Estados Unidos e na União Europeia. Cada toque no app envia um evento aos seus coletores. Os eventos vão para um stream, um processador de streams verifica o registro de consentimento de cada usuário e grava o evento em uma tabela do lake, e analistas nos EUA acompanham um painel global feito a partir de agregados.

Os contratos dos seus usuários da UE dizem onde os dados deles podem ser guardados: **os eventos brutos de um usuário da UE, e o registro de consentimento dele, devem ser armazenados somente em regiões da UE**, e isso vale também em um dia ruim, quando algo faz failover. O jurídico liberou os agregados (contagens por país e dia, sem nenhum usuário neles) para serem armazenados nos EUA. Os dados dos usuários dos EUA não têm essa regra.

## O que você precisa cumprir

| Objetivo | Meta |
| --- | --- |
| Tráfego de pico | 1.000 requisições/s: 995 eventos e 5 cargas do painel |
| Latência p95 (um evento: do envio até estar no lake) | 5 s ou menos |
| Disponibilidade | 99% ou mais |
| Erros | 1% ou menos |
| Eventos perdidos | nenhum |
| Dados da UE armazenados fora da UE | nunca (0 violações de residência) |
| Orçamento | US$ 21.500 por mês |

## O tráfego

- **O app de um usuário dos EUA envia um evento** (59,5%).
- **O app de um usuário da UE envia um evento** (40%). Os dados dele devem ficar em regiões da UE.
- **Um analista abre o painel global** (0,5%).

Os dois tipos de evento seguem o mesmo caminho. A requisição pode passar por um card DNS e um Load Balancer e chega aos seus coletores (App Servers), que publicam o evento (cerca de 2 KB) em um stream e respondem. Um Stream Processor o consome, lê o registro de consentimento do usuário em um NoSQL Store e grava o evento em uma Lakehouse Table. A latência de um evento vai até ele estar no lake.

Uma carga do painel chega a um App Server que consulta um Data Warehouse com os agregados; cada carga varre cerca de 1 GB, e cerca de 30% repetem uma consulta recente. As instâncias de um warehouse dividem a taxa de varredura entre as consultas que rodam ao mesmo tempo. O job que gera os agregados a cada hora não faz parte dos testes.

## Regiões e residência

Desenhe uma moldura de região para cada região de nuvem que você usar, e dê à região uma **Tag de residência** no inspetor dela: `eu` para uma região da UE, `us` para uma dos EUA. Cada vez que um stream, um NoSQL Store, uma tabela do lake ou um warehouse armazena ou serve o evento de um usuário da UE, o teste verifica a região em que ele está: fora de uma região com a tag `eu`, isso é uma violação de residência. Um card fora de qualquer região conta como fora. App Servers e Stream Processors só repassam o evento e não são verificados.

Nada roteia um evento pelo lugar onde o usuário dele mora: um card DNS manda os apps para as regiões atrás dele, sejam usuários dos EUA ou da UE, e um card ligado a vários outros alterna entre eles. O seu design precisa garantir que, onde quer que um evento caia, tudo o que o guarda esteja na UE.

Uma chamada de uma região para outra leva cerca de 70 ms em cada sentido no simulador.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Mais dois testes estão ocultos, e você vê apenas os nomes deles: **A região do primário da tabela de consentimentos é perdida** e **Um dia de auditoria só com a UE: o primário da tabela de consentimentos falha**. No teste de auditoria, todo evento vem de um usuário da UE, com a mesma taxa total. Cada teste oculto dura 3 minutos e permite 8% de erros e 92% de disponibilidade enquanto as coisas fazem failover, mas nenhuma violação de residência e nenhum evento perdido. O seu design precisa passar nos três.
