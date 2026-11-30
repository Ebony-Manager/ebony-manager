# paletas.json

Colores de paleta (código, nombre y color en pantalla aproximado) para mostrar el cuadrito de color en la app.

- Sherwin-Williams (1,526) y Benjamin Moore (3,919): proyecto colornerd de James Pederson (licencia MIT),
  https://github.com/jpederson/colornerd — `json/sherwin-williams.json`, `json/benjamin-moore.json`.
- 20 colores Benjamin Moore Off-White (OC) que faltaban: paquete npm `paint-color-engine` 1.0.0 (licencia MIT).
- `BM OC-56` Moonshine se copió de su número gemelo `BM 2140-60`.

Formato: `[{ "c": "SW 7029", "n": "Agreeable Gray", "h": "#d1cbc1" }, …]`. Son aproximaciones de pantalla.
- `BM OC-52` Gray Owl y `BM OC-31` Fog Mist se copiaron de sus números gemelos `BM 2137-60` y `BM 971` (coinciden
  con los valores publicados: #D3D4CC y #E2DDD0). `BM OC-37` Glacier White: #ECEAE0 (matchmypaintcolor.com y
  compositepaint.com).
