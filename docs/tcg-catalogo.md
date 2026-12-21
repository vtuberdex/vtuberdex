# Catálogo TCG v19 de efectos

Fuente: la planilla `Catalogo de efectos` que mandó mad el 2026-12-21 (hoja `Catalogo_TCG_v19`): 309
efectos «depurados» (sin combinaciones), cada uno con su excepción, como base para diseñar cartas. Los datos
están en `lib/tcg/catalogo-datos.ts` (tal cual vienen) y la clasificación contra el motor en
`lib/tcg/catalogo.ts`. El mantenedor lo ofrece en «Partir del catálogo v19», bajo «Partir del glosario».

Reglas de fusión que pidió mad:

- **Si existe, no se cambia:** el efecto del motor queda igual y solo se le suma la excepción (los activadores
  nuevos de abajo).
- **Si no existe, va al roster:** queda listado con el motivo, para hacerlo después.
- **Mecánicas nuevas:** «Efecto en cadena» (lo que la planilla pone en la ventana de Cadena) y «Efecto por
  reacción» (lo que se dispara por algo que pasó). Son filtros del catálogo; el motor no tiene cadena LIFO.

La plantilla pone X = 1 (la planilla define X al crear la carta) y se ajusta en el formulario.

## Resumen

- **Efectos:** 309. Ya existen 181 (158 con plantilla y 23 que son palabras clave; 88 aproximadas). Reglas o excepciones (no son efectos): 21. Nuevos al roster: 107.
- **Excepciones:** 19 de 20 con activador en el motor (falta «Al finalizar cadena»).
- **Mecánicas nuevas:** Efecto en cadena (157 efectos) y Efecto por reacción (183).

## Validación: ¿se puede responder a un efecto disparado?

Pregunta de mad: si los efectos que se disparan tras resolverse un evento habilitan respuestas de negar,
anular o redireccionar. Lo prueba `lib/tcg/reacciones.test.ts`:

- **Anular (marca del rival) y Contra-efecto desde la mano:** sí, en todo lo que pasa por
  `dispararHabilidades` (Al entrar, Al inicio, Al atacar, Al ser atacado, Al recibir daño y las reacciones
  nuevas). **Estaba roto en «Al ir al Hiatus»**: se resolvía sin dar ventana. Ahora pasa por
  `dispararAlSalir`, igual que «Al ser desterrado».
- **Reacciones nuevas:** se disparan al cerrar la acción, después del evento, una vez por turno por
  habilidad (sin bucles). El rival puede anularlas o responder con Contra-efecto, y anular dispara «Al anular».
- **Redireccionar:** solo ataques (a un VTuber tuyo o, nuevo, a otro del lado del atacante). Un efecto no
  cambia de blanco: eso necesita cadena y queda en el roster (RDR-0183 a RDR-0188).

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
| Al finalizar cadena | — | Roster: El motor no tiene cadena LIFO: lo que se activa se resuelve en el acto. |

## Roster (lo que el motor todavía no hace)

| ID | Acción | Motivo |
| --- | --- | --- |
| CST-0020 | Bloquear activación/invocación por coste (<= X / >= X / == X) · X carta mía (elegida) | No se bloquea por Coste; lo más cercano es «Restringir al rival». |
| CST-0021 | Bloquear activación/invocación por coste (<= X / >= X / == X) · Todas mis cartas | No se bloquea por Coste; lo más cercano es «Restringir al rival». |
| CST-0022 | Bloquear activación/invocación por coste (<= X / >= X / == X) · X carta al azar mía | No se bloquea por Coste; lo más cercano es «Restringir al rival». |
| CST-0023 | Bloquear activación/invocación por coste (<= X / >= X / == X) · X carta del oponente (elegida) | No se bloquea por Coste; lo más cercano es «Restringir al rival». |
| CST-0024 | Bloquear activación/invocación por coste (<= X / >= X / == X) · X carta al azar del oponente | No se bloquea por Coste; lo más cercano es «Restringir al rival». |
| CST-0025 | Bloquear activación/invocación por coste (<= X / >= X / == X) · Todas las cartas del oponente | No se bloquea por Coste; lo más cercano es «Restringir al rival». |
| CST-0026 | Destruir / enviar a Hiatus por coste · X carta mía (elegida) | «Enviar al Hiatus (Ataque ≤ N)» filtra por Ataque, no por Coste. |
| CST-0027 | Destruir / enviar a Hiatus por coste · Todas mis cartas | «Enviar al Hiatus (Ataque ≤ N)» filtra por Ataque, no por Coste. |
| CST-0028 | Destruir / enviar a Hiatus por coste · X carta al azar mía | «Enviar al Hiatus (Ataque ≤ N)» filtra por Ataque, no por Coste. |
| CST-0029 | Destruir / enviar a Hiatus por coste · X carta del oponente (elegida) | «Enviar al Hiatus (Ataque ≤ N)» filtra por Ataque, no por Coste. |
| CST-0030 | Destruir / enviar a Hiatus por coste · X carta al azar del oponente | «Enviar al Hiatus (Ataque ≤ N)» filtra por Ataque, no por Coste. |
| CST-0031 | Destruir / enviar a Hiatus por coste · Todas las cartas del oponente | «Enviar al Hiatus (Ataque ≤ N)» filtra por Ataque, no por Coste. |
| CST-0032 | Enviar a Zona de Graduados por coste · X carta mía (elegida) | «Desterrar» no filtra por Coste. |
| CST-0033 | Enviar a Zona de Graduados por coste · Todas mis cartas | «Desterrar» no filtra por Coste. |
| CST-0034 | Enviar a Zona de Graduados por coste · X carta al azar mía | «Desterrar» no filtra por Coste. |
| CST-0035 | Enviar a Zona de Graduados por coste · X carta del oponente (elegida) | «Desterrar» no filtra por Coste. |
| CST-0036 | Enviar a Zona de Graduados por coste · X carta al azar del oponente | «Desterrar» no filtra por Coste. |
| CST-0037 | Enviar a Zona de Graduados por coste · Todas las cartas del oponente | «Desterrar» no filtra por Coste. |
| CST-0038 | Negar efecto en Cadena según coste · X carta mía (elegida) | El motor no tiene cadena (respuestas apiladas que se resuelven al revés) ni negación por Coste; lo más cercano es Contra-efecto. |
| CST-0039 | Negar efecto en Cadena según coste · Todas mis cartas | El motor no tiene cadena (respuestas apiladas que se resuelven al revés) ni negación por Coste; lo más cercano es Contra-efecto. |
| CST-0040 | Negar efecto en Cadena según coste · X carta al azar mía | El motor no tiene cadena (respuestas apiladas que se resuelven al revés) ni negación por Coste; lo más cercano es Contra-efecto. |
| CST-0041 | Negar efecto en Cadena según coste · X carta del oponente (elegida) | El motor no tiene cadena (respuestas apiladas que se resuelven al revés) ni negación por Coste; lo más cercano es Contra-efecto. |
| CST-0042 | Negar efecto en Cadena según coste · X carta al azar del oponente | El motor no tiene cadena (respuestas apiladas que se resuelven al revés) ni negación por Coste; lo más cercano es Contra-efecto. |
| CST-0043 | Negar efecto en Cadena según coste · Todas las cartas del oponente | El motor no tiene cadena (respuestas apiladas que se resuelven al revés) ni negación por Coste; lo más cercano es Contra-efecto. |
| LEG-0060 | Revivir portador desde Hiatus al ser destruida con él · Portador vinculado (1 VTuber propio) | Las Armas no disparan nada al ir al Hiatus (igual que el glosario H-52). |
| LEG-0062 | Protección de cadena al efecto en Hiatus · Eslabón del Arma Legendaria | El motor no tiene cadena (respuestas apiladas que se resuelven al revés). |
| STS-0082 | Modificar Salud (Continuo) · X carta del oponente (elegida) | No hay auras que resten: las auras solo suman a tus VTubers. |
| STS-0083 | Modificar Salud (Continuo) · X carta al azar del oponente | No hay auras que resten: las auras solo suman a tus VTubers. |
| STS-0084 | Modificar Salud (Continuo) · Todas las cartas del oponente | No hay auras que resten: las auras solo suman a tus VTubers. |
| STS-0100 | Modificar Ataque (Continuo) · X carta del oponente (elegida) | No hay auras que resten: las auras solo suman a tus VTubers. |
| STS-0101 | Modificar Ataque (Continuo) · X carta al azar del oponente | No hay auras que resten: las auras solo suman a tus VTubers. |
| STS-0102 | Modificar Ataque (Continuo) · Todas las cartas del oponente | No hay auras que resten: las auras solo suman a tus VTubers. |
| STS-0118 | Modificar Defensa (Continuo) · X carta del oponente (elegida) | No hay auras que resten: las auras solo suman a tus VTubers. |
| STS-0119 | Modificar Defensa (Continuo) · X carta al azar del oponente | No hay auras que resten: las auras solo suman a tus VTubers. |
| STS-0120 | Modificar Defensa (Continuo) · Todas las cartas del oponente | No hay auras que resten: las auras solo suman a tus VTubers. |
| VWR-0122 | Aumentar Viewers (Por X turno) · Oponente (X LP base) | El motor no da Viewers al rival. |
| VWR-0123 | Aumentar Viewers (Por X turno) · Ambos jugadores | El motor no da Viewers al rival. |
| VWR-0125 | Aumentar Viewers (Permanente - 1 vez) · Oponente (X LP base) | El motor no da Viewers al rival. |
| VWR-0126 | Aumentar Viewers (Permanente - 1 vez) · Ambos jugadores | El motor no da Viewers al rival. |
| VWR-0128 | Aumentar Viewers (Continuo) · Oponente (X LP base) | El motor no da Viewers al rival. |
| VWR-0129 | Aumentar Viewers (Continuo) · Ambos jugadores | El motor no da Viewers al rival. |
| VWR-0132 | Bajar Viewers (Por X turno) · Ambos jugadores | El motor no baja los Viewers de los dos a la vez. |
| VWR-0133 | Bajar Viewers (Permanente - 1 vez) · Yo (X LP base) | El motor no baja tu tope de Viewers. |
| VWR-0134 | Bajar Viewers (Permanente - 1 vez) · Oponente (X LP base) | El motor no baja el tope de Viewers del rival. |
| VWR-0135 | Bajar Viewers (Permanente - 1 vez) · Ambos jugadores | El motor no baja los Viewers de los dos a la vez. |
| VWR-0136 | Bajar Viewers (Continuo) · Yo (X LP base) | El motor no baja tu tope de Viewers. |
| VWR-0137 | Bajar Viewers (Continuo) · Oponente (X LP base) | El motor no baja el tope de Viewers del rival. |
| VWR-0138 | Bajar Viewers (Continuo) · Ambos jugadores | El motor no baja los Viewers de los dos a la vez. |
| BNC-T-0155 | Devolver Arma a la mano de su dueño · X carta mía (elegida) | «Devolver» solo mueve VTubers de la mesa. |
| BNC-T-0156 | Devolver Arma a la mano de su dueño · Todas mis cartas | «Devolver» solo mueve VTubers de la mesa. |
| BNC-T-0157 | Devolver Arma a la mano de su dueño · X carta al azar mía | «Devolver» solo mueve VTubers de la mesa. |
| BNC-T-0158 | Devolver Arma a la mano de su dueño · X carta del oponente (elegida) | «Devolver» solo mueve VTubers de la mesa. |
| BNC-T-0159 | Devolver Arma a la mano de su dueño · X carta al azar del oponente | «Devolver» solo mueve VTubers de la mesa. |
| BNC-T-0160 | Devolver Arma a la mano de su dueño · Todas las cartas del oponente | «Devolver» solo mueve VTubers de la mesa. |
| BNC-T-0161 | Devolver Escenario a la mano de su dueño · X carta mía (elegida) | «Devolver» solo mueve VTubers de la mesa. |
| BNC-T-0162 | Devolver Escenario a la mano de su dueño · Todas mis cartas | «Devolver» solo mueve VTubers de la mesa. |
| BNC-T-0163 | Devolver Escenario a la mano de su dueño · X carta al azar mía | «Devolver» solo mueve VTubers de la mesa. |
| BNC-T-0164 | Devolver Escenario a la mano de su dueño · X carta del oponente (elegida) | «Devolver» solo mueve VTubers de la mesa. |
| BNC-T-0165 | Devolver Escenario a la mano de su dueño · X carta al azar del oponente | «Devolver» solo mueve VTubers de la mesa. |
| BNC-T-0166 | Devolver Escenario a la mano de su dueño · Todas las cartas del oponente | «Devolver» solo mueve VTubers de la mesa. |
| SHF-0167 | Barajar carta de mano al mazo de su dueño · X carta mía (elegida) | El motor no baraja cartas de la mano en el mazo. |
| SHF-0168 | Barajar carta de mano al mazo de su dueño · Todas mis cartas | El motor no baraja cartas de la mano en el mazo. |
| SHF-0169 | Barajar carta de mano al mazo de su dueño · X carta al azar mía | El motor no baraja cartas de la mano en el mazo. |
| SHF-0170 | Barajar carta de mano al mazo de su dueño · X carta del oponente (elegida) | El motor no baraja cartas de la mano en el mazo. |
| SHF-0171 | Barajar carta de mano al mazo de su dueño · X carta al azar del oponente | El motor no baraja cartas de la mano en el mazo. |
| SHF-0172 | Barajar carta de mano al mazo de su dueño · Todas las cartas del oponente | El motor no baraja cartas de la mano en el mazo. |
| SRH-R-0179 | Buscar en deck rival y enviar a Hiatus · X carta específica del deck rival | No se busca una carta concreta en el mazo rival. |
| SRH-R-0181 | Buscar en deck rival y enviar a Zona de Graduados · X carta específica del deck rival | No se destierran cartas del mazo rival. |
| SRH-R-0182 | Buscar en deck rival y enviar a Zona de Graduados · X carta al azar del deck rival | No se destierran cartas del mazo rival. |
| SRH-P-0185 | Buscar en tu deck y enviar a tu Hiatus · X carta específica de tu deck | No se busca una carta concreta para mandarla al Hiatus. |
| RDR-0183 | Redireccionar efecto oponente a carta/VTuber de tu campo · X carta/VTuber propio (elegido) | El motor no tiene cadena (respuestas apiladas que se resuelven al revés): un efecto no cambia de blanco (solo los ataques). |
| RDR-0184 | Redireccionar efecto oponente a carta/VTuber al azar de tu campo · X carta/VTuber propio al azar | El motor no tiene cadena (respuestas apiladas que se resuelven al revés): un efecto no cambia de blanco (solo los ataques). |
| RDR-0185 | Redireccionar efecto oponente a carta/VTuber del campo enemigo · X carta/VTuber enemigo (elegido) | El motor no tiene cadena (respuestas apiladas que se resuelven al revés): un efecto no cambia de blanco (solo los ataques). |
| RDR-0186 | Redireccionar efecto oponente a carta/VTuber al azar del campo enemigo · X carta/VTuber enemigo al azar | El motor no tiene cadena (respuestas apiladas que se resuelven al revés): un efecto no cambia de blanco (solo los ataques). |
| RDR-0187 | Redireccionar efecto de Canje (Talisman) oponente · 1 eslabón de Canje/Talisman en Cadena | El motor no tiene cadena (respuestas apiladas que se resuelven al revés): un efecto no cambia de blanco (solo los ataques). |
| RDR-0188 | Redireccionar efecto de VTuber / Arma / Escenario oponente · 1 eslabón de campo en Cadena | El motor no tiene cadena (respuestas apiladas que se resuelven al revés): un efecto no cambia de blanco (solo los ataques). |
| DCK-0247 | Deck de Facción (Doble Facción por VTuber Insignia) · 2 Facciones específicas (definidas por Insignia) | No hay VTuber Insignia ni mazos de doble facción. |
| TKN-0250 | Token Máximo Donador (X ATK / X DEF / X Salud) · 1 Token Máximo Donador (2/2/2) | Solo hay un token (1/1/1): faltan el 2/2/2 y el 3/3/3. |
| TKN-0251 | Token Moderador (X ATK / X DEF / X Salud) · 1 Token Moderador (3/3/3) | Solo hay un token (1/1/1): faltan el 2/2/2 y el 3/3/3. |
| EFF-0253 | Reflejo de daño · Oponente (PV) | No se devuelve el daño recibido. |
| EFF-0254 | Daño dividido (Split) · 2 o más objetivos | No se reparte un daño entre varios blancos. |
| EFF-0257 | Desarmar / Quitar Arma · 1 Arma equipada | No se le quita el Arma a un VTuber. |
| EFF-0260 | Reembolso / Cashback · Jugador propio | No se devuelven Viewers gastados. |
| EFF-0261 | Escudo de Burbuja (1 golpe) · 1 VTuber propio | No hay escudo que anule un golpe entero. |
| EXC-0272 | Disparador / Reacción: Al finalizar cadena · Carta o jugador disparador | El motor no tiene cadena (respuestas apiladas que se resuelven al revés). |
| STR-0273 | Hype Meter / Contador de Chat · Carta con Hype Meter | No hay contadores en las cartas. |
| STR-0274 | Modo Lento (Slow Mode) · Jugador rival | No se limita cuántas cartas juega el rival. |
| STR-0275 | Donación en Cadena (Chain Donate) · Jugador propio | El motor no tiene cadena (respuestas apiladas que se resuelven al revés). |
| STR-0278 | Subathon / Extensión de Turno · Efectos de duración | Los efectos no se alargan por Viewers ganados. |
| STR-0279 | Chat Tóxico / Debuff Global · VTubers enemigos | No hay auras que resten a los rivales. |
| STR-0280 | Emote Exclusivo (Sinergia Insignia) · VTuber Insignia | No hay VTuber Insignia. |
| ZON-0282 | Clonar efecto desde Hiatus · 1 Canje en Hiatus | No se copian Canjes del Hiatus. |
| ZON-0283 | Reciclaje de Arma desde Hiatus · 1 Arma en Hiatus | No se recuperan Armas del Hiatus. |
| ZON-0286 | Sello de Zona (Bloquear Hiatus) · Efectos desde Hiatus | No se bloquean los efectos que salen del Hiatus. |
| CMB-0288 | Golpe Preventivo (First Strike) · 1 VTuber propio | En un choque los dos se golpean a la vez: no hay golpe primero. |
| CMB-0290 | Transferencia de Stats (Baton Pass) · 1 VTuber propio | No se pasan los stats a otro VTuber al salir. |
| CMB-0293 | Daño perforante a Escenario · Escenario rival | Los Escenarios no reciben daño. |
| DCK-0295 | Robo en el turno rival · Jugador propio | Pide la excepción «Al finalizar cadena»: el motor no tiene cadena (respuestas apiladas que se resuelven al revés). |
| DCK-0296 | Límite de mano extendido · Jugador propio | El tope de mano es fijo. |
| ECO-0299 | Generador de Contadores de Hype · Carta con contadores | No hay contadores en las cartas. |
| ECO-0300 | Conversión PV -> Viewers · Jugador propio | No se pagan PV como coste. |
| ECO-0301 | Bloqueo de Negación (Spell Speed Lock) · Eslabón activo | El motor no tiene cadena (respuestas apiladas que se resuelven al revés). |
| ECO-0302 | Reinicio de OPT (Once Per Turn) · 1 VTuber propio | No se reinicia «Una vez por turno». |
| ECO-0303 | Copia de Cadena (Echo) · 1 Canje propio resuelto | El motor no tiene cadena (respuestas apiladas que se resuelven al revés). |
| EFF-0304 | Adivinar tope por tipo y robar/invocar a campo (Mazo propio (tope)) · Menú tipo de carta -> Mazo propio (tope) | No se adivina el tipo de la carta del tope. |
| EFF-0305 | Adivinar tope por tipo y robar/invocar a campo (Mazo rival (tope)) · Menú tipo de carta -> Mazo rival (tope) | No se adivina el tipo de la carta del tope. |
| EFF-0306 | Adivinar tope por tipo y robar/invocar a campo (Mazo propio o rival (tope)) · Menú tipo de carta -> Mazo propio o rival (tope) | No se adivina el tipo de la carta del tope. |
