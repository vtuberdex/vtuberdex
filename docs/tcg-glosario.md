# Glosario de habilidades del TCG y sus combinaciones

Fuente: la planilla `TCG_VTuber_Habilidades_Y_Combinaciones_Completas` que mandó mad el 2026-12-19. Tiene
56 filas (H-01 a H-56; H-37 y H-38 son las dos caras de «Copiar») y 1485 combinaciones de a dos
(P-0001 a P-1485 = C(55, 2), en el orden de la lista; en la hoja de combinaciones H-35 se llama «Prisa /
Carga»). El código vive en `lib/tcg/glosario.ts` (la tabla de abajo sale de ahí: si cambia una plantilla,
actualízala) y el mantenedor lo ofrece en «Partir del glosario», arriba del editor de habilidades.

## Cobertura

- **Habilidades:** 53 de 55 tienen plantilla en el motor (8 aproximadas). Sin soporte: 2.
- **Combinaciones:** 1378 de 1485 arman habilidades válidas (las otras 107 usan una de las 2 sin
  soporte). Cuando dos no caben en UNA habilidad (una continua, o dos momentos distintos como «Al atacar» y
  «Al ser atacado») salen como dos habilidades para la misma carta.

## Columnas comunes de la planilla

Todas las filas repiten las mismas opciones; en el formulario son menús, no habilidades:

| Columna | Valor en la planilla | Dónde está |
| --- | --- | --- |
| Alcance | Propio / Rival / Facción | Menú «A quién» (este VTuber, tus VTubers, rivales, tus otros VTubers de la facción) |
| Selección | A elección / Al azar / Condicional | «… que elija el jugador», «… al azar»; condicional = requisito Facción |
| Temporalidad | Instantáneo / Turno / Permanente / Aura | Efectos de una vez, «este turno», «mientras siga en mesa» y activador «Siempre» |
| Excepciones | HOPT | Activador «Una vez por turno» |
| | Coste vs Efecto | Sacrificio y Pagar Viewers como primer efecto |
| | No target | Shadowban / Mod Shield / Inmunidad |
| | Límite ±3 | No se impone: los números van de 1 a 9 como siempre |

## Lo nuevo en el motor (2026-12-19)

- **Robo de vida** (palabra clave, asignable y otorgable): el daño de combate que hace vuelve como PV a su controlador (H-46).
- **Al ser atacado** (activador) y **El VTuber que lo ataca** (alcance, también en «Al recibir daño» de un choque): Reacción de combate (H-47).
- **Tomar VTuber de la mano rival** (efecto): mira la mano rival y pone uno de Coste ≤ N en tu mesa; sigue siendo del rival (H-45).
- **Rescatar cartas desterradas** (efecto): del destierro a la mano o al mazo (H-50).
- **Debut otorgado**: «Dar palabra clave» ofrece Debut; quien lo recibe ataca ese mismo turno (H-35).

## Pedidos de Ritcher del 2026-12-20

- **Escenarios de facción:** auras continuas de Ataque, Defensa y Salud con «Solo a la facción». Se crea la
  habilidad «Siempre» (por ejemplo, «Tus VTubers de la facción X tienen +1 de Defensa») y se asigna al
  Escenario. Defensa y Salud se suman al entrar en el aura y se quitan al salir (la Salud no baja de 1).
- **Contra-efecto:** palabra clave de carta. Desde la mano, cuando el rival activa una habilidad o juega un
  Canje, su dueño elige si la descarta para anularlo (una vez por turno; la IA la usa en cuanto puede). Un
  Canje con solo Contra-efecto es válido.
- **Crear desde el glosario:** «Crear habilidad» guarda en el catálogo la habilidad o la combinación elegida
  sin pasar por el formulario, y «Crear las N habilidades base» agrega las del glosario que faltan. Las
  listas para asignar habilidades tienen buscador.
- **Redirección (H-55):** efecto «Desviar el ataque rival». Con un ataque rival en curso, el golpe va a otro
  VTuber tuyo (este, uno a tu elección o uno al azar; nunca al que ya iba). Sirve «Al ser atacado» o en una
  Clipped jugada en la respuesta, y también desvía un ataque a los PV. Los efectos rivales no cambian de blanco.

## Las 55 habilidades

| ID | Habilidad | Estado | Cómo nace en el mantenedor |
| --- | --- | --- | --- |
| H-01 | Robar | Exacta | Al entrar · Indie: Roba 1 carta. |
| H-02 | Descartar | Aproximada | Al entrar · Indie: El rival descarta 1 carta al azar. *(La plantilla hace descartar al rival al azar; el descarte propio a elección es el efecto «Descartar de tu mano».)* |
| H-03 | Buscar / Tutorizar | Exacta | Al entrar · Indie: Busca en tu mazo un VTuber a tu elección, añádelo a tu mano y baraja. |
| H-04 | Mirar / Scry | Aproximada | Al entrar · Indie: Mira las 3 primeras cartas de tu mazo y déjalas arriba en el orden que quieras o mándalas al fondo. *(Las que no quiere van al fondo del mazo, no al Hiatus.)* |
| H-05 | Reordenar tope (Stacking) | Exacta | Al entrar · Indie: Mira las 3 primeras cartas de tu mazo y déjalas arriba en el orden que quieras. |
| H-06 | Robar y descartar / Filtrar | Exacta | Al entrar · Indie: Roba 2 cartas y luego elige 2 cartas de tu mano para descartar. |
| H-07 | Moler (Mill) | Exacta | Al entrar · Indie: Manda las 2 primeras cartas del mazo rival al Hiatus. |
| H-08 | Reciclar | Exacta | Al entrar · Indie: Elige 2 cartas de tu Hiatus y devuélvelas a tu mazo (barajando). |
| H-09 | Mirar mano | Aproximada | Al entrar · Indie: Mira la mano del rival. *(Mira la mano; para que además descarte, súmale «El rival descarta al azar».)* |
| H-10 | Invocar / Poner en juego | Exacta | Al entrar · Indie: Elige un VTuber de Coste 3 o menos de tu mano y ponlo en juego gratis. |
| H-11 | Destruir / Enviar al Hiatus | Exacta | Al entrar · Indie: Manda al Hiatus a un VTuber rival a tu elección. |
| H-12 | Regresar a la mano / Al mazo | Exacta | Al entrar · Indie: Devuelve a un VTuber rival a tu elección arriba del mazo de su dueño. |
| H-13 | Subir carta del campo a la mano | Exacta | Al entrar · Indie: Devuelve a un VTuber rival a tu elección a la mano de su dueño. |
| H-14 | Barajar carta en juego | Exacta | Al entrar · Indie: Devuelve a un VTuber rival a tu elección al mazo de su dueño, barajándolo. |
| H-15 | Girar / Cambiar posición | Exacta | Al entrar · Indie: Gira a un VTuber rival a tu elección: queda agotado y no bloquea. |
| H-16 | Robar control | Exacta | Al entrar · Indie: Elige un VTuber rival de Coste 3 o menos y roba su control: pasa a tu mesa. |
| H-17 | Desterrar (Banish) | Exacta | Al entrar · Indie: Destierra a un VTuber rival a tu elección: sale del juego para siempre. |
| H-18 | Transformar / Evolucionar | Exacta | Una vez por turno · Indie: Transforma a este VTuber en otro de tu mano a tu elección, de Coste hasta 2 más. |
| H-19 | Modificar stats (ATK/DEF/Vida) | Exacta | Al entrar · Indie: Uno de tus VTubers a tu elección gana +1 de Ataque. |
| H-20 | Reducción de ATK letal | Exacta | Al entrar · Indie: Un VTuber rival a tu elección pierde 2 de Ataque; con 0, va al Hiatus. |
| H-21 | Reducción ATK escalada por facción | Exacta | Al entrar · Indie: Un VTuber rival a tu elección pierde 1 de Ataque por cada VTuber de su facción en tu mesa (este incluido); con 0, va al Hiatus. |
| H-22 | Daño directo | Exacta | Al entrar · Indie: El rival pierde 2 PV. |
| H-23 | Curar / Recuperar | Exacta | Al entrar · Indie: Cura 2 de Salud a uno de tus VTubers a tu elección (sin pasar de su máximo). |
| H-24 | Inmunidad por tipo de carta | Exacta | Siempre · Indie: Este VTuber no puede ser afectado por efectos de Canjes. |
| H-25 | Inmunidad por facción | Exacta | Siempre · Indie: Este VTuber no puede ser afectado por efectos de VTubers de una facción. |
| H-26 | Arrollar (Daño excedente) | Exacta | Al entrar · Indie: Este VTuber gana Arrollar. |
| H-27 | Aceleración (Ramp) | Exacta | Al entrar · Indie: Tu contador de Viewers sube 1 para siempre. |
| H-28 | Reducción de coste | Exacta | Una vez por turno · Indie: Tu próxima carta de este turno cuesta 1 Viewer menos. |
| H-29 | Impuesto / Encarecimiento | Exacta | Al entrar · Indie: En su próximo turno, las cartas del rival cuestan 1 Viewer más. |
| H-30 | Drenar / Robar Viewers | Exacta | Al entrar · Indie: Ganas 1 Viewer y el rival empieza su próximo turno con 1 menos. |
| H-31 | Anular / Cancelar | Exacta | Al entrar · Indie: Anula el próximo Canje o habilidad que active el rival antes del final de su próximo turno. |
| H-32 | Restringir / Bloquear | Exacta | Al entrar · Indie: El rival no puede atacar en su próximo turno. |
| H-33 | Provocación / Guardia | Exacta | Al entrar · Indie: Este VTuber gana Guardia hasta tu próximo turno. |
| H-34 | Ataque múltiple | Exacta | Al atacar · Indie: Este VTuber gana Ataque doble (ataca 2 veces por turno) este turno. |
| H-35 | Debut | Exacta | Al entrar · Indie: Este VTuber gana Debut: puede atacar este turno. |
| H-36 | Intercambio / Sacrificio | Exacta | Una vez por turno · Indie: Como coste, elige otro de tus VTubers y mándalo al Hiatus; sin él, no pasa nada más. Roba 2 cartas. |
| H-37, H-38 | Copiar | Aproximada | Al entrar · Indie: Elige un VTuber en mesa y copia sus stats impresos y sus habilidades. *(Copia a la vez los stats impresos y las habilidades, y dura mientras siga en mesa (no un turno).)* |
| H-39 | Recurrencia / Rescate | Exacta | Al entrar · Indie: Elige 1 carta de tu Hiatus y devuélvela a tu mano. |
| H-40 | Disparadores (Al entrar/atacar/Hiatus) | Exacta | Al ir al Hiatus · Indie: Roba 1 carta. |
| H-41 | Ceguera | Exacta | Al entrar · Indie: Ceguera: el rival juega con la mano a oscuras hasta el final de su próximo turno. |
| H-42 | Carta Sellada | Exacta | Al entrar · Indie: Sella a un VTuber rival a tu elección hasta el final de su próximo turno: no ataca, no bloquea ni usa habilidades. |
| H-43 | Parálisis | Exacta | Al entrar · Indie: Paraliza a un VTuber rival a tu elección hasta el final de su próximo turno: no ataca ni bloquea. |
| H-44 | Robar control (Temporal / Permanente) | Aproximada | Al entrar · Indie: Elige un VTuber rival de Coste 3 o menos y tómalo prestado hasta el final del turno; puede atacar. *(La plantilla es la temporal (hasta fin de turno); la permanente es «Robar control».)* |
| H-45 | Mirar mano y tomar control / invocar | Exacta | Al entrar · Indie: Mira la mano del rival, elige un VTuber de Coste 3 o menos y ponlo gratis en tu mesa (al salir, vuelve al Hiatus de su dueño). |
| H-46 | Drenaje de Vida (al atacar/dañar) | Aproximada | Al entrar · Indie: Este VTuber gana Robo de vida. *(Recupera en PV todo el daño de combate que hace; el daño de efectos no cuenta.)* |
| H-47 | Reacción de combate (Destruir atacante/bloqueador) | Exacta | Al ser atacado · Indie: Manda al Hiatus al VTuber que lo ataca. |
| H-48 | Contra-efecto por descarte (Hand Trap) | Aproximada | Al entrar · Indie: Anula el próximo Canje o habilidad que active el rival antes del final de su próximo turno. *(El de verdad es la palabra clave Contra-efecto en la carta (desde la mano, la descartas para anular lo que activa el rival). Esta plantilla es la versión habilidad: deja una anulación lista.)* |
| H-49 | Invocar desde el Hiatus | Exacta | Al entrar · Indie: Elige un VTuber de Coste 3 o menos de tu Hiatus y ponlo en juego gratis. |
| H-50 | Rescate desde el Destierro | Exacta | Al entrar · Indie: Elige 1 carta tuya desterrada y devuélvela a tu mano. |
| H-51 | Invocar desde el Mazo | Exacta | Al entrar · Indie: Elige un VTuber de Coste 3 o menos de tu mazo y ponlo en juego gratis. |
| H-52 | Vínculo de Arma al Hiatus (Portador) | Sin soporte | Las Armas no disparan nada al ir al Hiatus y el motor no sabe buscar «a su portador». |
| H-53 | Aura de Escenario por Facción | Exacta | Siempre · Indie: Tus VTubers tienen +1 de Ataque. Tus VTubers tienen +1 de Defensa. |
| H-54 | Escudo / Barrera Temporal | Exacta | Al entrar · Indie: Uno de tus VTubers a tu elección gana +2 de Defensa hasta tu próximo turno. |
| H-55 | Redirección de Objetivo / Daño | Aproximada | Al ser atacado · Indie: Si el rival te está atacando, el ataque va a uno de tus VTubers a tu elección en su lugar. *(Desvía ataques (Al ser atacado o con una Clipped en la respuesta); los efectos rivales no cambian de blanco.)* |
| H-56 | Sacrificio Preventivo (Escudo de Mesa) | Sin soporte | El motor no tiene efectos de reemplazo («en lugar de…»). |
