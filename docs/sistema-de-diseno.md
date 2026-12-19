# Sistema de diseño de VTuberDex

Una sola identidad para la web y para el correo saliente: **oro sobre morado**. Bordes y letras
dorados, fondos morados que se funden a negro. La fuente de verdad de los colores es
`app/globals.css` (`@theme`); las superficies que no leen ese CSS (el correo) usan la copia de
`lib/diseno.mjs`, y `lib/diseno.test.ts` falla si se desfasan.

## Colores

| Token       | Valor     | Uso                                                                       |
| ----------- | --------- | ------------------------------------------------------------------------- |
| `void`      | `#0a0412` | Negro con tinte morado: final del degradado, campos de formulario, cabecera del correo |
| `panel`     | `#1c0d30` | Tarjetas y paneles (morado profundo, con degradado a negro en la web)     |
| `panelSoft` | `#28133f` | Cajas internas, pie del correo                                            |
| `line`      | `#8a6a2c` | Bordes y divisores (oro viejo)                                            |
| `ink`       | `#f6e7c1` | Texto principal (oro champán)                                             |
| `muted`     | `#c2a771` | Texto secundario, notas, etiquetas (oro apagado)                          |
| `accent`    | `#f0c24b` | Oro vivo: enlaces, botón principal, códigos, foco                         |
| `violeta`   | `#8c3cdc` | Morado de marca (resplandor del fondo, degradado de la franja del correo) |
| `peligro`   | `#f87171` | Solo estados: acciones irreversibles (baja)                               |
| `aviso`     | `#fbbf24` | Solo estados: acceso del mantenedor                                       |
| `exito`     | `#34d399` | Solo estados: bienvenida y confirmaciones                                 |

Los tres últimos son **semánticos**: indican qué tipo de mensaje es, no se usan como decoración.
Texto sobre un color de acento siempre es `void` (contraste alto con los cinco).

### Degradados y metal (solo web, `app/globals.css`)

- **Fondo de página** (`--dex-fondo`): morado `#2b0f4a` arriba que baja a negro `#050208`, con un
  resplandor dorado a la izquierda y uno morado a la derecha. Va fijo a la pantalla.
- **Paneles**: todo elemento con `bg-dex-panel*` como clase propia recibe un degradado a negro
  encima de su morado (capa base: un `bg-gradient-*` explícito sigue mandando).
- **Títulos** `h1`–`h3`: oro metálico (`--dex-oro`, claro arriba y bronce abajo), salvo los que piden
  otro color (`text-dex-muted`, estados) y el juego (`[data-tcg]`), que tiene identidad propia.
  Para otro texto en oro metálico: clase `.dex-oro-texto`.
- **Botón principal** (`bg-dex-accent` en `button`/`a`): brillo arriba y bronce abajo, como metal.

## Tipografía

- **Títulos: Knewave** (peso 400; una negrita sería sintética). Wordmark «VTuberDex» y `h1`.
- **Todo lo demás: Asul** (400/700), incluidos los números.
- Respaldo `Georgia, serif`. En el correo las fuentes se piden por la hoja de Google Fonts
  (`DISENO.fuentesUrl`); los clientes que no la cargan (Gmail, Outlook) usan el respaldo.
- Excepción: el código de verificación va en monoespaciada, porque se copia y pega y debe
  distinguir `0/O` y `l/1`.

## Forma

Radios: tarjeta 16 px, botón 12 px, cajas internas 10 px. Borde de 1 px en `line`.
La franja bajo la cabecera del correo es el degradado `accent → violeta`.

## Correo saliente (`lib/correo.mjs`)

Una sola plantilla (`plantilla()`) para los seis correos: código de inscripción, código de
actualización, confirmación de baja, acceso del mantenedor, «Mi ficha» y bienvenida. Cada uno elige
un tono con `acento`: `accent` (inscripción), `violeta` (actualización y Mi ficha), `peligro` (baja),
`aviso` (mantenedor), `exito` (bienvenida, que además tiene maqueta propia: hero con resplandores, tarjeta de la ficha y lista de lo que se puede hacer). Reglas de la maqueta:

- Tablas y estilos en línea; `bgcolor` además de `background` (Outlook ignora el segundo).
- `color-scheme: dark` declarado y todo color explícito, para que ningún cliente lo reinterprete.
- Todo texto que escribió una persona se escapa; el texto plano lleva el mismo contenido.
- Un color nuevo se añade primero a `lib/diseno.mjs` (y a `globals.css` si es de la web): el test
  rechaza cualquier hexadecimal del correo que no sea un token.

## Web

Clases de Tailwind: `bg-dex-void`, `bg-dex-panel`, `bg-dex-panel-soft`, `border-dex-line`,
`text-dex-ink`, `text-dex-muted`, `text-dex-accent`. Los valores del efecto de la carta 3D viven
aparte, en `components/card3d-config.ts`.
