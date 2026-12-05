# Sincronização de arquivos na nuvem

## O produto

Você cuida de um serviço de sincronização de arquivos. As pessoas mantêm pastas nos celulares e notebooks, e quando um arquivo muda, o dispositivo o corta em chunks e envia a você os chunks que mudaram. Você guarda todo chunk, mantém um registro de quais chunks formam qual arquivo, e avisa os outros dispositivos do usuário que algo mudou para que eles o busquem. Muitos chunks chegam a você mais de uma vez: o mesmo arquivo está em vários dispositivos, e uma pasta compartilhada guarda os mesmos arquivos para muitas pessoas. Uma mudança que um dispositivo enviou nunca pode se perder.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 2.000 requisições/s |
| Latência p95 até a conclusão | 5 s ou menos |
| Disponibilidade | 99,9% ou mais |
| Orçamento | US$ 5.500 por mês |
| Mensagens perdidas | Nenhuma |

## O tráfego

Os dispositivos chegam à Sync API, um App Server, normalmente passando por um Load Balancer.

- **Enviar um chunk modificado** (85%). Cada chunk tem 128 KB. Se o seu design tem um Cache na frente, a Sync API primeiro procura o chunk ali: um acerto significa que o serviço já tem esse chunk, e o upload está concluído. Caso contrário o chunk é guardado no armazenamento de objetos, o registro do arquivo é gravado no banco de dados, e um aviso de mudança é publicado em uma fila, onde um Worker o pega e avisa os outros dispositivos do usuário. A latência é medida até os outros dispositivos terem sido avisados, não até a Sync API responder.
- **Listar uma pasta** (15%). A Sync API lê os registros da pasta no banco de dados.

Há 2.000.000 de chunks distintos, e a frequência com que cada um é enviado segue uma curva Zipf 1,2: um conjunto bem pequeno de chunks forma a maior parte dos uploads. Nenhum provedor externo está envolvido. Lembre-se de que o armazenamento de objetos e as filas são cobrados por requisição.

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Outros dois testes são ocultos, e você vê só os nomes deles: **Um notebook novo sincroniza tudo** e **O armazenamento de objetos fica lento**. Seu design precisa passar nos três.
