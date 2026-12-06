# Enquetes e votações

## O produto

Você cuida do serviço de votação por trás de um programa de talentos ao vivo na TV. Durante a transmissão, os espectadores votam no app do programa na apresentação de que gostaram, e podem abrir qualquer enquete para ver os totais atuais. A regra é simples: um voto por espectador por enquete. Alguns fã-clubes não gostam dessa regra. Eles rodam scripts que enviam os votos das mesmas contas de novo e de novo, esperando que alguns sejam contados duas vezes. Um voto contado duas vezes muda quem vai para casa, então isso nunca pode acontecer. E quando o apresentador diz "votem agora", a plateia inteira vota nos mesmos poucos segundos.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 500 rps |
| Latência p95 (um voto: até ser registrado) | 3 s ou menos |
| Disponibilidade | 99,9% ou mais |
| Taxa de erros | 0,5% ou menos |
| Votos perdidos | Nenhum |
| Orçamento | US$ 2.400 por mês |

## O tráfego

As requisições dos espectadores chegam à sua Voting API, um App Server, passando por uma borda se você quiser uma.

- **Votar** (80%). Registrar um voto exige duas chamadas ao armazenamento de dados: primeiro uma leitura, "este espectador já votou nesta enquete?", depois uma escrita que registra o voto. A Voting API pode fazer as chamadas sozinha, ou publicar o voto em uma fila e deixar um Worker fazê-las. A latência é medida até o voto ser registrado, não até o app responder. Há 5.000.000 de espectadores. 10% dos votos vêm de 300 contas de fã-clubes cujos scripts enviam o mesmo voto sem parar. Se duas cópias do voto de uma conta leem "ainda não votou" antes de qualquer uma gravar, as duas são registradas. O simulador conta isso como um conflito: um voto duplo.
- **Ver os totais de uma enquete** (20%). A Voting API lê os totais da enquete, passando por um cache se você adicionar um, a partir do armazenamento de dados. Há 2.000 enquetes, e a que está no ar recebe a maioria das leituras.

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Uma noite com o programa no ar**: o tráfego acima, no pico.

Mais um teste é oculto, e você vê só o nome dele: **O apresentador diz “votem agora”**. Seu design precisa passar nos dois.
