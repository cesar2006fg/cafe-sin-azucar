# Café sin azúcar

Página sencilla para publicar dónde es el próximo evento y avisar con una notificación discreta.

<img src="captura.png" width="320" alt="Página con una taza de café, la fecha, el lugar y un mapa. El evento es de muestra.">

- Quienes organizan publican lugar y horario desde un panel con contraseña.
- El evento se borra solo al llegar su hora de fin.
- Sin base de datos, sin cuentas y sin pedir nombre, correo ni teléfono.
- El botón «Avísame» es opcional. La notificación solo dice «Tu café está listo ☕».

## Probarla en tu computadora

Necesitas [Node.js](https://nodejs.org) 22.9 o más nuevo.

1. Descarga el proyecto y crea un archivo `.env` con `PANEL_PASSWORD=una-contraseña`.
2. Corre `npm start`.
3. Abre `http://localhost:3000`. Para publicar, entra a `http://localhost:3000/panel`.
