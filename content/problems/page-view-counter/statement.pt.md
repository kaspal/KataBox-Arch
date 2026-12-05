# Contador de visualizações de página

## O produto

Você mantém um serviço de contagem para sites. Toda vez que alguém abre uma página, o site lhe envia um pequeno relatório, e você soma um à contagem dessa página. Os donos dos sites abrem um dashboard de estatísticas para ver como as suas páginas estão indo. Os relatórios chegam em uma enxurrada constante, algumas páginas são muito mais populares que as outras, e toda visualização precisa entrar na contagem: nenhuma pode ser descartada.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 3.000 requisições/s |
| Latência p95 até a conclusão | 3 s ou menos |
| Disponibilidade | 99,9% ou mais |
| Orçamento | US$ 1.600 por mês |
| Mensagens perdidas | Nenhuma |

## O tráfego

Os sites chegam a uma Collector API, um App Server, normalmente por um Load Balancer.

- **Contar uma visualização de página** (99%). O Collector publica a visualização em um stream e responde na hora. Um Worker pega a visualização do stream e a soma à contagem da página no banco de dados. A latência é medida até a visualização ser contada, não até o Collector responder.
- **Abrir o dashboard de estatísticas** (1%). O Collector lê a contagem da página, primeiro de um Cache se o seu design tiver um, senão do banco de dados.

Há 1.000.000 de páginas, e a popularidade delas segue uma curva Zipf de 1,0: um punhado de páginas recebe uma grande parcela das visualizações. Não há provedores externos envolvidos.

Se você colocar as contagens em cache, o dashboard pode mostrar um número de alguns segundos atrás. Aqui isso não é problema: ninguém se importa com um dashboard um pouco atrasado, então leituras desatualizadas não são avaliadas.

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Dia normal**: o tráfego acima, no pico.

Outros dois testes são ocultos, e você vê apenas os nomes: **A página inicial viraliza** e **Os consumidores ficam lentos**. O seu design precisa passar nos três.
