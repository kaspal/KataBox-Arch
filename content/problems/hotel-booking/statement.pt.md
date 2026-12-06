# Reserva de hotéis

## O produto

Você opera um site de reservas de hotel. Os viajantes buscam hotéis em uma cidade para algumas datas, olham os resultados e reservam um quarto. A busca é a maior parte do tráfego, e as mesmas poucas buscas (uma cidade grande em um fim de semana de feriado) são feitas várias e várias vezes. A reserva é rara em comparação, mas precisa estar certa: um quarto-noite só pode ser vendido uma vez. Se dois viajantes reservarem o mesmo quarto para a mesma noite, um deles chega e o encontra ocupado, então uma reserva duplicada nunca pode acontecer. Um resultado de busca pode ter um minuto de idade; a reserva é o que decide.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 5.000 rps |
| Latência p95 | 200 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Taxa de erros | 1% ou menos |
| Orçamento | US$ 1.800 por mês |

## O tráfego

As requisições dos viajantes chegam aos seus App Servers, passando por uma borda se você quiser uma.

- **Buscar hotéis para algumas datas** (98%). Um App Server executa a busca, passando por um cache se você adicionar um, em um mecanismo de busca. Há 200.000 buscas diferentes, e algumas buscas populares de cidade e data recebem uma grande parte delas.
- **Reservar um quarto** (2%). Um App Server lê a disponibilidade do quarto no banco de dados SQL e depois grava a reserva. 20% das reservas são para um entre 10 quartos que muitas pessoas querem ao mesmo tempo. Se duas reservas leem "livre" antes que qualquer uma grave, as duas dão certo, e o quarto é vendido duas vezes. O simulador conta isso como um conflito.

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Uma semana normal**: o tráfego acima, no pico.

Mais dois testes estão ocultos, e você vê apenas seus nomes: **Abrem as reservas de feriado** e **Todo mundo quer o último quarto**. Seu design precisa passar nos três.
