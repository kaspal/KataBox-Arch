# Resultados da noite da eleição

## O produto

Você opera o site de resultados de uma eleição nacional. Cada condado envia suas contagens à medida que as apura, e o site as mostra em uma página por condado, por estado e para o país inteiro. A noite toda o tráfego é modesto. Então as urnas fecham, e milhões de pessoas abrem os resultados e ficam apertando atualizar para ver os números mudarem.

Os números precisam estar atualizados. As emissoras de TV citam o site ao vivo, então uma página pode ter no máximo 5 segundos a mais que as contagens no banco de dados. Esse é todo o orçamento de desatualização: uma página é montada a partir das contagens atuais do banco, e só a página pronta pode ser guardada como cópia, por no máximo 5 segundos. Não há push: as pessoas atualizam o navegador, e o site responde cada atualização.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 500 rps |
| Latência p95 | 300 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Taxa de erros | 1% ou menos |
| Leituras desatualizadas | 5% ou menos |
| Uma página pronta guardada como cópia | 5 s no máximo |
| Orçamento | US$ 2.500 por mês |

## O tráfego

As requisições chegam ao seu Results service, um App Server, passando por uma borda se você quiser uma.

- **Atualizar uma página de resultados** (99%). Montar uma página leva cerca de 80 ms do Results service: ele lê as contagens do banco e renderiza os totais, as porcentagens e o mapa. Há 4.000 páginas, e as páginas nacional e dos estados grandes recebem a maior parte das atualizações. Uma página pronta pode ir para cache, então uma CDN pode servi-la.
- **Um condado envia contagens novas** (1%). O Results service recebe as contagens novas, e elas são gravadas no banco, pelo próprio serviço ou por um Worker atrás de uma fila. A latência é medida até as contagens serem gravadas. Condados grandes enviam com frequência, então as páginas mais movimentadas mudam muitas vezes por minuto.

Uma leitura é desatualizada quando é respondida a partir de uma cópia que não tem contagens gravadas mais de 5 segundos antes: a cópia de uma CDN, um cache na frente do banco ou uma réplica do banco que ainda não se atualizou.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **A tarde antes do fechamento das urnas**: o tráfego acima, no pico.

Mais um teste é oculto, e você vê só o nome dele: **As urnas fecham**. Seu design precisa passar nos dois.
