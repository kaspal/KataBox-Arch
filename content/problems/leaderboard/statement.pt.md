# Ranking de um jogo

## O produto

Um jogo para celular tem 50 rankings, um por modo e região. A tela do jogo mostra os 100 melhores jogadores de um ranking, e os jogadores a abrem com frequência para ver onde estão. Quando uma partida termina, o jogo envia a pontuação do jogador.

Alguns rankings são quentes: o modo principal nas maiores regiões concentra a maior parte das visualizações. O resto é tranquilo.

## O que você precisa cumprir

| Requisito | Alvo |
| --- | --- |
| Tráfego de pico | 8.000 requisições/s |
| Leituras | 80% das requisições |
| Latência p95 | 50 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Orçamento | US$ 1.400/mês ou menos |

## O tráfego

- **Ler os 100 primeiros** (80%). Retorna as 100 melhores pontuações de um ranking, um resultado de 32 KB. As requisições se distribuem pelos 50 rankings com uma forte concentração em alguns deles. Um App Server o lê do armazenamento: um Cache usado como armazenamento, ou um banco de dados.
- **Enviar uma pontuação** (20%). Um App Server grava a nova pontuação nesse mesmo armazenamento.

Não há uma fonte da verdade separada. O que você escolher como armazenamento guarda os rankings.

## Os testes

O seu design é avaliado por um teste visível e dois testes ocultos.

- **Um dia normal** (visível). Um dia estável no tráfego de pico.
- **O torneio termina** (oculto).
- **O armazenamento reinicia** (oculto).

Os erros precisam ficar abaixo de 0,1%.
