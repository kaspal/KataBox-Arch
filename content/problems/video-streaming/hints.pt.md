## 1

Quantas vezes o mesmo segmento popular é buscado em um minuto, e a sua origem precisa mesmo atendê-lo todas as vezes?

## 2

Coloque os segmentos atrás de uma CDN para que os populares sejam respondidos na borda, e mantenha a transcodificação fora do caminho da requisição: o envio só precisa ser guardado e colocado na fila antes que o criador receba uma resposta.

## 3

Coloque uma CDN com um TTL longo (um dia está bom, os segmentos nunca mudam) na frente de um Object Storage que guarda os segmentos. Deixe a CDN encaminhar os envios para um Load Balancer e alguns servidores de Upload API, que gravam no Object Storage e publicam em uma Queue esvaziada por vários Transcoder Workers.
