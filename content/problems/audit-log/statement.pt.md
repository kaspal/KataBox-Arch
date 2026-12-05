# Log de auditoria

## O produto

Você cuida do log de auditoria de uma empresa de software corporativo. Cada produto que ela vende informa o que seus usuários fazem: quem entrou, quem mudou uma permissão, quem exportou um relatório. Cada uma dessas ações é um evento de auditoria, e seu serviço o registra. Equipes de compliance e clientes depois pesquisam a trilha para responder "quem fez o quê, e quando". Um evento pode chegar aos resultados da busca um pouco atrasado, e ninguém se importa. O que ninguém aceita é um evento que nunca foi registrado, então nenhum pode se perder.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 2.000 rps |
| Latência p95 | 100 ms ou menos |
| Erros | 1% ou menos |
| Disponibilidade | 99,9% ou mais |
| Orçamento | US$ 2.200 por mês |
| Mensagens perdidas | Nenhuma |

## O tráfego

- **Registrar um evento de auditoria** (97%). Um produto envia o evento a um App Server, e o evento acaba em um Search Index. O App Server pode entregá-lo a um Stream, e então um Worker o pega do Stream e o grava no índice. Sem um Stream ligado, o App Server grava ele mesmo no índice, em linha, e a resposta espera por essa escrita. A latência é medida até o evento ser confirmado.
- **Pesquisar a trilha de auditoria** (3%). Um App Server consulta o Search Index e devolve os eventos correspondentes.

Um load balancer na frente dos App Servers é opcional. Não há serviços externos neste problema.

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Outros dois testes são ocultos, e você vê só os nomes deles: **Um job em lote registra tudo de uma vez** e **O cluster de busca fica fora do ar por 30 s**. Seu design precisa passar nos três.
