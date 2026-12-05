# Construa seu próprio log de mensagens

## O produto

Você cuida da espinha dorsal de eventos de uma empresa de pagamentos: um único log de mensagens compartilhado e particionado. Os serviços de contas acrescentam um evento para cada movimentação de dinheiro em uma conta (um pagamento com cartão, uma transferência recebida, uma tarifa), e um grupo de consumidores de ledger lê o log e aplica cada evento ao banco de dados do livro-razão. O saldo que um cliente vê no app vem desse livro-razão.

Os eventos de uma conta precisam ser aplicados em ordem, então o log entrega um evento por partição por vez, e uma partição é lida por um consumidor do grupo. Isso faz do número de partições a largura real do log: é quantos eventos podem ser aplicados ao mesmo tempo, não importa quantos consumidores você inicie. O log também precisa decidir o que fazer quando um consumidor fica em silêncio. Ele guarda as partições desse consumidor, e os eventos que ele estava aplicando, até a sessão do consumidor expirar, caso ele volte.

Um evento precisa chegar ao livro-razão em até um segundo. No dia de pagamento chegam duas vezes e meia os eventos habituais, e esse também é o dia em que um deploy ruim tem mais chance de derrubar os consumidores.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 1.000 eventos/s (2.500/s no dia de pagamento) |
| Latência p95 (do append até aplicado no livro-razão) | 1.000 ms ou menos (15 s durante a recuperação de uma queda) |
| Disponibilidade | 99,9% ou mais |
| Erros | 0,1% ou menos |
| Orçamento | US$ 1.900 por mês |
| Eventos perdidos | Nenhum |

## O tráfego

- **Acrescentar um evento de conta e aplicá-lo ao livro-razão** (100%). Um serviço de contas chama sua Producer API, que acrescenta o evento a um Stream. Um consumidor de ledger (um Worker na ligação de consumo do Stream) o lê, gasta cerca de 10 ms com ele e o grava em um banco de dados SQL do livro-razão. Ele mantém seu slot, e o evento mantém sua partição, até a escrita terminar. Há cerca de um milhão de contas ativas.

## Os testes

Dois testes são visíveis. Você pode rodá-los quantas vezes quiser:

- **Uma hora normal**: o tráfego acima, no pico.
- **Dia de pagamento: duas vezes e meia os eventos**: 2,5 vezes o tráfego por 40 segundos.

Outro teste é oculto, e você vê só o nome dele: **Os consumidores caem e reiniciam no pico do dia de pagamento**. Ele permite um p95 de até 15 s. Seu design precisa passar nos três.
