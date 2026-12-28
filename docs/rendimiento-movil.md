# Velocidad en el celular

Cómo se mide el catálogo y el juego en un celular, qué se encontró el 2026-12-24 y qué no se puede medir así.

## Condiciones de la medición

- Chromium con la emulación «Pixel 7» de Playwright, `next build` + `next start` detrás de un proxy con brotli.
- Red de 1,6 Mbps con 150 ms de latencia y procesador frenado 4 veces (`Network.emulateNetworkConditions` y
  `Emulation.setCPUThrottlingRate`).
- Sin GPU: WebGL por software (SwiftShader). Compilar shaders y subir texturas cuesta ahí mucho más que en un celular
  real, así que los segundos ABSOLUTOS salen pesimistas. Sirven para comparar un antes y un después, no como promesa.
- Las imágenes son sintéticas, con el peso de las de producción. Tres pasadas por medida; se anota la mediana.

## Resultados del 2026-12-24

| Medida | Antes | Después |
| --- | --- | --- |
| Catálogo: hasta ver las cartas | 7,3 s | 6,3 s |
| Catálogo: descargado en la primera pantalla | 1059 KB | 811 KB |
| Catálogo: salto de página (CLS; bueno es menos de 0,1) | 0,155 | 0,001 |
| Juego: de «Jugar contra la IA» a la mesa | 4,1 s | 3,0 s |

## Qué lo causaba

- **Bajaba 8 cartas y mostraba 4.** El servidor manda las 8 del libro de escritorio porque no sabe el ancho. El modo de
  una hoja se decide ahora en `useLayoutEffect` (`components/use-single-sheet.ts`) y las imágenes se piden un turno
  después (`components/use-vtuber-search.ts`). Lo vigila `components/use-vtuber-search.test.tsx`.
- **La escena 3D hacía cola detrás de las imágenes**, y el reflejo del metal no se pedía hasta que la escena arrancaba.
  Ahora los dos salen en el primer render (`adelantarEscena`, `components/card-binder.tsx`).
- **La página saltaba 168 px al hidratar**: el HTML traía la proporción del libro abierto. Ahora elige el CSS
  (`.caja-libro`, `app/globals.css`); `card-binder-layout.test.ts` vigila que el corte sea el de `BINDER.singleMaxWidth`.
- **Cada carta se dibujaba dos veces**: al llegar el reflejo, el efecto de las texturas se cancelaba y volvía a empezar
  (`conEntorno`, `components/card-material.ts`).
- **La mesa del juego se pedía al pulsar «Jugar».** Ahora baja mientras se mira el menú
  (`components/game/adelantar-mesa.ts`), salvo con ahorro de datos o en 2G (`lib/conexion.ts`).

## En celulares reales

Cada visita mide cuánto tardó en ver la primera carta del catálogo y la mesa del juego (`lib/anotar-espera.ts`). Se guarda como
contadores por mes, dispositivo y medio segundo (`lib/esperas.mjs`), sin nada de la persona, y no se mide a quien pide «No rastrear».
Tampoco cuentan las pestañas que estuvieron ocultas ni las visitas que llegaron al catálogo desde otra página del sitio. En la VPS:

```bash
cd ~/.local/share/vtuberdex-auto/web && set -a && . <(sudo cat /etc/vtuberdex.env) && set +a && npm run informe:velocidad
```

`mediana_s` es lo que espera como mucho la mitad de las visitas; `p75_s`, 3 de cada 4.

## Pendiente

- Comparar esas cifras con las de arriba. Lo que queda del catálogo (de 5,3 a 6,3 s) es trabajo de la GPU por software y puede que en
  un celular real no exista.
- Queda un salto de 0,03 en algunas cargas, cuando llega la tipografía de la cabecera.
