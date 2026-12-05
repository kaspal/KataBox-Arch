# Solução comentada

## Para onde vai a carga

No pico, chegam 1.000 chamadas por segundo: 600 de 20 clientes comuns (30 cada), 390 do maior cliente e 10 do cliente cujo job vai sair do controle. Metade de cada uma chega em us-east e metade em eu-west. Toda chamada que passa custa uma chamada ao provedor de dados de mapas, que permite 1.700 por segundo para a conta.

O dia normal usa 1.000 dessas 1.700. O perigo é o job descontrolado. No teste oculto ele envia 300 vezes o seu ritmo habitual, 3.000 chamadas por segundo, 1.500 em cada região. Se os limitadores deixarem passar só o que o plano dele permite, 500 no total, o provedor vê 990 + 500 = 1.490 chamadas por segundo, abaixo de 1.700. Se deixarem passar o dobro disso, ele vê cerca de 1.990, e cerca de 290 chamadas por segundo voltam como 429, para todos os clientes.

Onde o limitador fica é a outra metade do problema. Um Rate Limiter guarda suas contagens no próprio armazenamento, então ele só sabe das chamadas que passam por ele:
- **Um limitador para as duas regiões** conta cada chave com exatidão, mas toda chamada da Europa vai até ele e volta: 70 ms em cada sentido, antes mesmo de a busca começar.
- **Um limitador por região** mantém as chamadas locais, mas nenhum sabe o que o outro deixou passar. Se cada um permite a uma chave os 500 inteiros, uma chave chamando das duas regiões recebe 1.000.

A saída é dividir o limite global: o limitador de cada região permite a uma chave a parcela da sua região, de modo que as parcelas somem o plano. Aqui o tráfego é equilibrado, então cada região recebe 250.

## O design de referência

Cada região tem seu próprio caminho: o card Client dos clientes, um Rate Limiter (token bucket Redis) com um limite de 250 requisições por segundo por chave e On failure definido como Open, e uma Lookup API de 2 instâncias de App Server Go que chama o provedor. Nada atravessa entre as regiões.

Custa cerca de US$ 340 por mês: US$ 140 pela Lookup API de cada região e US$ 30 por cada limitador. Um dia normal tem um p95 de cerca de 76 ms e nenhum erro.

"O job de um cliente sai do controle no mundo todo" multiplica as chamadas do job descontrolado por 300. Cada limitador deixa passar 250 por segundo delas e recusa o resto, o que conta como sucesso. O provedor vê cerca de 1.490 chamadas por segundo e nunca recusa nenhuma: o p95 é de cerca de 75 ms, sem erros.

"Um limitador perde seu armazenamento de contadores" derruba o armazenamento do limitador de us-east de 20 s a 50 s. Com On failure definido como Open, ele deixa passar todas as chamadas, sem limite, enquanto o armazenamento está fora. Ninguém percebe: nenhum erro, um p95 de cerca de 75 ms. Durante esses 30 s, um job descontrolado em us-east não seria limitado; esse é o preço de manter a API no ar, e o limite do próprio provedor continua lá atrás dele.

Props alteradas em relação aos padrões:
- **Limite de 250 requisições por segundo por chave** (padrão 1.000). Metade do plano de 500, porque cada região vê metade das chamadas de cada chave. Ele também precisa deixar espaço para os clientes reais: o maior envia cerca de 195 por segundo em cada região. No ajuste, 200 ainda passou, e 180 recusou algumas das chamadas dele: cerca de 2,8% de erros em um dia normal. No lado alto, até cerca de 330 por segundo cada ainda passou, porque o provedor tinha um pouco de folga, mas isso entrega ao job descontrolado 660 por segundo, mais que o plano dele.
- **On failure Open** (padrão Closed). Um limitador que não consegue contar não deveria virar uma queda. Com Closed, o limitador recusa todas as chamadas da sua região enquanto o armazenamento está fora.
- **O ritmo dos Clients, 500 cada** (padrão 1.000). Os dois cards Client dividem o pico pelo seu ritmo, então ritmos iguais colocam metade do tráfego em cada região.

## Por que a primeira tentativa quebra

A primeira tentativa habitual coloca um Rate Limiter em cada região, para manter as chamadas locais, e dá a cada um os 500 por segundo do plano, com o On failure padrão, Closed. Custa os mesmos US$ 340 e passa em um dia normal com o mesmo p95 de cerca de 76 ms.

Ela reprova primeiro no teste visível: quando o limitador de us-east perde seu armazenamento, ele recusa todas as chamadas em us-east por 30 s, cerca de 24,8% da execução.

Conserte isso, e o teste oculto ainda a quebra. O job descontrolado chama das duas regiões, e cada limitador deixa passar 500 por segundo dele: 1.000 no total, o dobro do plano. Com as chamadas de todos os outros, pedem ao provedor cerca de 1.990 chamadas por segundo contra os seus 1.700, e ele recusa o resto. A execução termina com cerca de 6,6% de erros, a maioria buscas de outros clientes. Cada limitador fez o seu trabalho; juntos, permitiram o dobro.

A outra primeira tentativa, um único limitador em us-east para as duas regiões, conta corretamente mas reprova em um dia normal: toda chamada da Europa atravessa o oceano até o limitador e volta, e o p95 é de cerca de 335 ms contra a meta de 150 ms.

A questão é esta: um limite que é global por contrato precisa ser aplicado como um único número. Sem uma chamada entre regiões por requisição, isso significa dar a cada região uma parcela dele, dimensionada para o tráfego daquela região. E um limitador precisa falhar aberto: ele protege o produto, e nunca pode ser o que o derruba.

## O que o simulador deixa de fora

Uma divisão fixa e igual funciona aqui porque as chamadas de cada chave se dividem igualmente. O tráfego real não é assim: uma chave cujas chamadas vêm todas de uma região recebe só a parcela dessa região. Limitadores globais reais movem as parcelas para onde está o tráfego, ou deixam cada região sincronizar suas contagens com as outras a cada segundo, mais ou menos, aceitando um pequeno excesso entre as sincronizações. Um limitador real também costuma manter um limite local de reserva quando seu armazenamento some, em vez de nenhum. O simulador não modela sincronização, movimentação de parcelas nem a reserva: as contagens de um card limitador são só dele.

## Coisas para testar

- Defina os dois limites como 500 e rode o teste oculto. Depois tente 330 e 400, e observe as recusas do provedor começarem.
- Defina o limite como 180 e rode um dia normal. As chamadas de qual cliente são recusadas?
- Ligue os clientes da Europa ao limitador de us-east e apague o de eu-west. Compare o p95 com o da referência.
