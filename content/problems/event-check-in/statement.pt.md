# Check-in de eventos

## O produto

Você opera o serviço de check-in de uma empresa de ingressos. Hoje à noite, shows, jogos e espetáculos por todo o país deixam seus fãs entrarem, e cada portão tem leitores que falam com o seu serviço. Quando um fã mostra um ingresso, o leitor verifica o código de barras, mostra uma luz verde e o setor do fã, e a catraca então libera a entrada do fã e marca o ingresso como usado. Alguns códigos de barras são cópias: um print compartilhado em um grupo de mensagens, ou um ingresso revendido duas vezes. Um ingresso copiado pode deixar uma pessoa entrar, nunca duas. E quando um estádio abre os portões, as leituras chegam todas de uma vez.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 4.000 requisições/s |
| Latência p95 | 100 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 1% ou menos |
| Orçamento | US$ 850 por mês |

## O tráfego

Os leitores dos portões chegam aos seus App Servers, passando por uma borda se você quiser uma. Cada fã faz duas requisições, uma de cada tipo.

- **Verificar um ingresso lido** (50%). Um App Server procura o código de barras, passando por um cache se você adicionar um, no armazenamento de dados. 3 milhões de ingressos são válidos hoje à noite, e o registro de um ingresso tem cerca de 1 KB. Os ingressos foram vendidos dias atrás, e cada um é lido cerca de uma vez, então nenhum ingresso é muito mais popular que outro.
- **Liberar na catraca** (50%). Um App Server lê o ingresso do armazenamento de dados e depois o grava como usado. 5% das liberações são de um entre 200 códigos de barras copiados, com várias cópias de cada nos portões. Se duas cópias leem "não usado" antes que qualquer uma grave, os dois fãs entram. O simulador conta isso como um conflito.

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Um sábado à noite movimentado**: o tráfego acima, no pico.

Mais um teste está oculto, e você vê apenas seu nome: **O estádio abre os portões**. Seu design precisa passar nos dois.
