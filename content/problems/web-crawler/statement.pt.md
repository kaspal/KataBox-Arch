# Rastreador web

## O produto

Você mantém um rastreador que guarda uma cópia atualizada de páginas web para um produto de busca. Uma fronteira de URLs espera para ser visitada. Cada URL precisa ser buscada no site que a hospeda e depois armazenada. Buscar é lento, e a web não é sua: os sites respondem no seu próprio ritmo, e você só pode pedir com uma certa frequência. As páginas apontam umas para as outras o tempo todo, então a fronteira fica lhe entregando URLs que você já visitou.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Taxa de rastreamento | 800 URLs/s |
| Tempo p95 até a conclusão | 4 s ou menos |
| Disponibilidade | 99,9% ou mais |
| Orçamento | US$ 7.500 por mês |

## O tráfego

- **Rastrear uma URL** (100%). Um Scheduler, a fronteira do rastreamento, publica URLs em uma Queue. Um Worker pega cada uma e pode consultar antes um Cache de URLs já vistas. Depois busca a página na web e a grava em um armazenamento. A web responde em cerca de 250 ms na mediana, com uma cauda lenta de alguns segundos, e permite 1.000 buscas/s. Chamadas acima desse limite falham na hora. Há 2 milhões de URLs, e a frequência com que cada uma é redescoberta segue uma curva Zipf de 0,9: algumas voltam de novo e de novo.

A latência é medida do momento em que uma URL é publicada até o seu trabalho estar completo.

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Rastreamento normal**: o tráfego acima, no pico.

Outros dois testes são ocultos, e você vê apenas os nomes: **Um site cheio de links duplicados** e **Servidores lentos**. O seu design precisa passar nos três.
