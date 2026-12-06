# Descoberta de serviços interna

## O produto

A loja da sua empresa é feita de muitos serviços pequenos. Antes que o checkout e o carrinho possam mostrar um total, eles pedem uma cotação ao serviço Pricing, e o Pricing registra cada cotação que entrega no Price DB, para que o checkout possa honrá-la depois. São cerca de 1.000 cotações por segundo no pico.

Quem chama não sabe onde o Pricing roda. Eles o procuram no registro de serviços: uma zona DNS interna que responde "o Pricing está neste endereço", e quem chama guarda essa resposta pelo TTL do registro. O Pricing roda em us-east, ao lado do Price DB, e uma cópia de reserva espera em us-west caso a principal morra. A reserva precisa gravar cada cotação no Price DB em us-east, então as respostas dela levam cerca de 150 ms em vez de 30. Use-a só quando a instância principal não existir mais.

Duas coisas dão errado de vez em quando. Uma instância morre, e quem chama precisa parar de chamá-la logo. E o próprio registro cai por um tempo curto, durante uma atualização ou um envio de configuração ruim, e quem chama precisa continuar encontrando o Pricing mesmo assim.

## O que você precisa atender

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 1.000 cotações/s |
| Latência p95 | 50 ms ou menos em um dia normal |
| Erros | 0,1% ou menos em um dia normal |
| Disponibilidade | 99,9% ou mais |
| Orçamento | US$ 1.000 por mês |

Quando a instância principal do Pricing morre, a reserva pode responder mais devagar: um p95 de até 300 ms, e no máximo 10% de erros ao longo do teste de cinco minutos. Isso significa que quem chama precisa passar para a reserva bem antes de um minuto. Enquanto o registro está fora do ar por 20 s, no máximo 10% das cotações ao longo do teste de dois minutos podem falhar.

## O tráfego

- **Pedir uma cotação de preço** (100%). Quem chama procura o Pricing por uma etapa de borda, como o registro, e depois chama um App Server do Pricing, que grava a cotação no principal do Price DB. Há 200.000 produtos.

Você pode colocar cartões em regiões. Uma chamada entre duas regiões leva 70 ms em cada sentido. O registro é um cartão DNS: o TTL dele decide por quanto tempo quem chama guarda uma resposta, e o roteamento (round robin ou failover) decide qual endereço ele entrega. Com roteamento failover, ele responde com o primeiro destino que você ligou enquanto esse estiver saudável, e com o próximo quando não estiver.

## Os testes

Dois testes são visíveis. Você pode executá-los quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.
- **A instância principal do Pricing cai**: aos 20 s, o primeiro cartão de App Server do seu design morre de vez, em uma execução de 300 s.

Outro teste é oculto, e você vê apenas o nome dele: **O registro fica fora do ar por 20 s**. Seu design precisa passar nos três.
