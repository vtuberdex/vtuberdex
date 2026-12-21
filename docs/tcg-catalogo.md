# Catálogo TCG v19 de efectos

Fuente: la planilla `Catalogo de efectos` que mandó mad el 2026-12-21 (hoja `Catalogo_TCG_v19`): 309
efectos «depurados» (sin combinaciones), cada uno con su excepción, como base para diseñar cartas. Los datos
están en `lib/tcg/catalogo-datos.ts` (tal cual vienen) y la clasificación contra el motor en
`lib/tcg/catalogo.ts`, que los tests recorren para comprobar que cada fila tiene su efecto.

**No hay panel aparte.** mad pidió (2026-12-21) que lo nuevo entrara en la MISMA lista de efectos del mantenedor
(«Efecto» en el formulario de habilidades), no en un glosario nuevo. El panel «Partir del catálogo v19» se quitó.

Reglas de fusión que pidió mad:

- **Deduplicación:** lo que ya existe en el motor queda igual y solo gana la excepción (los activadores nuevos de
  abajo). Se agregan únicamente los efectos nuevos.
- **Ampliación:** los efectos nuevos entran al desplegable de efectos, en los grupos que ya había o en dos grupos
  nuevos: «Control por Coste» y «Cadena y reacción» (efecto en cadena y efecto por reacción).
- **Validación:** se prueba si los efectos que se disparan tras resolverse un evento dejan responder con negar o
  anular (abajo).

## Resumen

- **Efectos:** 309. Ya existen 262 (132 aproximadas), de ellos 31 tipos de efecto nuevos en el desplegable; 23 son
  palabras clave; 22 son reglas o excepciones (no son efectos). Quedan fuera 2.
- **Excepciones:** 20 de 20 con activador en el motor (nueva: «Al finalizar cadena»).
- **Mecánicas:** Efecto en cadena (157 efectos) y Efecto por reacción (185).
- **Desplegable de efectos:** 88 tipos (57 de antes + 31 nuevos).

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

## Fuera del motor

| ID | Acción | Motivo |
| --- | --- | --- |
| DCK-0247 | Deck de Facción (Doble Facción por VTuber Insignia) · 2 Facciones específicas (definidas por Insignia) | No hay VTuber Insignia ni mazos de doble facción. |
| STR-0280 | Emote Exclusivo (Sinergia Insignia) · VTuber Insignia | No hay VTuber Insignia. |
