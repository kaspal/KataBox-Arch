# Solução comentada

## Para onde vai a carga

A carga é pequena: 1.000 cotações por segundo. Um App Server em Go gasta cerca de 5 ms em uma cotação e o Price DB cerca de 5 ms na escrita, então uma cotação servida em us-east leva cerca de 15 ms e prende um slot do App Server por esse tempo. Cerca de 15 slots ficam ocupados em média, e duas instâncias têm 128.

A reserva é diferente. A escrita dela no Price DB atravessa de us-west para us-east e volta, 70 ms em cada sentido, então uma cotação leva cerca de 150 ms lá. A 1.000 cotações por segundo, isso mantém cerca de 150 slots ocupados, dez vezes mais que em us-east. A reserva precisa ser dimensionada para isso, e o tráfego normal precisa ficar longe dela: se metade das cotações fosse para us-west, o p95 seria a metade lenta.

A parte difícil é o TTL do registro. Quem chama guarda a resposta do registro pelo TTL e a usa sem perguntar de novo. Esse único número decide as duas falhas:
- **O registro cai.** Quem chama e tem a resposta ainda dentro do TTL continua funcionando. Quem tem a resposta expirada não consegue procurar o Pricing, e falha. Com respostas de todas as idades, a fatia de quem chama e perdeu a resposta cresce de 0 a 100% ao longo de um TTL.
- **Uma instância morre.** Os health checks percebem em poucos segundos, e o registro começa a responder com a reserva. Mas quem já tem a resposta antiga continua chamando a instância morta até ela expirar, então a fatia que ainda vai para lá diminui de 100% a 0 ao longo de um TTL.

Um TTL mais longo ajuda no primeiro caso e atrapalha no segundo. A resposta é um TTL entre os dois.

## O design de referência

Quem chama (um cartão Client) procura o Pricing em um cartão DNS Route 53, o registro de serviços, com Roteamento em Failover e um TTL de 30 s. Ele está ligado primeiro a "Pricing, main", 2 instâncias de App Server em Go em us-east, e depois a "Pricing, standby", 4 instâncias Go em us-west. Os dois gravam no Price DB, um cartão PostgreSQL em us-east.

Ele custa cerca de US$ 691 por mês: US$ 280 da reserva, US$ 260 do Price DB, US$ 140 das instâncias principais e US$ 11 do registro. Em "Um dia normal" toda cotação vai para us-east: o p95 fica em cerca de 28,8 ms sem erros, e as instâncias principais ficam cerca de 11% ocupadas. A reserva fica ociosa.

"A instância principal do Pricing cai" derruba o cartão principal aos 20 s, de vez, em uma execução de 300 s. Nos poucos segundos seguintes, até os health checks concordarem que ele caiu, toda cotação falha. Depois o registro responde com a reserva, e quem ainda guarda a resposta antiga vai migrando conforme ela expira, todos dentro de 30 s. A execução termina com cerca de 5,6% de erros, abaixo do limite de 10%, com um p95 de cerca de 168 ms. A reserva fica cerca de 49% ocupada carregando tudo.

"O registro fica fora do ar por 20 s" para o registro dos 20 s aos 40 s. As respostas expiram em um ritmo constante, então no fim da queda cerca de dois terços de quem chama perderam a sua; quando o registro volta, todos resolvem de novo. A execução termina com cerca de 5,5% de erros, abaixo do limite de 10%.

Duas propriedades diferem do padrão:
- **TTL do registro 30 s** (padrão 300 s). Ele precisa ser mais longo que a queda que deve aguentar, e curto o bastante para tirar quem chama de uma instância morta bem antes de um minuto. No ajuste, a janela que passou nos dois testes foi estreita: 15 s falhou na queda do registro (cerca de 10,4% de erros), 20 s passou (8,3%), 55 s ainda passou no teste da instância (9,8%) e 60 s falhou (10,6%). 30 s deixa os dois testes em pouco mais da metade do limite.
- **Roteamento do registro Failover** (padrão Round robin). O round robin espalha as cotações pelos dois cartões do Pricing. Metade delas então paga a viagem entre regiões, e "Um dia normal" falha com um p95 de cerca de 164 ms. O failover manda tudo para a instância principal enquanto ela está saudável.

A reserva tem 4 instâncias (padrão 2) porque cada cotação dela prende um slot por cerca de 150 ms. Com 3 ela também passa, a cerca de 66% ocupada; 4 deixa espaço para um dia mais movimentado.

## Por que a primeira tentativa quebra

A primeira tentativa óbvia sabe que uma instância morta deve sair da rotação rápido, então define o TTL do registro em 5 s. Todo o resto é igual à referência, pelos mesmos US$ 691. Ela passa nos dois testes visíveis: os mesmos 28,8 ms em um dia normal, e só cerca de 1,5% de erros quando a instância principal morre, porque quem chama migra em segundos.

Aí o registro fica fora do ar por 20 s. Depois de 5 s toda resposta em cache expirou, e nos 15 s restantes ninguém consegue encontrar o Pricing. A execução termina com cerca de 14,7% de erros, bem acima dos 10% que o teste permite. As instâncias estavam saudáveis o tempo todo; quem chama só não conseguia encontrá-las.

O erro oposto é deixar o TTL no padrão de 300 s. Ele aguenta a queda do registro com facilidade (cerca de 0,5% de erros), mas quando a instância principal morre, a maioria de quem chama continua chamando-a por minutos: cerca de 50% das cotações na execução de cinco minutos falham.

A questão é esta: um TTL de DNS é uma troca, não um ajuste de velocidade. Ele é quanto tempo quem chama consegue viver sem o registro, e também quanto tempo continua chamando algo que já foi embora. Escolha-o pelos dois lados: mais longo que as quedas do registro que você espera, mais curto que o tempo durante o qual você pode se dar ao luxo de mandar tráfego para uma instância morta.

## O que o simulador deixa de fora

O simulador trata as respostas em cache de quem chama como tendo idades distribuídas por igual, então as fatias acima crescem e diminuem em linha reta; clientes e resolvedores reais são mais irregulares, e alguns ignoram o TTL de vez. Sistemas de descoberta reais muitas vezes evitam a troca de outras formas: quem chama mantém a última resposta conhecida quando o registro está inalcançável (stale-if-error), os registros enviam as mudanças a quem chama em vez de esperar um TTL, e um load balancer ou uma service mesh faz nova tentativa de uma chamada que falhou em outra instância. O DNS round robin aqui fica sabendo de um destino morto pelos health checks na hora, sem esperar o TTL; um real não. Voltar para a instância principal depois que ela se recupera não é testado.

## Coisas para testar

- Defina o TTL em 15 s e execute o teste oculto, depois em 60 s e execute "A instância principal do Pricing cai". Veja a linha de erros em Resultados cair em linha reta depois da troca.
- Defina o Roteamento como Round robin e execute "Um dia normal". Compare o p95 com a latência própria da instância principal.
- Reduza a reserva para 2 instâncias e execute "A instância principal do Pricing cai". Cada cotação dela prende um slot dez vezes mais tempo que em us-east; observe a fila dela.
