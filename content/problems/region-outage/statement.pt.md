# Sobreviver à queda de uma região

## O produto

Você opera o serviço de contas de um app usado no mundo inteiro. As pessoas abrem a página da conta o dia todo, e de vez em quando mudam alguma coisa: um nome, um endereço, uma configuração. Todas as outras partes do app perguntam a este serviço quem é o usuário, então quando ele cai, o app inteiro cai. Uma máquina falhar é rotina. Desta vez a pergunta é maior: o que acontece quando uma região de nuvem inteira fica fora do ar, ou continua no ar mas não consegue mais falar com o resto do mundo?

## O que você precisa cumprir

| Objetivo | Meta |
| --- | --- |
| Tráfego de pico | 6.000 requisições/s |
| Leituras | 90% das requisições |
| Latência p95 | 250 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Orçamento | US$ 1.600 por mês |

## O tráfego

Os clientes chegam ao serviço por uma borda opcional, como DNS e um Load Balancer, depois um App Server, um Cache opcional e um banco de dados. Há 1 milhão de contas, e a popularidade delas segue uma curva Zipf 1,0: algumas contas são lidas e alteradas muito mais vezes do que outras.

- **Ler uma conta** (90%). O App Server lê a conta no banco de dados, ou em um Cache se você acrescentar um.
- **Atualizar uma conta** (10%). O App Server grava a conta no primário do banco de dados.

Você pode colocar cards em regiões, e zonas de disponibilidade dentro delas. Uma chamada entre duas regiões leva 70 ms em cada sentido. Uma leitura vai para um membro do banco de dados na própria região de quem chama, quando há um; uma escrita sempre vai para o primário, onde quer que ele esteja.

Nenhum provedor externo está envolvido.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Mais dois testes estão ocultos, e você vê apenas os nomes deles: **A região do primário fica fora do ar** e **A região do primário fica isolada por 20 s**. O seu design precisa passar nos três.
