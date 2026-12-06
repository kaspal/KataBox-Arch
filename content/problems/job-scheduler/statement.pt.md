# Agendador de jobs distribuído

## O produto

Você cuida do serviço que roda o trabalho em segundo plano de todo mundo. As equipes registram jobs que precisam acontecer em um horário: enviar o relatório diário, reconstruir um índice de busca, expirar sessões antigas, renovar uma assinatura. Um scheduler dispara cada job na hora certa e o repassa. Ninguém fica olhando uma tela enquanto um job roda, mas todo job precisa rodar, e precisa terminar razoavelmente logo depois de disparado. Um job que some em silêncio é a pior coisa que este serviço pode fazer.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 100 jobs/s |
| Tempo p95 até a conclusão | 10 s ou menos |
| Disponibilidade | 99,9% ou mais |
| Orçamento | US$ 2.800 por mês |
| Jobs perdidos | nenhum |

A latência aqui é medida até o job ter terminado e o resultado dele estar guardado, não até ele ser repassado.

## O tráfego

- **Rodar um job agendado** (100%). Um Scheduler (o cron) publica cada job em uma Queue. Os Workers pegam jobs da Queue e os rodam; cada job leva cerca de 100 ms de trabalho. Quando um job termina, o Worker grava o resultado dele em um banco de dados.

O Scheduler não desacelera quando o sistema atrás dele está ocupado. Os jobs continuam disparando na hora, haja ou não alguém pronto para rodá-los.

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Uma hora normal**: o tráfego acima, no pico.

Outros dois testes são ocultos, e você vê só os nomes deles: **O pool de workers se perde** e **Meia-noite**. Seu design precisa passar nos três.
