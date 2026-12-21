# Catálogo TCG v19 de efectos

Fuente: la planilla `Catalogo de efectos` que mandó mad el 2026-12-21. Tiene 6 hojas:

| Hoja | Qué trae | Dónde está |
| --- | --- | --- |
| `Catalogo_TCG_v19` | 309 efectos «depurados» (sin combinaciones), cada uno con su excepción y 13 columnas | `lib/tcg/catalogo-datos.ts` (datos) y `lib/tcg/catalogo.ts` (clasificación) |
| `Excepciones_Reglas` | Las 20 excepciones, Base o Nueva v15 | Activadores del motor; «Se activa» va agrupado igual |
| `Tokens_Invocables` | Suscriptor 1/1/1, Máximo Donador 2/2/2, Moderador 3/3/3 | `TOKENS` del motor, efecto «Invocar tokens» |
| `Decks_y_Escenarios` | Deck Indie, Deck de Facción por Insignia y bonos de Escenario por Facción | Requisitos Indie, Facción e Insignia; efecto «Bono de Escenario por Facción» |
| `Habilidades_Clave` | 15 palabras clave con su excepción y su velocidad (SS) | `PALABRAS_CLAVE` (ganaron `excepcion` y `velocidad`) |
| `Dashboard` | Regla de los modificadores (X al crear la carta) y 31 categorías | Las categorías de la primera hoja; X es el número del formulario |

Las 5 hojas que no son la lista de efectos están tal cual en `lib/tcg/catalogo-hojas.ts`, y
`lib/tcg/catalogo-hojas.test.ts` comprueba cada una contra el motor y el mantenedor.

**No hay panel aparte.** mad pidió (2026-12-21) que lo nuevo entrara en la MISMA lista de efectos del mantenedor
(«Efecto» en el formulario de habilidades), no en un glosario nuevo. El panel «Partir del catálogo v19» se quitó.

Reglas de fusión que pidió mad:

- **Deduplicación:** lo que ya existe en el motor queda igual y solo gana la excepción (los activadores nuevos de
  abajo). Se agregan únicamente los efectos nuevos.
- **Ampliación:** los efectos nuevos entran al desplegable de efectos, en los grupos que ya había o en grupos
  nuevos: «Control por Coste», «Cadena y reacción» (efecto en cadena y efecto por reacción) y «Escenarios por
  Facción».
- **Validación:** se prueba si los efectos que se disparan tras resolverse un evento dejan responder con negar o
  anular (abajo).

## Resumen

- **Efectos:** 309. Ya existen 263 (133 aproximadas), de ellos 31 tipos de efecto nuevos en el desplegable; 23 son
  palabras clave; 23 son reglas o excepciones (no son efectos). No queda ninguno fuera.
- **Excepciones:** 20 de 20 con activador en el motor (nueva: «Al finalizar cadena»).
- **Mecánicas:** Efecto en cadena (157 efectos) y Efecto por reacción (185).
- **Desplegable de efectos:** 89 tipos (57 de antes, 31 de la primera hoja y el bono de Escenario por Facción).
- **Requisitos:** Indie, Facción e Insignia (nuevo).

## Validación: ¿se puede responder a un efecto disparado?

Pregunta de mad: si los efectos que se disparan tras resolverse un evento habilitan respuestas de negar o anular.
Lo prueban `lib/tcg/reacciones.test.ts` y `lib/tcg/efectos-v19.test.ts`:

- **Anular (marca del rival) y Contra-efecto desde la mano:** sí, en todo lo que pasa por `dispararHabilidades`
  (Al entrar, Al inicio, Al atacar, Al ser atacado, Al recibir daño, Al ir al Hiatus, Al ser desterrado y las
  reacciones).
- **Reacciones:** se disparan al cerrar la acción, después del evento, una vez por turno por habilidad (sin bucles).
  El rival puede anularlas o responder con Contra-efecto, y anular dispara «Al anular».
- **Al finalizar cadena:** la «cadena» es la ventana de respuestas (Contra-efecto, o Clipped ante un ataque). Al
  cerrarse, se disparan las habilidades «Al finalizar cadena» de los dos jugadores, y esas también se pueden anular
  o responder.
- **Negar por Coste** deja una marca que anula la próxima activación rival de ese Coste. **Bloqueo de negación**
  hace que el rival no pueda anular ni responder con Contra-efecto ese turno.
- **Desviar el próximo efecto rival:** deja una marca; el próximo efecto rival de un solo blanco que apunte a un
  VTuber tuyo va al VTuber que elegiste (además de redirigir ataques, que ya existía).

## Excepciones

| Excepción | Activador del motor | Estado |
| --- | --- | --- |
| Al entrar en juego | `al_entrar` | Ya existía |
| Al inicio del turno | `inicio_turno` | Ya existía |
| Una vez por turno | `una_vez_por_turno` | Ya existía |
| Al ser enviada a Hiatus | `al_hiatus` | Ya existía |
| Al ser enviada a Zona de Graduados | `al_graduar` | Nueva: Graduados = el Destierro del motor. |
| Al ataque | `al_atacar` | Ya existía |
| Al defender | `al_ser_atacado` | Ya existía |
| Al recibir daño directo | `al_recibir_dano_directo` | Nueva |
| Al recibir daño (VTuber) | `al_recibir_dano` | Ya existía |
| Al activar / jugar | `al_entrar` | Ya existía: Jugar la carta es su «Al entrar». |
| Al final del turno | `al_final_turno` | Nueva |
| Al robar carta | `al_robar` | Nueva |
| Al descartar carta | `al_descartar` | Nueva |
| Al equipar Arma | `al_equipar_arma` | Nueva |
| Al activar Escenario | `al_activar_escenario` | Nueva |
| Al invocar Token | `al_invocar_token` | Nueva |
| Al ganar Viewers | `al_ganar_viewers` | Nueva |
| Al curar PV | `al_curar_pv` | Nueva |
| Al anular un efecto | `al_anular` | Nueva |
| Al finalizar cadena | `al_finalizar_cadena` | Nueva: Cadena = la ventana de respuestas (Contra-efecto, o Clipped ante un ataque) hasta que se cierra. |

## Efectos nuevos (en el desplegable)

| Efecto | Grupo | Filas del catálogo |
| --- | --- | --- |
| Bloquear cartas por Coste | Control por Coste | CST-0020, CST-0021, CST-0022, CST-0023, CST-0024, CST-0025 |
| Destruir por Coste (al Hiatus) | Control por Coste | CST-0026, CST-0027, CST-0028, CST-0029, CST-0030, CST-0031 |
| Desterrar por Coste (Graduados) | Control por Coste | CST-0032, CST-0033, CST-0034, CST-0035, CST-0036, CST-0037 |
| Negar efecto rival por Coste | Control por Coste | CST-0038, CST-0039, CST-0040, CST-0041, CST-0042, CST-0043 |
| Revivir al portador (Arma al Hiatus) | Mesa y zonas | LEG-0060 |
| Bloqueo de negación (este turno) | Cadena y reacción | LEG-0062, ECO-0301 |
| Aura de −stat a los rivales (continua) | Stats y daño | STS-0082, STS-0083, STS-0084, STS-0100, STS-0101, STS-0102, STS-0118, STS-0119, STS-0120, STR-0279 |
| Subir o bajar Viewers (tú, rival o ambos) | Viewers | VWR-0122, VWR-0123, VWR-0125, VWR-0126, VWR-0128, VWR-0129, VWR-0132, VWR-0133, VWR-0134, VWR-0135, VWR-0136, VWR-0137, VWR-0138 |
| Quitar el Arma (a la mano o al Hiatus) | Mesa y zonas | BNC-T-0155, BNC-T-0156, BNC-T-0157, BNC-T-0158, BNC-T-0159, BNC-T-0160, EFF-0257 |
| Devolver el Escenario a la mano | Mesa y zonas | BNC-T-0161, BNC-T-0162, BNC-T-0163, BNC-T-0164, BNC-T-0165, BNC-T-0166 |
| Barajar cartas de la mano en el mazo | Mano y mazo | SHF-0167, SHF-0168, SHF-0169, SHF-0170, SHF-0171, SHF-0172 |
| Buscar en un mazo y enviar al Hiatus o desterrar | Mano y mazo | SRH-R-0179, SRH-R-0181, SRH-R-0182, SRH-P-0185 |
| Desviar el próximo efecto rival | Cadena y reacción | RDR-0183, RDR-0184, RDR-0185, RDR-0186, RDR-0187, RDR-0188 |
| Invocar tokens (Suscriptor, Donador, Moderador) | Mesa y zonas | TKN-0250, TKN-0251 |
| Reflejar el daño directo recibido | Cadena y reacción | EFF-0253 |
| Daño dividido entre rivales | Stats y daño | EFF-0254 |
| Reembolso de Viewers gastados | Viewers | EFF-0260 |
| Escudo de un golpe | Stats y daño | EFF-0261 |
| Contadores de Hype (+1 Ataque c/u) | Stats y daño | STR-0273, ECO-0299 |
| Modo lento (el rival juega N cartas) | Control y turno | STR-0274 |
| Alargar Sellada y Parálisis rivales | Control y turno | STR-0278 |
| Repetir el último Canje del Hiatus (Echo) | Cadena y reacción | ZON-0282, ECO-0303 |
| Recuperar un Arma del Hiatus | Mesa y zonas | ZON-0283 |
| Sellar el Hiatus rival (turnos) | Mesa y zonas | ZON-0286 |
| Golpe preventivo (este turno) | Stats y daño | CMB-0288 |
| Pasar sus mejoras al salir (Baton Pass) | Stats y daño | CMB-0290 |
| Mandar el Escenario al Hiatus | Mesa y zonas | CMB-0293 |
| Tope de mano +N (continua) | Mano y mazo | DCK-0296 |
| Pagar PV por Viewers | Viewers | ECO-0300 |
| Reiniciar «Una vez por turno» | Control y turno | ECO-0302 |
| Adivinar el tipo del tope y tomarla | Mano y mazo | EFF-0304, EFF-0305, EFF-0306 |

## Hoja Decks_y_Escenarios

| Fila de la hoja | En el juego |
| --- | --- |
| Deck Indie (VTubers libres) | Mazo Indie y requisito Indie (ya existía). |
| Deck de Facción (2 facciones por VTuber Insignia) | Mazo de Facción: la insignia fija las facciones (ya existía). |
| Escenario ATK + DEF + Salud / individual / pares, solo a la facción | Nuevo efecto «Bono de Escenario por Facción»: N, los stats (7 opciones) y la facción, obligatoria. |
| Escenario «Facción asignada en habilidad» | El Escenario mismo tiene facción (ver abajo). |

**Escenario para todas o para una facción** (Ritcher, 2026-12-21: «El Escenario puede ser para todas las cartas o a
una facción en específico»). En el mantenedor, un Escenario creado tiene «Para qué facción»: «Todas las facciones»
(lo de siempre) o una. Con una, TODO lo que hace a tus VTubers (efectos al jugarlo, habilidades «Al entrar», «Al
inicio», «Al final del turno» y «Siempre», también lo que se elige) solo toca a los de esa facción; una subfacción
cuenta como su madre. Lo que hace al jugador (robar, Viewers, PV) y a los rivales no cambia. Se guarda en la columna
`facciones` de `tcg_arma` (0 o 1) y llega al motor como `DefCarta.faccionEscenario` → `ContextoEfecto.soloFaccion`.

Nuevo requisito **Insignia** (lo pide STR-0280 «Emote Exclusivo»): la habilidad se activa si la VTuber insignia del
mazo de Facción de su dueño está en su mesa. La partida conoce la insignia desde el mazo guardado
(`mazoDesdeGuardado` → `insignias` de `crearPartida`). En un mazo Indie no se cumple nunca.

## Hoja Habilidades_Clave

Las 15 ya existían y su efecto no cambia; ganaron la excepción y la velocidad de la hoja (se ven en la ayuda de la
partida). Donde la regla de la hoja difiere del motor, se dejó la del motor:

| Clave | Hoja | Motor (se queda así) |
| --- | --- | --- |
| Callout | Sin cartas propias en juego, cuesta X Viewers | Ataca a cualquier VTuber rival aunque haya bloqueantes |
| Hype Train | Cuesta X menos si jugaste otra carta de tu facción | Cuesta 1 menos si jugaste otra carta o tienes 3 VTubers |
| Resub | Recupera N cartas del Hiatus | Baraja N cartas del Hiatus en el mazo |
| Shadowban | Ataca directo a los PV | Ignora a los bloqueantes (salvo Mod Shield) |
| Ataque múltiple | Paga su coste para un segundo ataque | Ataca N veces por turno, sin pagar |

## Columnas de la primera hoja

| Columna | En el juego |
| --- | --- |
| Excepción / Disparador | Activador de la habilidad (las 20). |
| Coste / Condición | Filtro de Coste (≤, ≥, =) en «Control por Coste»; «Pagar Viewers» y «Sacrificio» como coste; requisitos. |
| Objetivo / Alcance | «A quién afecta» de cada efecto. |
| Duración | Los efectos con turnos (Sellada, Parálisis, +Defensa por un tiempo…) y los continuos («Siempre»). |
| Tipos Compatibles | El mantenedor ya avisa cuando un efecto no sirve en un Escenario, Canje o Arma. |
| Tipo de Efecto (YGO), Velocidad (SS), Ventana / Timing, Zona | Referencia. El motor tiene dos velocidades: lo normal y las respuestas (Contra-efecto y Clipped); no tiene SS0 a SS3 por carta. |
