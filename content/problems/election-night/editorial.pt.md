# Solução comentada

## Para onde vai a carga

A 500 rps, quase toda requisição é uma atualização, e cada uma que o Results service responde custa cerca de 80 ms a ele. São cerca de 40 slots de App Server ocupados a noite toda: tranquilo para 2 instâncias com 128 slots. Quando as urnas fecham, o tráfego salta para 40 vezes o pico, 20.000 rps, durante um minuto inteiro. Montadas uma a uma, isso dá cerca de 1.600 slots: 25 instâncias sem margem nenhuma.

Mas a maioria dessas atualizações pede as mesmas páginas. A página nacional e os estados grandes recebem a maior parte delas, e cada uma muda no máximo algumas vezes por segundo. Montar a página nacional centenas de vezes por segundo, quando cada cópia pode ter até 5 segundos, é trabalho desperdiçado. Uma cópia da página pronta, guardada na borda por 5 segundos, significa que o serviço monta cada página no máximo uma vez a cada 5 segundos, por mais gente que a atualize.

## O design de referência

Uma CDN CloudFront com TTL de 5 s e "Agrupar misses (proteção contra stampede)" ativado fica na frente de um AWS ALB e do Results service: 2 instâncias Go com Tempo de serviço de 80 ms, o tempo que o enunciado dá para montar uma página. O serviço lê as contagens do PostgreSQL. Os envios dos condados vão no sentido contrário: o serviço os publica em uma fila RabbitMQ, e 2 Celery Count loaders (Tempo de serviço 10 ms: gravar algumas contagens é pouco trabalho) os gravam no banco. Isso custa cerca de US$ 2.049 por mês: US$ 1.414 pela CDN, US$ 260 pelo PostgreSQL, US$ 140 cada pelo Results service e pelos loaders, US$ 70 pela fila e US$ 25 pelo ALB.

Em "A tarde antes do fechamento das urnas" o p95 é de cerca de 164 ms, principalmente as montagens de página de 80 ms e sua cauda lenta, sem erros e sem leituras desatualizadas. O Results service fica cerca de 13% ocupado: a CDN responde a maioria das atualizações.

"As urnas fecham" dura 100 segundos e multiplica o tráfego por 40 a partir dos 20 segundos, por 60 segundos. A CDN aguenta a tempestade. O serviço ainda monta cada página no máximo uma vez por TTL, porque a proteção contra stampede faz as atualizações que têm falha de cache na mesma página esperarem uma única montagem, então a carga dele cresce muito menos que o tráfego: ele fica cerca de 47% ocupado ao longo do teste. Algumas atualizações falham no primeiro segundo do pico, enquanto páginas que ninguém tinha pedido nos últimos 5 segundos são montadas pela primeira vez: cerca de 0,020% de erros no total. O p95 cai para cerca de 70 ms, porque quase toda atualização agora é um acerto de cache na CDN. Nenhuma leitura é desatualizada: toda página é montada a partir das contagens atuais do primário, e nenhuma cópia é guardada por mais que os 5 segundos que a regra permite.

O TTL é um trade-off com um teto rígido. O enunciado permite 5 segundos, e 5 é o que a referência usa: a cópia mais longa que a regra permite é a que economiza mais montagens. Com TTL de 1 s, as mesmas 2 instâncias montam com muito mais frequência (cerca de 20% ocupadas na noite tranquila em vez de 13%), e cerca de 6% das requisições no teste da tempestade falham. Um TTL mais longo seria ainda mais barato na origem, mas as emissoras estariam citando números de até um minuto atrás, e o simulador conta essas cópias como leituras desatualizadas.

Os envios dos condados passam por uma fila para que uma rajada de envios quando as urnas fecham espere um instante em vez de competir com as montagens de página pelos slots do serviço. Não é isso que faz a tempestade ser sobrevivível, e um design sem ela pode passar.

Este problema não tem desafio de custo. A CDN é cerca de 69% da conta, e ela cobra cada atualização.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é um AWS ALB na frente das mesmas 2 instâncias Go, lendo e gravando direto no PostgreSQL. Custa cerca de US$ 425 por mês e passa em "A tarde antes do fechamento das urnas": o p95 é de cerca de 226 ms, e o serviço fica cerca de 40% ocupado, porque monta toda página pedida.

Quando as urnas fecham, ele desaba. 20.000 atualizações por segundo precisam de cerca de 1.600 slots, e ele tem 128. As filas do serviço transbordam e cerca de 92% das requisições no teste falham.

Duas correções parecem tentadoras e falham de outros jeitos:
- **Mais App Servers.** Toda atualização ainda custa uma montagem, então a tempestade precisa de cerca de 1.600 slots: 32 instâncias Go, cerca de US$ 2.240 por mês só elas, para uma camada que fica ociosa em todas as outras noites. Com um ALB, um cache e o banco, esse design custa cerca de US$ 2.549, acima do orçamento.
- **Um cache na frente do banco.** Ele não remove a montagem de 80 ms, então precisa daquelas 32 instâncias de qualquer jeito. E as cópias dele são mais antigas que as contagens mais recentes: com 32 instâncias e um Redis Cache no TTL padrão de 300 s, cerca de 41% das leituras ficam desatualizadas na noite tranquila e cerca de 80% quando as urnas fecham. Mesmo com TTL de 5 s fica em cerca de 15% e 54%: as páginas mais movimentadas mudam mais rápido que isso.

A lição é esta: em uma tempestade de atualizações, a carga é muitas cópias das mesmas poucas respostas. Faça cache da resposta pronta na borda, pelo tempo que o produto permitir, e o trabalho da origem para de crescer com a audiência.

## O que o simulador deixa de fora

O simulador conta a cópia de uma CDN como leitura desatualizada quando ela não tem contagens gravadas mais de 5 segundos antes, a regra do enunciado, então ele verifica o TTL da referência. CDNs reais geralmente juntam falhas de cache simultâneas da mesma página em uma requisição à origem; no simulador uma CDN só faz isso com a proteção contra stampede ativada, como na referência.

Sites de resultados reais também usam `stale-while-revalidate`, para que uma página com TTL vencido seja servida mais uma vez enquanto a CDN busca uma nova, e pré-calculam as páginas mais movimentadas sempre que as contagens mudam, em vez de sob demanda. Nenhum dos dois é simulado aqui.

## Coisas para testar

- Defina o TTL da CDN em 1 s e execute "As urnas fecham". Observe a parcela de ocupação do Results service e os erros.
- Remova a CDN da referência e adicione um Redis Cache na frente do PostgreSQL. Confira as leituras desatualizadas, depois conte as instâncias de que a tempestade precisa.
- Defina o TTL da CDN em 60 s. O serviço mal trabalha. Confira as leituras desatualizadas: por que essa é a resposta errada?
