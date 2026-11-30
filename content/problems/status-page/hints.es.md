## 1

¿Para qué tiene una empresa una página de estado? Piensa en el momento en que más importa. ¿Qué más está roto en ese momento, y necesita tu página algo de eso?

## 2

Una página de estado no debe compartir nada con el producto del que informa. Guarda sus datos en un almacén propio, no en la base de datos del producto, y mantén la avalancha de visitantes lejos de tus servidores: 200 páginas que cambian cada pocos segundos son fáciles de cachear en el borde.

## 3

Pon una CDN CloudFront con un TTL de 30 s delante de un balanceador NGINX y un Go App Server propio. Guarda las páginas y los resultados de los monitores en S3 Object Storage, no en PostgreSQL. Conecta el Client solo a la CDN.
