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

## Muñeco Xbot (`vendor/models/Xbot.glb`)

- Origen: ejemplo oficial de three.js `examples/models/gltf/Xbot.glb`
  (https://github.com/mrdoob/three.js/tree/r170/examples/models/gltf).
- Personaje: **X Bot** de **Adobe Mixamo** (https://www.mixamo.com), con su
  esqueleto Mixamo de 67 huesos y sus animaciones `idle`, `run`, `walk`, `agree`, etc.
- Uso: Mixamo permite usar sus personajes y animaciones de forma gratuita en
  proyectos propios (incluido uso comercial). El personaje no se revende por
  separado; aquí se usa únicamente como maniquí 3D dentro de FlagPlays.
- En FlagPlays la malla se **recolorea por vértice** (colors por equipación) y se
  anima en tiempo real; el archivo original no se modifica.

> Si en el futuro se sustituye este muñeco por otro modelo, basta con cambiar
> `vendor/models/Xbot.glb` manteniendo los nombres de los huesos Mixamo y las
> animaciones `idle` / `run` / `walk`, o adaptar `src/view3d-pro.js`.
