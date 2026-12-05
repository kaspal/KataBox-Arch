# Mapas e horários de chegada

## O produto

Você opera um app de mapas. As pessoas movem o mapa, que carrega tile por tile, e pedem uma rota de onde estão até para onde vão, com um horário de chegada. A rota vem do seu próprio grafo de ruas. O horário de chegada fica melhor com o trânsito ao vivo, que você compra de um feed de trânsito externo. Uma rota com um horário de chegada baseado em velocidades típicas ainda é útil; uma rota que nunca volta não é.

## O que você precisa atender

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 4.000 rps |
| Latência p95 | 250 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 0,5% ou menos |
| Orçamento | US$ 11.000 por mês |

## O tráfego

- **Carregar um tile do mapa** (70%). O tile é lido do armazenamento de objetos, passando por uma CDN se houver uma. Há 2.000.000 tiles, e alguns deles (as cidades movimentadas) são pedidos muito mais que o resto. Um tile pode ser cacheado.
- **Planejar uma rota com horário de chegada** (30%). Um App Server percorre o grafo de ruas em um banco de dados de grafos: 6 saltos, com 3 ruas saindo de cada cruzamento, cerca de 1.100 relações por rota. Depois ele pede ao feed de trânsito ao vivo que ajuste o horário de chegada.

O feed de trânsito responde em cerca de 40 ms na mediana, com uma cauda lenta de até 200 ms. A chamada a ele é opcional: se ela falhar ou estourar o timeout, a rota volta mesmo assim, com um horário de chegada calculado por velocidades típicas.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Uma tarde normal**: o tráfego acima, no pico.

Outros dois testes são ocultos, e você vê apenas os nomes deles: **Horário de pico** e **O feed de trânsito cai**. Seu design precisa passar nos três.
