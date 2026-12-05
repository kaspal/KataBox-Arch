# Preço dinâmico

## O produto

Você cuida da precificação de um app de corridas em uma cidade grande, dividida em 3.000 áreas pequenas. Cada área tem um multiplicador de preço dinâmico: quando muitos passageiros pedem corridas e poucos motoristas estão livres, o preço sobe, o que atrai motoristas e espalha a demanda. O multiplicador vem do último minuto de demanda na área, e um preço com até cerca de 10 segundos de idade está bom.

Cada passageiro que abre o app vê o preço da sua área antes de reservar, então as consultas de preço são a maior parte do tráfego, e elas se concentram: o centro, o aeroporto e o estádio recebem muito mais delas que os subúrbios. Quando um show termina, dezenas de milhares de pessoas consultam o preço nas mesmas poucas áreas em poucos minutos.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 2.500 requisições/s |
| Latência p95 | 200 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 0,1% ou menos |
| Eventos perdidos | nenhum |
| Eventos atrasados | 1% ou menos dos eventos em janelas |
| Orçamento | US$ 750 por mês |

## O tráfego

- **Mostrar a um passageiro o preço da sua área** (96%). A requisição pode passar por um load balancer e chega aos seus App Servers, que leem o preço da área em um cache usado como armazenamento, ou o calculam a partir do SQL Database. Calculá-lo significa contar os pedidos de corrida e os motoristas livres da área no último minuto: em SQL essa consulta lê cerca de 192 KB de linhas recentes, e o tempo de SQL do simulador cresce com os dados que uma consulta lê, então ela leva cerca de 20 ms na mediana em vez de 5 ms. As 3.000 áreas seguem uma popularidade Zipf de 1,1.
- **Um passageiro pede uma corrida, ou um motorista fica livre** (3,5%). O App Server publica o evento em um stream. Um consumidor (um worker, ou um Stream Processor) o pega do stream e grava no cache ou no SQL Database. A latência dele é medida até essa gravação (conclusão). Esses eventos chegam ao stream cerca de 0,3 s depois de acontecerem na mediana, 3 s no p99.
- **O mesmo, de um celular com sinal fraco** (0,5%). O mesmo evento, mas o celular o segura até conseguir enviar: cerca de 8 s de atraso na mediana, 60 s no p99.

Um Stream Processor pode contar em janelas. Uma janela **deslizante** (Sliding) de 60 s com deslocamento de 10 s dá uma contagem nova de um minuto a cada 10 segundos; uma janela **fixa** (Tumbling) dá uma contagem por janela. Os resultados de uma janela saem quando a janela termina mais o **atraso do watermark**. Um evento que chega depois de a sua janela fechar ainda a atualiza dentro do **atraso permitido**; além disso ele está atrasado, e fica fora da contagem. Em uma janela deslizante cada registro custa (janela ÷ deslocamento) vezes o trabalho. Quando uma janela fecha, todos os seus resultados são gravados de uma vez.

Não há serviços externos neste problema.

## Os testes

Dois testes são visíveis. Você pode executá-los quantas vezes quiser:

- **Uma sexta à noite normal**: o tráfego acima, no pico.
- **A rede celular do estádio está sobrecarregada**: dez vezes os eventos de celulares com sinal fraco. Neste teste o p95 pode chegar a 30 s, já que uma parte maior do tráfego são eventos medidos até o resultado da sua janela.

Mais um teste é oculto, e você só vê o nome dele: **Um show termina: três vezes as consultas de preço**. O seu design precisa passar nos três.
