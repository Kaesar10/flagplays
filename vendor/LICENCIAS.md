# Licencias de las piezas de terceros del visor 3D Pro

FlagPlays incluye las siguientes piezas de terceros, **empaquetadas dentro de la app**
(sin CDN ni conexión a internet). El resto del proyecto es código propio.

## Three.js (r170)

- Archivos: `vendor/three.module.min.js`, `vendor/GLTFLoader.js`, `vendor/BufferGeometryUtils.js`,
  `vendor/SkeletonUtils.js` (imports reescritos a rutas relativas para funcionar sin bundler).
- Origen: https://threejs.org — https://github.com/mrdoob/three.js (tag `r170`).
- Licencia: **MIT**.

```
The MIT License

Copyright © 2010-2024 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```

## Personajes 3D: Quaternius — «Animated Men» y «Animated Women» (versión Smooth)

- Archivos: `vendor/models/ql-male-casual.glb`, `vendor/models/ql-female-tanktop.glb`,
  `vendor/models/ql-female-casual.glb`.
- Autor: **Quaternius** (https://quaternius.com) — packs «Animated Men» y
  «Animated Women» (variantes Smooth), también disponibles en el espejo
  https://huggingface.co/datasets/codepawl/quaternius-glb.
- Licencia: **CC0 1.0 Universal** (dedicación al dominio público).
  No se exige atribución; se acredita igualmente al autor.
- Cada GLB incluye malla con skinning (≈ 15.700 vértices, 31 huesos) y 12
  animaciones; FlagPlays usa `*_Idle`, `*_Walk` y `*_Run`.
- En FlagPlays la ropa se **recolorea por prenda** (camiseta, pantalón, piel,
  pelo, calcetines, zapatillas) con la equipación de cada jugador; el modelo
  original no se modifica.

> Los archivos son intercambiables: cualquier personaje con materiales
> `Skin` / `Shirt` / `Pants` / `Socks` / `Shoes` / `Hair` y animaciones
> `*_Idle` / `*_Walk` / `*_Run` funciona en `src/view3d-pro.js`.
