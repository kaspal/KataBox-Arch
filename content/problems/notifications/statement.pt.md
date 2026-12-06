# Sistema de notificações

## O produto

Você opera um serviço que envia notificações em nome de outros apps: alertas push para celulares, e-mails e mensagens de texto. Um app chama sua Notify API e espera uma resposta rápida; o envio acontece por trás. Você não opera as redes de push, e-mail ou SMS. Provedores externos operam, e às vezes eles ficam lentos e de vez em quando caem. Aconteça o que acontecer com eles, uma notificação que alguém pediu nunca pode sumir em silêncio.

## O que você precisa atender

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 1.500 notificações/s |
| Latência p95 até a conclusão | 3 s ou menos |
| Disponibilidade | 99,9% ou mais |
| Orçamento | US$ 9.000 por mês |
| Mensagens perdidas | Nenhuma |

## O tráfego

Toda notificação faz o mesmo caminho. A Notify API, um App Server, a publica em uma fila e termina. Um Worker a tira da fila e a envia pelo provedor externo correspondente. A latência é medida até o provedor aceitar a notificação.

- **Notificação push** (60%). O provedor de push responde em cerca de 40 ms na mediana.
- **E-mail** (30%). O provedor de e-mail responde em cerca de 150 ms na mediana.
- **SMS** (10%). O provedor de SMS responde em cerca de 300 ms na mediana.

Os três provedores têm caudas lentas: de vez em quando uma chamada leva muitas vezes a sua mediana. Um Worker mantém o seu slot ocupado durante toda a chamada.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Outros dois testes são ocultos, e você vê apenas os nomes deles: **O provedor de e-mail cai** e **Um disparo de marketing em massa**. Seu design precisa passar nos três.
