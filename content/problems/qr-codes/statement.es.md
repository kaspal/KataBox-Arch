# Códigos QR

## El producto

Tienes un servicio de códigos QR. Tiendas, restaurantes y organizadores de eventos se dan de alta, escriben un enlace y reciben un código. Ponen la imagen del código en sus páginas web, en sus correos y en sus apps, con un enlace de imagen normal que apunta a tu servicio. Así que cada vez que alguien abre una de esas páginas o correos, la imagen se carga desde tu servicio.

Un código se crea una vez y no cambia nunca después. Tus App Servers lo dibujan: leen los ajustes del código del almacenamiento de objetos y generan el PNG. Generarlo no sale gratis. A un App Server le cuesta unos 30 ms de trabajo, y conserva su hueco durante toda la petición, incluida la lectura del almacenamiento de objetos.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Tráfico pico | 2000 peticiones/s |
| Vistas de imágenes | 99,5 % de las peticiones |
| Latencia p95 | 300 ms o menos |
| Disponibilidad | 99,9 % o más |
| Errores | 0,1 % o menos |
| Presupuesto | 7500 $ al mes |

## El tráfico

- **Mostrar la imagen de un código** (99,5 %). La petición puede pasar por componentes de borde, como una CDN o un balanceador de carga, y llega a un App Server, que lee el código del almacenamiento de objetos y genera la imagen. La respuesta es la misma para todos y se puede cachear. Hay 5 millones de códigos, y los populares (el menú de una gran cadena, la página de entradas de un festival) se llevan la mayoría de las vistas (una popularidad Zipf de 0,9).
- **Crear un código** (0,5 %). Un App Server genera el código nuevo y lo escribe en el almacenamiento de objetos.

Pon el tiempo de servicio de tus App Servers en los 30 ms que se tarda en generar un código.

## Las pruebas

Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:

- **Un día normal**: el tráfico descrito arriba, en su pico.

Hay una prueba oculta más, de la que solo ves el nombre: **Sale un correo de campaña**. Tu diseño tiene que superar las dos.
