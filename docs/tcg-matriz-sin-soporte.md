# Matriz TCG: habilidades sin soporte y aproximadas

Generado al cargar la matriz de Ritcher Code (`matriz-tcg-vtuberdex.xlsx`, 2026-12-17) en `lib/tcg/habilidades-matriz.ts`.

- Habilidades cargadas: **1420** en **844** cartas (las 14 protegidas no se tocan).
- Aproximadas (cargadas, pero el motor hace algo parecido y no idéntico): **613**.
- Sin soporte (NO cargadas; la carta conserva la otra habilidad o, si no le queda ninguna, la generada): **326**.

Para rehacer una a mano: mantenedor → «Habilidades TCG» → asignar a la carta. Lo asignado ahí manda sobre la matriz.

## Sin soporte, por patrón

| Patrón | Habilidades |
|---|---|
| otorgar_provocacion | 40 |
| condicional | 37 |
| otorgar_guardia | 26 |
| contador | 22 |
| ataque_doble | 16 |
| copiar_temporal | 15 |
| entrar_boca_abajo | 12 |
| buscar_filtrado | 7 |
| destruir_por_stat | 7 |
| por_cada | 6 |
| volver_a_mesa_desde_hiatus | 6 |
| filtro_coste | 5 |
| reemplazo_destruccion | 5 |
| regresar_a_mesa | 5 |
| copiar_stat | 5 |
| volver_a_mesa | 5 |
| token_personalizado | 4 |
| cegar_carta_mesa | 4 |
| otorgar_arrollar | 3 |
| revivir_propio | 3 |
| copiar_nombre | 3 |
| buscar_carta_nombrada | 3 |
| arrollar | 3 |
| copiar_texto_temporal | 3 |
| buscar_por_nombre | 3 |
| defensa_temporal | 3 |
| revivir_a_mesa | 3 |
| elegir_modo | 2 |
| filtro_ataque | 2 |
| filtro_vida | 2 |
| tomar_control_prolongado | 2 |
| invocar_escenario | 2 |
| destruir_por_defensa | 2 |
| eleccion_modal | 2 |
| tipo_carta_desconocido | 2 |
| cegar_mesa | 2 |
| invocar_con_vida_reducida | 2 |
| adivinar | 2 |
| no_atacable | 2 |
| inmunidad_temporal | 2 |
| una_vez_por_partida | 2 |
| token_copia | 2 |
| anular_selectivo | 2 |
| bloquear_arma | 1 |
| filtro_girado | 1 |
| restringir_revivir | 1 |
| copiar_parcial | 1 |
| ataque_temporal_extendido | 1 |
| buscar_subtipo | 1 |
| boca_abajo_rival | 1 |
| elegir_faccion | 1 |
| eleccion_rival | 1 |
| boca_abajo_propio | 1 |
| pagar_vida | 1 |
| tomar_control_no_vtuber | 1 |
| anular_retroactivo | 1 |
| mirar_y_tomar | 1 |
| manipular_mano_rival | 1 |
| inmunidad_dinamica | 1 |
| silenciar_vtuber | 1 |
| no_objetivo | 1 |
| ataque_hasta_proximo_turno | 1 |
| otorgar_prisa | 1 |
| mano_rival_al_mazo | 1 |
| impuesto_selectivo | 1 |
| proteger_carta_mano | 1 |
| token_equipable | 1 |
| token_no_vtuber | 1 |
| jugar_escenario_gratis | 1 |
| destruir_arma_escenario | 1 |
| anular_ataque | 1 |
| impuesto_ataque | 1 |
| token_stats_variables | 1 |
| nombrar_carta | 1 |
| desterrar_al_morir | 1 |
| bloquear_retirada | 1 |
| objetivo_danado | 1 |
| silenciar | 1 |
| limpiar_estado | 1 |
| sustituir_destruccion | 1 |
| invocar_coste_relativo | 1 |
| controlar_arma | 1 |
| destruir_relativo | 1 |

## Aproximadas, por patrón

| Patrón | Habilidades |
|---|---|
| token_personalizado | 76 |
| token_generico | 42 |
| condicional | 33 |
| filtro_coste | 22 |
| token_nombrado | 21 |
| objetivo_atacante | 14 |
| volver_a_mano_propio | 14 |
| descuento_por_tipo | 12 |
| defensa_temporal | 12 |
| objetivo_combate | 12 |
| descarte_elegido | 10 |
| ceguera_parcial | 9 |
| copiar_temporal | 8 |
| buscar_filtrado | 8 |
| filtro_ataque | 7 |
| mirar_y_tomar | 7 |
| tomar_control_por_atk | 7 |
| aura_tokens | 7 |
| arrollar | 7 |
| regresar_a_mano | 6 |
| filtro_busqueda | 6 |
| mismo_objetivo | 6 |
| excluir_fuente | 6 |
| inmunidad_faccion_cartas | 6 |
| otorgar_arrollar | 5 |
| descuento_global | 5 |
| buscar_subtipo | 5 |
| buscar_cualquier_carta | 5 |
| sacrificar_token | 5 |
| copia_temporal | 5 |
| aura_excluir_fuente | 5 |
| ataque_doble | 4 |
| inmunidad_solo_rival | 4 |
| poner_en_juego_desde_mazo | 4 |
| objetivo_cualquiera | 4 |
| descuento_filtrado | 4 |
| elegir_modo | 4 |
| inmunidad_rival | 4 |
| girar_hasta_proximo_turno | 4 |
| vtuber_atacado | 4 |
| token_con_guardia | 4 |
| activador_continua | 4 |
| ceguera_a_carta | 4 |
| aura_faccion_nombrada | 4 |
| objetivo_atacado | 4 |
| tope_stat | 4 |
| recuperarse_a_si_mismo | 4 |
| aura_otros_propios | 3 |
| mirar_tope_fijo | 3 |
| desterrar_cualquier_hiatus | 3 |
| no_atacar | 3 |
| otro_propio_elegido | 3 |
| objetivo_carta | 3 |
| filtro_descuento | 3 |
| contador | 3 |
| buscar_por_faccion | 3 |
| anular_elegido | 3 |
| filtro_faccion | 3 |
| anular_inmediato | 3 |
| buscar_por_coste | 3 |
| objetivo_carta_en_juego | 3 |
| prestar_por_ataque | 3 |
| buscar_carta_faccion | 3 |
| dormir | 3 |
| descarte_aleatorio_propio | 2 |
| anular | 2 |
| objetivos_distintos | 2 |
| copiar_solo_stats | 2 |
| tope | 2 |
| sellar_sin_bloqueo | 2 |
| solo_no_atacar | 2 |
| anular_filtrado | 2 |
| volver_a_mano | 2 |
| boca_abajo | 2 |
| impuesto_filtrado | 2 |
| descuento_todas | 2 |
| tope_ataque | 2 |
| mirar_tope_limite | 2 |
| elegir_del_tope | 2 |
| destruir_por_defensa | 2 |
| revivir_a_mesa | 2 |
| defensa_condicional | 2 |
| filtro_subtipo | 2 |
| recuperar_carta_faccion | 2 |
| mirar_tope_solo | 2 |
| buscar_en_tope | 1 |
| salud_temporal | 1 |
| buscar_varios_tipos | 1 |
| elegir_mazo | 1 |
| ataque_temporal_extendido | 1 |
| coste_opcional | 1 |
| perder_vida | 1 |
| buscar_a_mesa | 1 |
| aura_defensa | 1 |
| bonus_proxima_carta | 1 |
| hasta_n | 1 |
| boca_abajo_rival | 1 |
| desterrar_hiatus_cualquiera | 1 |
| faccion_nombrada | 1 |
| mirar_y_moler | 1 |
| coste_descartar | 1 |
| invocar_por_atk | 1 |
| limite_efectos | 1 |
| bonus_al_enderezar | 1 |
| filtro_tipo_vtuber | 1 |
| ataque_temporal_prolongado | 1 |
| filtro_hiatus | 1 |
| mirar_tope_limitado | 1 |
| aura_filtro_tipo | 1 |
| eleccion_modal | 1 |
| tope_acumulado | 1 |
| invocar_filtrado | 1 |
| coste_carta | 1 |
| otros_propios | 1 |
| aura_filtrada | 1 |
| otro_elegido | 1 |
| ocultar_boca_abajo | 1 |
| prisa | 1 |
| modificador_al_invocar | 1 |
| requisito_arma | 1 |
| alcance_faccion_nombrada | 1 |
| alcance_cualquiera | 1 |
| objetivo_compartido | 1 |
| inmunidad_parcial | 1 |
| sacrificarse | 1 |
| buscar_otra_faccion | 1 |
| filtro_tipo_hiatus | 1 |
| otorgar_provocacion | 1 |
| rejugar_mismo_coste | 1 |
| impuesto_por_tipo | 1 |
| inmunidad_robar_control | 1 |
| sellar_prestado | 1 |
| buscar_por_nombre | 1 |
| girar_prolongado | 1 |
| pagar_vida | 1 |
| conteo_faccion_incluye_fuente | 1 |
| ignorar_impuesto | 1 |
| devolver_cualquier_carta | 1 |
| descuento_multiple | 1 |
| descarte_como_coste | 1 |
| hasta_n_objetivos | 1 |
| restriccion_atacar_dueno | 1 |
| reciclar_tipo | 1 |
| fondo_obligatorio | 1 |
| desterrarse | 1 |
| invocar_token | 1 |
| impuesto_condicional | 1 |
| invocar_faccion | 1 |

## Detalle: sin soporte

| Carta | Cuál | Disparador | Texto de la matriz | Patrón | Por qué |
|---|---|---|---|---|---|
| 3lPantuflas.exe | Indie | Al entrar | Toma control de 1 Arma o Escenario rival de coste 2 o menos hasta fin de turno. | tomar_control_no_vtuber | tomar_prestado solo toma VTubers, no Armas ni Escenarios. |
| 4ᖾɾɩ | Facción | Al atacar | Destruye 1 VTuber rival con Vida 2 o menos y cura 2 de Vida a sí misma. | destruir_por_stat | Destruir filtra por Ataque, no por Vida. |
| 5queeker | Facción | Al inicio de tu turno | Si tienes 7+ Viewers, toma el control de un VTuber rival de coste 2 o menos. | condicional | Requiere 7 o más Viewers. |
| Adallya | Facción | Una vez por turno | Copia las stats de un VTuber aliado hasta el final del turno. | copiar_temporal | Copiar stats de un aliado solo hasta fin de turno. |
| Adeline Black | Indie | Al entrar | Busca 1 carta Canción en tu mazo. | buscar_filtrado | Buscar no filtra por subtipo Canción y no se sabe a qué tipo de carta corresponde. |
| Adri purplewalker | Facción | Al ir al Hiatus | La primera vez, regresa a la mesa con +1 DEF. | regresar_a_mesa | El motor no devuelve VTubers del Hiatus a la mesa. |
| Aika Elentari | Facción | Al inicio de tu turno | Mira la mano rival y devuelve 1 carta de ella a su mazo. | manipular_mano_rival | El motor no devuelve cartas de la mano rival a su mazo. |
| Akami Chiyo | Facción | Al atacar | Tras su primer ataque puede atacar otra vez este turno y drena 1 Viewer del rival. | ataque_doble | Preparar en cada ataque daría ataques ilimitados. |
| Akari Neon | Indie | Al entrar | Gana Provocación hasta tu próximo turno. | otorgar_provocacion | El motor no tiene Provocación. |
| Aki Chan | Indie | Al entrar | Busca 1 carta Canción en tu mazo. | buscar_filtrado | Buscar no filtra por subtipo Canción y no se sabe a qué tipo de carta corresponde. |
| Aki.Kore__Mk | Facción | Al atacar | Gana +1 ATK este turno por cada VTuber Primal Monarch en tu Hiatus (máx. +3). | contador | Bonus de ATK según Primal Monarch en el Hiatus. |
| Akumu | Indie | Al entrar | Gana Guardia: los ataques rivales deben ir primero a este VTuber. | otorgar_guardia | Obligar a atacar primero a este VTuber. |
| AleushaArt | Facción | Al atacar | Toma el control del VTuber atacado si está dañado hasta fin de turno; queda Sellado. | condicional | Tomar el control del atacado solo si está dañado, y Sellarlo, no existe. |
| Alice Reyeto | Facción | Al ir al Hiatus | Vuelve a mesa al inicio de tu próximo turno con -1 ATK. | volver_a_mesa | No hay forma de que la fuente vuelva a mesa desde el Hiatus. |
| AlitzelVT | Facción | Al ir al Hiatus | Invoca 1 token versión suya que copia el texto de un VTuber aliado. | token_copia | No existen tokens que copien el texto de otro VTuber. |
| Alpaca Cosmic | Facción | Al ir al Hiatus | Paga 2 Viewers: regresa a mesa al inicio de tu próximo turno. | volver_a_mesa | No hay forma de que la fuente vuelva a mesa desde el Hiatus. |
| Altema | Facción | Al inicio de tu turno | Gana +1 ATK y +1 DEF por cada 3 Viewers que tengas este turno (máx. +3). | por_cada | El motor no escala bonus por cantidad de Viewers. |
| Amaris MoonVT | Indie | Al entrar | Copia el ATK y la Vida de 1 VTuber en juego. | copiar_parcial | copiar del motor copia todos los stats y habilidades, no solo ATK y Vida. |
| Ameliianaa | Facción | Al atacar | Si destruye a un VTuber, destiérralo y Drena 1 Viewer. | condicional | Todo el efecto depende de una condición que el motor no comprueba. |
| AnesragaVT | Facción | Siempre (continua) | Mientras el Pandita esté en mesa, tus otros VTubers de la facción ganan +1 ATK. | condicional | El aura depende de que el token Pandita siga en mesa; el motor no tiene condiciones. |
| Ange Silk | Facción | Al inicio de tu turno | Si está dormida, gana Provocación y +1 Defensa hasta tu próximo turno. | otorgar_provocacion | El motor no tiene Provocación. |
| Anny Sooul | Facción | Una vez por turno | Ganas 1 Viewer por cada VTuber aliado que haya atacado este turno (máx. 2). | contador | Viewers según aliados que atacaron. |
| Anyelou | Indie | Al entrar | Gana Provocación hasta tu próximo turno. | otorgar_provocacion | El motor no tiene Provocación. |
| Are_XZX | Facción | Al inicio de tu turno | Gana +1 ATK por cada VTuber aliado en mesa hasta fin de turno (máx. +3). | contador | Bonus de ATK según aliados en mesa. |
| Arfoxer | Indie | Al entrar | Gana Guardia: los ataques rivales deben ir primero a este VTuber. | otorgar_guardia | Obligar a atacar primero a este VTuber. |
| Arrocin | Indie | Al entrar | Gana Guardia. | otorgar_guardia | El motor no tiene la palabra clave Guardia. |
| Arthur Dreamur | Facción | Al ir al Hiatus | Paga 2 Viewers: regresa a mesa con +1 ATK. | volver_a_mesa | No hay forma de que la fuente vuelva a mesa desde el Hiatus. |
| Arzo 19 Art | Facción | Al atacar | Destruye 1 Arma o VTuber Máquina rival con DEF 2 o menos. | destruir_por_defensa | destruir filtra por Ataque, no por Defensa, y no afecta Armas. |
| Asriel Shirotoshi | Indie | Al entrar | Invoca 1 token Artefacto Tecnológico. | token_no_vtuber | Los tokens son VTubers 1/1/1; no hay tokens Artefacto. |
| Aurora Atria | Facción | Una vez por turno | Anula 1 efecto rival si adivinas su tipo de carta; si fallas, ganas 1 Viewer. | adivinar | El motor no tiene efectos de adivinar el tipo de carta. |
| Aurum Dola | Indie | Al entrar | Gana Provocación hasta tu próximo turno. | otorgar_provocacion | El motor no tiene Provocación. |
| Automanyaco | Facción | Al ir al Hiatus | Vuelve a la mesa con -1 ATK (máx. 9 veces por partida). | volver_a_mesa_desde_hiatus | Vuelve del Hiatus a la mesa con -1 ATK. |
| Automanyaco | Indie | Al entrar | Gana Guardia: los ataques rivales deben ir primero a este VTuber. | otorgar_guardia | Obligar a atacar primero a este VTuber. |
| Ayaka Zaphyr | Facción | Al atacar | Si el VTuber atacado va al Hiatus, destiérralo. | desterrar_al_morir | No existe desterrar al VTuber que va al Hiatus por el ataque. |
| Azu Night | Facción | Al recibir daño | Gana +2 Ataque hasta el final de tu próximo turno. | ataque_hasta_proximo_turno | Como permanente se acumularía en cada daño recibido. |
| Azura Chilla | Facción | Al atacar | Puede atacar una vez más este turno. | ataque_doble | Preparar al atacar se repetiría en cada ataque; no hay un único ataque extra. |
| BatiiVT | Facción | Al inicio de tu turno | Gana 1 Viewer por cada token que controles (máx. 2). | contador | Cuenta tokens en mesa; el motor no escala por cantidad. |
| BennySandia | Indie | Al entrar | Elige 1: gana +1 ATK o +2 Vida. | elegir_modo | El motor no tiene efectos modales (elige uno). |
| Blau Seiker | Facción | Al ir al Hiatus | Paga 2 de Vida: al inicio de tu próximo turno regresa a la mesa con +2 ATK. | revivir_propio | El motor no devuelve a la mesa a la propia fuente desde el Hiatus. |
| BreadTheMaria | Facción | Una vez por turno | Sacrifica 1 Panda Rojo: inflige 3 de daño a un VTuber rival o Tsukiko gana +3 DEF. | elegir_modo | El motor no tiene efectos modales ni sacrificio de un token concreto. |
| Buucita | Facción | Al ir al Hiatus | Pon en mesa un token que copia texto y stats de 1 VTuber en juego. | token_copia | No hay tokens que copien a otro VTuber. |
| Calebot Croissant | Facción | Al recibir daño | Anula 1 efecto que lo destruiría o devolvería al mazo (una vez por partida). | reemplazo_destruccion | No hay efectos que reemplacen la destrucción. |
| Calebot Croissant | Indie | Al entrar | Elige 1 carta de tu mano: el rival no puede verla ni elegirla con efectos. | proteger_carta_mano | No se puede ocultar una carta de la mano a efectos rivales. |
| Calyx Seiran | Facción | Al atacar | Regresa 1 VTuber rival de coste 2 o menos a la mano de su dueño. | filtro_coste | Devolver no filtra por coste. |
| Camy Kaiser | Indie | Al entrar | Gana Provocación y +1 DEF. | otorgar_provocacion | El motor no tiene Provocación. |
| Candy Onion | Facción | Al ir al Hiatus | Al inicio de tu próximo turno, regresa a la mesa. | regresar_a_mesa | El motor no devuelve la carta a la mesa en un turno posterior. |
| Captain Rider Horoobi | Facción | Al atacar | Gana +2 ATK y Arrollar este combate. | otorgar_arrollar | El motor no tiene la palabra clave Arrollar. |
| CharroNegroVT | Facción | Al atacar | El rival elige: te da 2 Viewers o descarta 2 cartas. | eleccion_rival | El motor no deja al rival elegir entre dos castigos. |
| Cheemy Full | Facción | Al atacar | Puede atacar otra vez; el segundo golpe reduce 1 el ATK del defensor. | ataque_doble | Preparar al atacar se repetiría en cada ataque; no hay un único ataque extra. |
| Cherimint | Indie | Al entrar | Elige 1 VTuber rival: no puede regresar a la mano ni retirarse mientras ella esté en mesa. | bloquear_retirada | No existe impedir que un VTuber vuelva a la mano o se retire. |
| Chery! | Facción | Al inicio de tu turno | Tus VTubers que entren este turno ganan Prisa y +1 ATK. | otorgar_prisa | No se puede dar Prisa a VTubers que entren después. |
| Chia Nyakami | Indie | Al entrar | Gana Provocación hasta tu próximo turno. | otorgar_provocacion | El motor no tiene Provocación. |
| Ciner𖹭sa | Indie | Al entrar | Ceguera sobre esta carta hasta que ataque. | cegar_mesa | El motor no oculta una carta propia en mesa. |
| Cinnal | Indie | Al entrar | Copia el Ataque y la Defensa de un VTuber en juego. | copiar_stat | Copiar toma también Salud y habilidades, no solo Ataque y Defensa. |
| Cister Violet | Facción | Al atacar | El VTuber atacado no puede activar habilidades hasta el fin de su próximo turno. | silenciar_vtuber | No hay efecto que solo impida usar habilidades a un VTuber; sellar también impide atacar y bloquear. |
| CloserGrind | Facción | Al atacar | Si destruye al VTuber defensor, destiérralo y gana 1 Viewer. | condicional | El motor no comprueba si destruyó al defensor ni lo destierra. |
| Codicius Code | Facción | Al inicio de tu turno | Si tienes 7 o más Viewers, toma control permanente de 1 VTuber rival de coste 2 o menos. | condicional | Requiere 7 o más Viewers; sin la condición robar control cada turno cambiaría la carta. |
| Compadrito0088 | Indie | Al entrar | Copia las stats de un VTuber en mesa hasta el final del turno. | copiar_temporal | Copiar stats de un VTuber solo hasta fin de turno. |
| CoquitaStarVT | Indie | Al entrar | Entra boca abajo hasta que ataque y el rival descarta 1 carta al azar. | entrar_boca_abajo | El motor no permite entrar boca abajo. |
| CorrTheory | Indie | Al entrar | Gana Guardia: los ataques rivales deben ir primero a este VTuber. | otorgar_guardia | Obligar a atacar primero a este VTuber. |
| Crepto16 | Facción | Al atacar | Si ataca a un VTuber con su mismo ATK o menos, lo envía al Hiatus. | destruir_relativo | Destruir según el ATK propio. |
| Crylent_Z | Facción | Una vez por turno | Copia el texto de otro VTuber en mesa hasta el final del turno. | copiar_temporal | Copiar el texto de otro VTuber solo hasta fin de turno. |
| Crylent_Z | Indie | Al entrar | Aplica Ceguera a 1 carta rival en mesa. | cegar_carta_mesa | Ceguera sobre una carta rival en mesa. |
| Cuyvestre | Indie | Al entrar | Gana Guardia: los ataques rivales deben ir primero a este VTuber. | otorgar_guardia | Obligar a atacar primero a este VTuber. |
| Dainy Tayakana | Facción | Al ir al Hiatus | Paga 2 Viewers: vuelve del Hiatus a la mesa con +1 ATK. | volver_a_mesa_desde_hiatus | Pagar para volver del Hiatus a la mesa. |
| DarkcoreT | Facción | Una vez por turno | Copia las stats de otro VTuber aliado en mesa hasta el final del turno. | copiar_temporal | Copiar stats de un aliado solo hasta fin de turno. |
| DarKFoxVT | Indie | Al entrar | Gana Guardia: los ataques rivales deben ir primero a este VTuber. | otorgar_guardia | Obligar a atacar primero a este VTuber. |
| Darklobo117 | Facción | Al recibir daño | Gana +2 ATK hasta el fin de tu próximo turno. | ataque_temporal_extendido | El motor no tiene ATK que dure hasta tu próximo turno; temporal no sirve en el turno rival. |
| Darklobo117 | Indie | Al entrar | Gana Guardia. | otorgar_guardia | El motor no tiene la palabra clave Guardia. |
| DarkussChara | Facción | Al inicio de tu turno | Gana +1 ATK permanente (máx. +3) y Arrollar. | otorgar_arrollar | El motor no tiene la palabra clave Arrollar. |
| Desmond Graves | Indie | Al entrar | Entra boca abajo y roba 1 carta; no puede ser elegido hasta que lo voltees. | entrar_boca_abajo | El motor no hace entrar cartas boca abajo ni inelegibles. |
| Don Jaibo | Indie | Al entrar | Gana Provocación. | otorgar_provocacion | El motor no tiene Provocación. |
| Doom Jelly | Indie | Al entrar | Los efectos rivales que saquen cartas del Hiatus cuestan 1 Viewer más hasta tu próximo turno. | impuesto_selectivo | El impuesto no distingue efectos que saquen cartas del Hiatus. |
| Drako Fallen | Facción | Al atacar | Tras su primer ataque puede atacar otra vez este turno y Drena 1 Viewer. | ataque_doble | Preparar en cada ataque daría ataques ilimitados. |
| DraxMaker | Indie | Al entrar | Aplica Ceguera a 1 carta rival en mesa hasta tu próximo turno. | cegar_carta_mesa | Ceguera sobre una carta rival en mesa. |
| Dumyh Dum | Facción | Al atacar | Si el VTuber atacado tiene 2 de Vida o menos, envíalo al Hiatus. | filtro_vida | El motor no destruye según la Vida del objetivo. |
| Dumyh Dum | Indie | Al entrar | Copia el nombre y efecto de 1 VTuber rival en juego hasta fin de turno. | copiar_temporal | copiar del motor es permanente e incluye stats; aquí nombre y efecto hasta fin de turno. |
| EdduardRisk Game | Facción | Al recibir daño | Gana +1 DEF por cada otro VTuber aliado hasta tu próximo turno (máx. +3). | contador | El motor no cuenta cartas para escalar el efecto. |
| EdduardRisk Game | Indie | Al entrar | Gana Guardia. | otorgar_guardia | El motor no tiene la palabra clave Guardia. |
| El Tio Sting | Facción | Al atacar | Copia el efecto de 1 VTuber de cualquier Hiatus hasta fin de turno. | copiar_temporal | copiar del motor es permanente e incluye stats; aquí solo el efecto hasta fin de turno. |
| Emikukis | Indie | Al entrar | Gana Provocación hasta tu próximo turno. | otorgar_provocacion | El motor no tiene Provocación. |
| EnderTuki | Facción | Al ir al Hiatus | Pon en juego 1 token Prototipo que copia el texto de esta carta con ATK -1. | token_personalizado | El motor no crea tokens que copien el texto de una carta. |
| Erkendir von Darkclaw | Facción | Al ir al Hiatus | Vuelve a la mesa con 1 Vida. | revivir_propio | El motor no devuelve a la mesa a la propia fuente desde el Hiatus. |
| EXENTASER | Indie | Al entrar | El rival no puede poner VTubers en juego desde su Hiatus hasta tu próximo turno. | restringir_revivir | El motor no puede impedir poner VTubers en juego desde el Hiatus. |
| ExeRerVT | Facción | Al inicio de tu turno | Sacrifica 1 VTuber propio o pierde 2 Vida; si sacrificas, gana +2 ATK. | eleccion_modal | El motor no permite elegir entre sacrificar o perder vida. |
| Eyra Flamenko | Indie | Al entrar | Gana Provocación y +1 DEF. | otorgar_provocacion | El motor no tiene Provocación. |
| Faceless One | Indie | Al entrar | Gana Provocación hasta tu próximo turno. | otorgar_provocacion | El motor no tiene Provocación. |
| FShiro | Indie | Al entrar | Gana Guardia. | otorgar_guardia | El motor no tiene la palabra clave Guardia. |
| Funny Pink | Indie | Al entrar | Busca 1 carta Cupido y ponla en tu mano. | buscar_por_nombre | No se puede buscar una carta por nombre (Cupido). |
| Gabuto | Indie | Al entrar | Gana Provocación hasta tu próximo turno. | otorgar_provocacion | El motor no tiene Provocación. |
| Gamz Botones | Facción | Una vez por turno | Si controlas al Tomate Guardián, toma control de 1 VTuber rival con DEF 1 o menos hasta fin de turno. | condicional | Todo el efecto depende de una condición que el motor no comprueba. |
| GelPatLu | Facción | Al inicio de tu turno | Si controlas 2 o más Copetones, roba 1 carta y ganas 1 Viewer temporal. | condicional | Todo el efecto depende de controlar 2 o más Copetones. |
| GeragerVT | Indie | Al entrar | Gana Provocación y +1 DEF. | otorgar_provocacion | El motor no tiene Provocación. |
| Ghoshiro Fuwashi | Facción | Al ir al Hiatus | Destruye 1 VTuber rival dañado. | objetivo_danado | Solo puede apuntar a un VTuber rival dañado. |
| Ginabelle vtuber | Indie | Al entrar | Gana Provocación hasta tu próximo turno. | otorgar_provocacion | El motor no tiene Provocación. |
| Glorita Pantherae | Facción | Al atacar | Si destruye al VTuber atacado, el daño sobrante va al jugador rival. | arrollar | El motor no tiene daño sobrante al jugador. |
| Godty | Facción | Una vez por turno | Sacrifica 1 token o VTuber Animal propio: pon en juego 1 token Jericho 3/2 con Prisa. | token_personalizado | El token 3/2 con Prisa no existe; el motor solo crea tokens 1/1/1 y sacrificar no filtra Animal/token. |
| Gomurya The Alien | Facción | Al inicio de tu turno | Gana 1 Viewer por cada 2 Xenomorfos que controles (máx. 2). | contador | Cuenta Xenomorfos en mesa; el motor no escala por cantidad. |
| Gumi Seiryu | Indie | Al entrar | Gana Provocación. | otorgar_provocacion | El motor no tiene Provocación. |
| HACKERTROLLER | Facción | Al atacar | Si el VTuber atacado tiene coste 2 o menos, barájalo en su mazo. | filtro_coste | Exige coste 2 o menos del VTuber atacado; sin filtro sería una remoción mucho más fuerte. |
| Haruhi Hanamura | Facción | Al atacar | Si no es bloqueada, roba 2 Viewers al rival. | condicional | El drenaje depende de que no sea bloqueada. |
| Haruhi Hanamura | Indie | Al entrar | Es inmune a Hechizos rivales hasta tu próximo turno. | inmunidad_temporal | La inmunidad solo existe como habilidad continua. |
| Hatsumi Chinami | Facción | Una vez por turno | Invoca 1 token Historia con ATK y DEF iguales a las cartas de tu mano (máx. 3). | token_stats_variables | No existen tokens con stats según las cartas en mano. |
| Hatzuki Hoshi | Facción | Una vez por turno | Si controlas a Hoshi, inflige 2 de daño a un VTuber rival y roba 1. | condicional | Todo el efecto depende de una condición que el motor no comprueba. |
| HexMasterSword | Indie | Al entrar | Toma el control de un Arma rival hasta el final del turno. | controlar_arma | Tomar el control de un Arma rival. |
| Hi Genuz | Facción | Al atacar | Si el VTuber atacado tiene 2 o menos de Vida, barájalo en su mazo. | destruir_por_stat | Barajar al rival condicionado a su Vida no existe. |
| Himarivt | Facción | Al inicio de tu turno | Gana 1 Viewer temporal por cada Girasol que controles (máx. 2). | contador | Viewers según cantidad de Girasoles. |
| Hina Mina | Indie | Al entrar | Gana Provocación y +1 DEF. | otorgar_provocacion | El motor no tiene Provocación. |
| HiPolar | Facción | Al ir al Hiatus | Una vez por partida, vuelve del Hiatus a la mesa con 1 de Vida. | volver_a_mesa_desde_hiatus | Vuelve del Hiatus a la mesa una vez por partida. |
| Hiranohell | Facción | Al inicio de tu turno | Puede atacar dos veces este turno. | ataque_doble | El motor no permite atacar dos veces. |
| Horikawa Jenny | Indie | Al entrar | Mira la mano rival y pon 1 carta de ella encima de su mazo. | mano_rival_al_mazo | No se puede poner una carta de la mano rival en su mazo. |
| Hory Monst | Facción | Al atacar | Gana +1 ATK este turno por cada otro aliado Primal Monarch (máx. +3). | contador | Bonus de ATK según aliados Primal Monarch. |
| Horyo Zetsubo | Indie | Al entrar | Envía al Hiatus a un VTuber rival con 1 de Vida o menos. | destruir_por_stat | Destruir filtra por Ataque, no por Vida. |
| Igna-Lun Darklium | Indie | Al entrar | Copia las stats de un VTuber en mesa hasta el final del turno. | copiar_temporal | Copiar stats de un VTuber solo hasta fin de turno. |
| Ignya Panthara | Facción | Siempre (continua) | Es inmune a cartas de la facción rival con más VTubers en mesa. | inmunidad_dinamica | La inmunidad no puede depender de qué facción rival tiene más VTubers. |
| Ignya Panthara | Indie | Al entrar | Gana Provocación y +1 DEF. | otorgar_provocacion | El motor no tiene Provocación. |
| Ikki Pudú | Facción | Al inicio de tu turno | Cura 1 a cada VTuber propio por cada token Pudú que controles (máx. 2). | contador | El motor no cuenta cartas para escalar el efecto. |
| ImCxcyVT | Facción | Al inicio de tu turno | Gana 1 Viewer extra por cada token que controles (máx. 2). | contador | Viewers según cantidad de tokens controlados no existe. |
| ImTtr4ncy | Facción | Al recibir daño | Toma control del VTuber rival que lo dañó, si tiene ATK 3 o menos, hasta el final de tu próximo turno. | tomar_control_prolongado | tomar_prestado dura solo hasta fin de turno; al recibir daño en turno rival no tendría efecto. |
| ImTtr4ncy | Indie | Al entrar | Gana Provocación y +1 DEF. | otorgar_provocacion | El motor no tiene Provocación. |
| IncubusWoods | Facción | Al ir al Hiatus | Trae a la mesa un VTuber Netherbane de coste menor desde tu Hiatus y dale +1 ATK. | invocar_coste_relativo | Traer del Hiatus un VTuber de coste menor que esta carta. |
| InfortuniiVT | Facción | Al atacar | Tras este ataque, puede atacar una vez más este turno. | ataque_doble | Preparar al atacar se repetiría en cada ataque; no hay un único ataque extra. |
| Iona N'nyarr | Facción | Al recibir daño | Gana Provocación y +2 Defensa hasta tu próximo turno. | otorgar_provocacion | El motor no tiene Provocación. |
| Its Yami | Facción | Una vez por turno | Copia la facción y el Ataque de otro VTuber en juego hasta fin de turno. | copiar_stat | Copiar toma stats y habilidades para siempre, no la facción y el Ataque hasta fin de turno. |
| IveeVT | Facción | Al atacar | Si el VTuber atacado tiene 3 de Vida o menos, envíalo al Hiatus. | filtro_vida | El motor no destruye según la Vida del objetivo. |
| Jean Fischer | Indie | Al entrar | Gana Provocación. | otorgar_provocacion | El motor no tiene Provocación. |
| Jelite V | Indie | Al entrar | Gana Provocación y +1 DEF. | otorgar_provocacion | El motor no tiene Provocación. |
| Jerix | Facción | Al recibir daño | Ceguera sobre 2 cartas rivales en mesa hasta tu próximo turno. | cegar_mesa | cegar afecta la mano rival, no cartas en mesa. |
| JoseFroost | Indie | Al entrar | Copia las stats de un VTuber aliado hasta el final del turno. | copiar_temporal | Copiar stats de un aliado solo hasta fin de turno. |
| Joy The Goblin | Indie | Al entrar | Gana Arrollar. | otorgar_arrollar | El motor no tiene la palabra clave Arrollar. |
| Kaidon, The Conqueror | Facción | Al atacar | Devuelve 1 carta rival en juego de coste 2 o menos a la mano de su dueño. | filtro_coste | Exige coste 2 o menos; sin filtro sería una devolución mucho más fuerte. |
| Kalipso Kai | Facción | Al atacar | Si el VTuber defensor ya estaba dañado, inflige 2 de daño adicional al jugador rival. | condicional | El motor no comprueba si el defensor ya estaba dañado. |
| Kamen Rider Starbreak | Facción | Al atacar | Si el VTuber atacado tiene menos Defensa que el Ataque de esta carta, envíalo al Hiatus. | destruir_por_stat | Compara Defensa del objetivo con el Ataque propio; destruir solo filtra por Ataque fijo. |
| Kani | Facción | Al inicio de tu turno | Si controlas 2 o más Cangrejos, ganas 1 Viewer. | condicional | Todo el efecto depende de una condición que el motor no comprueba. |
| Katarina Akina | Facción | Al inicio de tu turno | Si controlas un Espíritu de planta, rescata 1 carta de tu Hiatus a tu mano. | condicional | El rescate depende de controlar un Espíritu de planta. |
| Kawary | Facción | Una vez por turno | Copia el texto de otro VTuber en juego hasta fin de turno. | copiar_temporal | copiar del motor es permanente e incluye stats; aquí solo el texto hasta fin de turno. |
| KazutoAF | Indie | Al entrar | Busca 1 carta con su mismo nombre en tu mazo y llévala a tu mano. | buscar_por_nombre | Buscar una carta con el mismo nombre. |
| Keiga King | Facción | Al inicio de tu turno | Ganas 1 Viewer extra por cada 2 Pingüinos en mesa (máx. 2). | contador | Viewers según cantidad de Pingüinos en mesa no existe. |
| Keirame | Indie | Al entrar | Busca 1 carta Misión en tu mazo. | tipo_carta_desconocido | El motor no tiene el tipo de carta Misión para buscar. |
| Keri Ikehana | Indie | Al entrar | Gana Provocación hasta tu próximo turno. | otorgar_provocacion | El motor no tiene Provocación. |
| Kiki | Facción | Una vez por turno | 1 Arma rival no puede usarse hasta tu próximo turno. | bloquear_arma | El motor no puede inutilizar un Arma rival. |
| Kinetic | Facción | Al inicio de tu turno | Ganas 1 Viewer por cada 2 VTubers aliados en mesa (máx. 2). | contador | El motor no cuenta cartas para escalar el efecto. |
| Kira Kira Hoshi | Facción | Al inicio de tu turno | Revela la carta del tope; si es VTuber, roba 2 Viewers al rival; si no, pierdes 1. | condicional | El resultado depende de revelar la carta del tope. |
| KirisuVT | Facción | Al ir al Hiatus | Una vez por partida, regresa del Hiatus a mesa. | revivir_a_mesa | No existe volver a mesa desde el Hiatus una vez por partida. |
| Kitsura VTuber | Facción | Al inicio de tu turno | Mira 1 carta del tope por cada Calaverita (máx. 3) y manda cualquiera al fondo. | contador | Cantidad de cartas miradas depende de las Calaveritas. |
| Klusercero | Facción | Al atacar | Si destruye a un VTuber, drena 2 Viewers del rival. | condicional | El drenaje depende de destruir al VTuber atacado. |
| Kotori Hikari | Facción | Al ir al Hiatus | Una vez por partida, regresa a mesa al inicio de tu próximo turno con 1 de Vida. | revivir_a_mesa | No existe volver a mesa desde el Hiatus una vez por partida. |
| Kou Koi | Indie | Al entrar | Busca 1 carta de Bardo o Escenario marino y ponla en tu mano. | buscar_filtrado | Buscar no filtra por Bardo o Escenario marino a la vez. |
| Kruppy_vt | Facción | Una vez por turno | Descarta 1 carta; si era un VTuber, drena 2 Viewers del rival. | condicional | El drenaje depende de que lo descartado sea un VTuber. |
| Kumogin Kato | Indie | Al entrar | Gana Provocación y +1 DEF. | otorgar_provocacion | El motor no tiene Provocación. |
| KuroNekoVT | Indie | Al entrar | Entra boca abajo hasta que ataque y baraja 1 carta de tu Hiatus en tu mazo. | entrar_boca_abajo | El motor no permite entrar boca abajo. |
| KuroTrash | Facción | Una vez por turno | Copia el texto de 1 VTuber en juego hasta fin de turno. | copiar_texto_temporal | Copiar copia también stats y para siempre. |
| KuroVT | Indie | Al entrar | Aplica Ceguera a 1 carta rival en mesa. | cegar_carta_mesa | Ceguera sobre una carta rival en mesa. |
| Kyunibi | Indie | Al entrar | Entra boca abajo, gana +2 DEF mientras lo esté y roba 1 carta. | entrar_boca_abajo | El motor no tiene entrar boca abajo. |
| Kōmori N'nyarr | Indie | Al entrar | Aplica Ceguera a 1 carta rival en mesa. | cegar_carta_mesa | Ceguera sobre una carta rival en mesa. |
| Lalabell Lullaby | Facción | Al ir al Hiatus | Si fue por efecto o combate rival, rescátala del Hiatus a tu mano. | condicional | Volver a la mano solo si fue por efecto o combate rival no existe. |
| Lalabell Lullaby | Indie | Al entrar | Anula el primer ataque rival contra un VTuber aliado hasta tu próximo turno. | anular_ataque | El motor no anula ataques. |
| LaNaho | Indie | Al entrar | Un VTuber rival no puede activar habilidades hasta tu próximo turno. | silenciar | Quitar habilidades a un solo VTuber rival sin impedir que ataque o bloquee. |
| LearsikunVT | Indie | Al entrar | Gana Provocación hasta tu próximo turno. | otorgar_provocacion | El motor no tiene Provocación. |
| Leshuga | Facción | Una vez por turno | Anula 1 efecto de Restringir o Parálisis sobre un VTuber aliado. | limpiar_estado | Quitar Restringir o Parálisis de un aliado. |
| Lexa VT | Facción | Al inicio de tu turno | Gana 1 Viewer por cada 2 tokens que controles (máx. 2). | contador | Viewers según cantidad de tokens. |
| Light Key | Facción | Al atacar | Destruye 1 Escenario o Arma rival. | destruir_arma_escenario | El motor no destruye Armas ni Escenarios rivales. |
| Lilithyn | Facción | Una vez por turno | Anula 1 efecto rival que silencie o baje stats de un aliado. | anular_selectivo | Anula solo efectos que silencien o bajen stats de un aliado. |
| Lirin | Facción | Una vez por turno | Copia el nombre y stats de un VTuber en juego hasta fin de turno. | copiar_nombre | copiar no copia el nombre y sí copia habilidades, y no expira. |
| Loi Muna | Facción | Una vez por turno | Copia los stats de un VTuber en juego hasta fin de turno. | copiar_stat | Copiar toma también las habilidades y para siempre, no solo los stats hasta fin de turno. |
| LordFaeryy | Indie | Al entrar | Gana Guardia: los ataques rivales deben ir primero a este VTuber. | otorgar_guardia | Obligar a atacar primero a este VTuber. |
| Luceo Starflame | Indie | Al entrar | Gana Guardia. | otorgar_guardia | El motor no tiene la palabra clave Guardia. |
| Lucy Vaquita | Facción | Al recibir daño | El rival paga 1 Viewer extra por cada ataque que declare hasta tu próximo turno. | impuesto_ataque | No existe cobrar Viewers por declarar ataques. |
| Lunaria | Facción | Al atacar | Puede atacar una segunda vez este turno. | ataque_doble | El motor no permite atacar una segunda vez. |
| Lunaria | Indie | Al entrar | Gana +1 ATK por cada tipo distinto de VTuber en tu mesa (máx. +2). | por_cada | El motor no escala ATK por tipos distintos en mesa. |
| Lyzui | Facción | Al recibir daño | Si va a ser destruida, barájala en tu mazo en su lugar. | reemplazo_destruccion | El motor no tiene efectos de reemplazo al ser destruida. |
| Lyzui | Indie | Al entrar | Copia el ATK de un VTuber en mesa hasta fin de turno. | copiar_stat | Copiar toma stats y habilidades para siempre, no solo el Ataque hasta fin de turno. |
| madKoding | Facción | Al inicio de tu turno | Si tienes 5 o más Viewers, busca 1 Escenario en tu mazo y ponlo en tu mano. | condicional | Requiere tener 5 o más Viewers; el motor no tiene condiciones. |
| Maerina | Indie | Al entrar | Pon en juego 1 token Baeko 1/2 con Provocación. | token_personalizado | El token 1/2 con Provocación no existe; el motor solo crea tokens 1/1/1 sin Provocación. |
| MaibunnyVT | Indie | Al entrar | Busca 1 carta Lunar en tu mazo y ponla en tu mano. | buscar_subtipo | buscar no filtra por subtipo Lunar. |
| Mari Nanjo | Facción | Al recibir daño | Si va a ser destruida, regresa a tu mano en su lugar. | reemplazo_destruccion | El motor no tiene efectos de reemplazo de destrucción. |
| Maru Maru | Facción | Al inicio de tu turno | Mira la carta del tope; si es VTuber, ponla en tu mano. | condicional | Toma la carta del tope solo si es VTuber. |
| masckioi | Facción | Una vez por turno | Copia el ATK y efecto de 1 VTuber en juego hasta fin de turno. | copiar_temporal | copiar del motor es permanente y copia todo; aquí ATK y efecto hasta fin de turno. |
| masckioi | Indie | Al entrar | Entra boca abajo hasta que ataque y roba 1 carta. | entrar_boca_abajo | El motor no permite entrar boca abajo. |
| Megan Bites | Facción | Al atacar | Puede volver a atacar este turno; el segundo ataque gana +1 ATK. | ataque_doble | Preparar al atacar se repetiría en cada ataque; no hay ataque extra único con bonus. |
| Mendori | Facción | Al inicio de tu turno | Gana 1 Viewer extra por cada token Ganado que controles (máx. 2). | contador | Viewers según cantidad de tokens Ganado no existe. |
| Mennshy Myu | Facción | Al ir al Hiatus | Vuelve a tu mano en lugar de quedarse en el Hiatus (una vez por partida). | una_vez_por_partida | El motor no limita a una vez por partida; volvería a la mano siempre. |
| Merityth | Indie | Al entrar | Gana +1 ATK este turno por cada 2 cartas en la mano rival (máx. +3). | contador | Bonus de ATK según cartas en la mano rival. |
| MerodiVT | Facción | Una vez por turno | Si tienes 7+ Viewers, toma el control de un VTuber rival de coste 2 o menos; al final del turno queda dormido y roba 1 carta. | condicional | Requiere 7 o más Viewers. |
| Metta Cipher | Facción | Al atacar | Drena 1 Viewer por cada villano que controles (máx. 2). | contador | El motor no cuenta cartas para escalar el efecto. |
| Michy | Facción | Al inicio de tu turno | Si Rukin está en mesa, ganas 1 Viewer extra. | condicional | Todo el efecto depende de una condición que el motor no comprueba. |
| MiiileChan | Facción | Al ir al Hiatus | Rescata 1 VTuber de tu Hiatus a la mesa con Vida 1. | invocar_con_vida_reducida | invocar no deja el VTuber con Vida 1 y exige un límite de coste. |
| Mikii Moonlight | Facción | Una vez por turno | No puede ser objetivo de Hechizos rivales hasta tu próximo turno. | inmunidad_temporal | La inmunidad a Hechizos solo existe como habilidad continua. |
| Mikii Moonlight | Indie | Al entrar | Copia el tipo y la facción de un VTuber en juego hasta fin de turno. | copiar_stat | El motor no copia tipo ni facción. |
| MisaVT | Indie | Al entrar | Gana Guardia. | otorgar_guardia | El motor no tiene la palabra clave Guardia. |
| Mitzi Zenitza | Facción | Al ir al Hiatus | Al final del turno, regresa a la mesa e inflige 1 de daño al jugador rival. | regresar_a_mesa | El motor no devuelve la carta a la mesa al final del turno. |
| Miunari_Sly | Indie | Al entrar | Gana Guardia: los ataques rivales deben ir primero a este VTuber. | otorgar_guardia | Obligar a atacar primero a este VTuber. |
| Miwa Xisawa VT | Facción | Una vez por turno | Paga 2 Viewers, mira las 3 primeras cartas y pon en juego 1 VTuber de coste 3 o menos. | mirar_y_tomar | El motor no pone en juego un VTuber de entre las primeras cartas del mazo. |
| Mixte Nex | Facción | Una vez por turno | Envía al Hiatus a un VTuber rival con 2 de Vida o menos. | destruir_por_stat | Destruir filtra por Ataque, no por Vida. |
| Mocha Monochrome | Facción | Al inicio de tu turno | Gana Provocación y +1 Defensa hasta tu próximo turno. | otorgar_provocacion | El motor no tiene Provocación. |
| Momo Alegría | Facción | Al recibir daño | Se revela: el atacante queda girado, no puede atacar en su próximo turno y el rival descarta 1 carta al azar. | entrar_boca_abajo | Depende de haber entrado boca abajo. |
| Momo Alegría | Indie | Al entrar | Entra boca abajo y roba 1 carta; el rival no puede verla ni elegirla con efectos hasta tu próximo turno. | entrar_boca_abajo | No se puede entrar boca abajo. |
| Mon Ragnar | Indie | Al entrar | Busca 1 carta Freyja o gata sagrada en tu mazo. | buscar_carta_nombrada | buscar no filtra por nombre (Freyja o gata sagrada). |
| Moomochi | Facción | Al inicio de tu turno | Tus otros VTubers ganan +1 DEF hasta tu próximo turno. | defensa_temporal | Como permanente se acumularía cada turno. |
| Moomochi | Indie | Al entrar | Gana Guardia. | otorgar_guardia | El motor no tiene la palabra clave Guardia. |
| Mr Nightmare Kat | Facción | Al ir al Hiatus | Vuelve a tu mano en lugar de quedarse en el Hiatus (una vez por partida). | una_vez_por_partida | El motor no limita a una vez por partida; volvería a la mano siempre. |
| Mr Valentay | Indie | Al entrar | Gana Guardia: los ataques rivales deben ir primero a este VTuber. | otorgar_guardia | Obligar a atacar primero a este VTuber. |
| MrDonBamboo | Facción | Al inicio de tu turno | Gana 1 Viewer temporal por cada token que controles (máx. 2). | por_cada | El motor no escala Viewers por cantidad de tokens. |
| Nachonachin1 | Facción | Una vez por turno | Copia el texto de un VTuber Digital en juego o en cualquier Hiatus hasta fin de turno. | copiar_temporal | copiar del motor es permanente e incluye stats, y no filtra VTubers Digitales. |
| Nanaku Ito | Facción | Al inicio de tu turno | Si tienes 2 o menos cartas en mano, roba 2. | condicional | El motor no condiciona el robo al tamaño de la mano. |
| Naocchi | Facción | Al inicio de tu turno | Tus VTubers ganan +1 DEF hasta tu próximo turno. | defensa_temporal | Al inicio de cada turno, un +1 DEF permanente se acumularía. |
| Nath Queen Bee | Facción | Al inicio de tu turno | Ganas 1 Viewer por cada Abeja que controles (máx. 2). | por_cada | El motor no escala Viewers por cantidad de Abejas. |
| Neko Luffy | Facción | Al ir al Hiatus | Paga 1 Viewer: vuelve a la mesa con 1 Vida. | revivir_propio | El motor no devuelve a la mesa a la propia fuente desde el Hiatus. |
| Nene Is Online | Indie | Al entrar | Entra girada (dormida), no puede ser atacada hasta tu próximo turno y el rival descarta 1 carta al azar. | no_atacable | El motor no puede impedir que un VTuber sea atacado. |
| Nerf Oscar | Facción | Una vez por turno | Revela la carta del tope y nombra un tipo: si aciertas, roba 2; si fallas, descarta 1. | adivinar | El motor no tiene efectos de revelar y adivinar. |
| Nickthiz | Indie | Al entrar | Gana Guardia: los ataques rivales deben ir primero a este VTuber. | otorgar_guardia | Obligar a atacar primero a este VTuber. |
| Nifarus | Indie | Al entrar | Gana Provocación y +1 DEF. | otorgar_provocacion | El motor no tiene Provocación. |
| NIKA | Facción | Al ir al Hiatus | Al inicio de tu próximo turno, regresa del Hiatus a la mesa. | regresar_a_mesa | El motor no devuelve la carta a la mesa en un turno posterior. |
| Nio Nilak | Indie | Al entrar | Gana Provocación hasta tu próximo turno. | otorgar_provocacion | El motor no tiene Provocación. |
| Nitsumi Kaname | Facción | Al atacar | Si el rival controla 2 o más VTubers, puede atacar otra vez este turno. | condicional | Todo el efecto depende de una condición que el motor no comprueba. |
| Nuls Zombie Girl | Facción | Al ir al Hiatus | Si fue destruida en combate, regresa a mesa al final del turno con -1 ATK. | volver_a_mesa | No hay forma de que la fuente vuelva a mesa desde el Hiatus. |
| Octavio Fiore | Facción | Una vez por turno | Nombra una carta; si está en la mano rival, el rival la descarta. | nombrar_carta | No existe nombrar una carta para que el rival la descarte. |
| Okaeri Crimsonfox | Facción | Una vez por turno | Si curaste a un aliado este turno, Invoca 1 token Chilito 1/1. | condicional | Requiere haber curado a un aliado este turno. |
| Okumura | Indie | Al entrar | Copia el ATK de 1 VTuber de tu Hiatus hasta fin de turno. | copiar_temporal | copiar del motor es permanente y copia todo; aquí solo el ATK hasta fin de turno. |
| Orion | Indie | Al entrar | Busca 1 carta lunar en tu mazo. | buscar_filtrado | Buscar no filtra por cartas lunares y no se sabe a qué tipo corresponden. |
| Paima | Indie | Al entrar | Invoca 1 token Prótesis equipable que da +1 ATK. | token_equipable | Los tokens son VTubers 1/1/1, no equipables. |
| Pangolí Pururu | Facción | Siempre (continua) | Es inmune a VTubers y Armas mientras esté girada. | condicional | Inmunidad solo mientras esté girada. |
| Paw Maru | Facción | Al inicio de tu turno | Roba 1 carta por cada 2 tokens que controles (máx. 2). | por_cada | El motor no escala robo por cantidad de tokens. |
| PhelWest | Indie | Al entrar | Entra dormido y roba 1 carta; no puede ser atacado hasta tu próximo turno. | no_atacable | No se puede impedir que ataquen a este VTuber. |
| Pipo Passcore | Facción | Al inicio de tu turno | Toma control de 1 VTuber rival dormido hasta fin de turno. | filtro_girado | El motor no limita el robo de control a VTubers girados. |
| Pixel Tina | Facción | Una vez por turno | Si un VTuber aliado fuera a ser destruido, en su lugar recupera 2 Vida. | reemplazo_destruccion | El motor no tiene efectos de reemplazo de destrucción. |
| Pixel Tina | Indie | Al entrar | Gana Provocación. | otorgar_provocacion | El motor no tiene Provocación. |
| Polette Miedo | Facción | Al ir al Hiatus | Toma el control de 1 VTuber rival con ATK 2 o menos hasta el fin de su próximo turno. | tomar_control_prolongado | tomar_prestado dura solo hasta fin de turno, no hasta el fin del próximo turno rival. |
| Puddingmg | Indie | Al entrar | Gana Guardia. | otorgar_guardia | El motor no tiene la palabra clave Guardia. |
| PuduQl_ | Facción | Al inicio de tu turno | Busca 1 carta de Juego en tu mazo y ponla en tu mano. | tipo_carta_desconocido | El motor no tiene el tipo de carta Juego para buscar. |
| Purin Seishin | Facción | Al ir al Hiatus | Rescata 1 VTuber de tu Hiatus a la mesa con Vida 1. | invocar_con_vida_reducida | invocar no deja el VTuber con Vida 1 y exige un límite de coste. |
| Puuf The Bunny | Indie | Al entrar | Gana Guardia. | otorgar_guardia | El motor no tiene la palabra clave Guardia. |
| RamirezuVT | Facción | Una vez por turno | Si un aliado iría al Hiatus, envía este VTuber en su lugar y cura 2 PV al jugador. | sustituir_destruccion | Ir al Hiatus en lugar de un aliado. |
| RamirezuVT | Indie | Al entrar | Gana Guardia: los ataques rivales deben ir primero a este VTuber. | otorgar_guardia | Obligar a atacar primero a este VTuber. |
| RayPlayVT | Facción | Al inicio de tu turno | Si Luna está en el Hiatus, vuelve a la mesa y ganas 1 Viewer. | volver_a_mesa_desde_hiatus | Luna vuelve del Hiatus a la mesa. |
| RedFire_RDFR | Facción | Al inicio de tu turno | Paga 2 Viewers para ganar +1 ATK y poder atacar dos veces este turno. | ataque_doble | Preparar al inicio del turno no da un segundo ataque. |
| Retto_VT | Facción | Al inicio de tu turno | Los VTubers rivales con ATK 2 o menos quedan con Parálisis hasta tu próximo turno. | filtro_ataque | El motor no filtra objetivos por ATK para paralizar. |
| RevanVR | Facción | Al inicio de tu turno | Mira la primera carta de tu mazo: si es VTuber, gana 2 Viewers; si no, pierdes 1. | condicional | Resultado según el tipo de la carta del tope. |
| Rika Amore | Facción | Al ir al Hiatus | Vuelve a mesa con su Vida completa (una vez por partida). | volver_a_mesa | No hay forma de que la fuente vuelva a mesa desde el Hiatus. |
| Rika Amore | Indie | Al entrar | Gana Guardia. | otorgar_guardia | El motor no tiene la palabra clave Guardia. |
| Riri Azazel | Indie | Al entrar | Entra boca abajo hasta tu próximo turno y roba 1 carta. | entrar_boca_abajo | El motor no permite entrar boca abajo. |
| Rivery | Facción | Una vez por turno | Copia el texto de un VTuber Deidad de tu Hiatus hasta fin de turno. | copiar_temporal | copiar no filtra por tipo Deidad, copia también stats y no expira a fin de turno. |
| RojosenpaiVT | Indie | Al entrar | Gana Provocación hasta tu próximo turno. | otorgar_provocacion | El motor no tiene Provocación. |
| RoloVT | Facción | Una vez por turno | Copia el texto de otro VTuber en juego hasta fin de turno. | copiar_temporal | copiar del motor es permanente e incluye stats; aquí solo el texto hasta fin de turno. |
| RoloVT | Indie | Al entrar | Gana 1 Viewer por cada 2 VTubers propios en juego (máx. 2). | contador | El motor no cuenta cartas para escalar el efecto. |
| Romeo18 | Facción | Al inicio de tu turno | Ganas 1 Viewer por cada Maid en mesa (máx. 2). | contador | Viewers según cantidad de Maids. |
| Rose Azuki | Facción | Al inicio de tu turno | Si hay un VTuber rival en el Hiatus, drena 1 Viewer al rival y gana 1 Viewer. | condicional | El motor no comprueba si hay un VTuber rival en el Hiatus. |
| Rosie Burns | Indie | Al entrar | Devuelve 1 carta en juego de coste 2 o menos a la mano de su dueño. | filtro_coste | Devolver no filtra por coste. |
| Rozu | Facción | Una vez por turno | Copia el nombre y stats de un VTuber aliado hasta fin de turno. | copiar_nombre | copiar no copia el nombre y sí copia habilidades, y no expira. |
| Rozu | Indie | Al entrar | Entra boca abajo hasta tu próximo turno y roba 1 carta. | entrar_boca_abajo | El motor no permite entrar boca abajo. |
| Ruri Kurobara | Indie | Al entrar | Gana Provocación y +1 DEF. | otorgar_provocacion | El motor no tiene Provocación. |
| Ruzat | Facción | Siempre (continua) | Elige una facción rival al entrar; no puede ser afectado por cartas de esa facción. | elegir_faccion | El motor no permite elegir la facción al entrar. |
| SAKE | Facción | Al atacar | Reduce en 2 el ATK del VTuber defensor; si llega a 0, va al Hiatus y drenas 1 Viewer. | condicional | El drenaje depende de que el defensor llegue a 0 de ATK; el motor no lo condiciona. |
| SAKE | Indie | Al entrar | Entra boca abajo y el rival descarta 1 carta al azar; no puede ser elegida por efectos rivales hasta tu próximo turno. | entrar_boca_abajo | El motor no hace entrar cartas boca abajo ni inelegibles. |
| SakuraP19 | Facción | Al inicio de tu turno | 1 VTuber aliado gana +1 ATK y +1 DEF hasta fin de turno. | defensa_temporal | Como permanente el +1 DEF se acumularía cada turno. |
| SamGLXY | Facción | Al inicio de tu turno | Puede atacar dos veces este turno. | ataque_doble | El motor no permite atacar dos veces. |
| SayhoMl | Indie | Al entrar | Gana Provocación hasta tu próximo turno. | otorgar_provocacion | El motor no tiene Provocación. |
| Sephirost The Dead | Facción | Al atacar | Si destruye al VTuber atacado, copia su texto hasta el final de la partida. | condicional | Copia condicionada a destruir al VTuber atacado. |
| Serles Themce | Facción | Al atacar | Si destruye al VTuber atacado, destiérralo y gana +1 ATK permanente (máx. +3). | condicional | Depende de destruir al VTuber atacado. |
| Sh_Devil | Facción | Una vez por turno | Copia el efecto de 1 VTuber de cualquier Hiatus hasta fin de turno. | copiar_temporal | copiar del motor es permanente e incluye stats; aquí solo el efecto hasta fin de turno. |
| Shaavenia | Facción | Al recibir daño | Puede volver a tu mano en lugar de ser destruida. | reemplazo_destruccion | No hay efectos que reemplacen la destrucción. |
| ShaiZoe | Facción | Al atacar | Si sobrevive al combate, puede atacar otra vez este turno. | ataque_doble | El motor no permite atacar otra vez tras sobrevivir. |
| ShaiZoe | Indie | Al entrar | Busca 1 carta Siyu en tu mazo. | buscar_carta_nombrada | buscar no filtra por nombre (Siyu). |
| ShaoranVT | Indie | Al entrar | Pon boca abajo 1 carta rival hasta tu próximo turno y el rival descarta 1 carta al azar. | boca_abajo_rival | El motor no puede poner boca abajo una carta rival. |
| Shigure Cyan | Facción | Al atacar | Si el rival tiene 2 o más VTubers, puede atacar una segunda vez este turno. | ataque_doble | Un segundo ataque condicionado; preparar al atacar permitiría ataques ilimitados. |
| Shigure Cyan | Indie | Al entrar | Envía al Hiatus a un VTuber rival con 1 de Vida o menos. | destruir_por_stat | Destruir filtra por Ataque, no por Vida. |
| Shiki Noraneko | Facción | Al inicio de tu turno | Puede atacar dos veces este turno. | ataque_doble | El motor no permite atacar dos veces. |
| Shiki Noraneko | Indie | Al entrar | Pon en juego 1 token Androide 1/3 con Provocación. | token_personalizado | El token 1/3 con Provocación no existe; el motor solo crea tokens 1/1/1 sin Provocación. |
| Shin Kikuchi | Indie | Al entrar | Busca 1 carta Canción en tu mazo. | buscar_filtrado | Buscar no filtra por subtipo Canción y no se sabe a qué tipo de carta corresponde. |
| Shine Lastflare | Facción | Al ir al Hiatus | Regresa a mesa con +1 ATK. | volver_a_mesa_desde_hiatus | La carta vuelve sola del Hiatus a la mesa. |
| Shinobu Amaterasu | Indie | Al entrar | Gana Guardia. | otorgar_guardia | El motor no tiene la palabra clave Guardia. |
| ShinoriNee | Facción | Al recibir daño | Ponla boca abajo y roba 1 carta; no puede ser elegida por efectos rivales hasta tu próximo turno. | boca_abajo_propio | El motor no pone cartas propias boca abajo ni las hace inelegibles. |
| Shiro Nichibotsu | Indie | Al entrar | Gana Provocación hasta tu próximo turno. | otorgar_provocacion | El motor no tiene Provocación. |
| Shiro Yemon | Indie | Al entrar | Pon en juego 1 Escenario Taller desde tu mano. | jugar_escenario_gratis | Invocar solo pone VTubers en juego. |
| ShizukaVT | Facción | Al atacar | Si controlas un Papua, puede atacar una segunda vez este turno. | ataque_doble | El motor no permite atacar dos veces. |
| Shura Hiwa | Facción | Al recibir daño | Gana Guardia y tus VTubers ganan +1 DEF hasta tu próximo turno. | otorgar_guardia | No hay Guardia y +DEF permanente se acumularía en cada daño. |
| SirBrownie | Indie | Al entrar | Invoca el Escenario Lutra Latte Café. | invocar_escenario | Poner en juego un Escenario concreto. |
| Sky892yt | Facción | Al atacar | Si el objetivo tiene 4+ ATK, gana +2 ATK; si lo envía al Hiatus, roba 1 carta. | condicional | Bonus según el ATK del objetivo y robo si lo destruye. |
| Snarled | Facción | Al inicio de tu turno | Revela la mano rival; roba 1 carta por cada VTuber revelado (máx. 2). | contador | El motor no cuenta cartas para escalar el efecto. |
| Soft Bunny | Facción | Al recibir daño | Si el VTuber que le hizo daño es Brujo / Nigromante, destiérralo; si no, inflígele 1 de daño. | condicional | El efecto depende de si el atacante es Brujo o Nigromante. |
| SoobMc | Facción | Al atacar | Gana +1 ATK por cada otro VTuber aliado (máx. +3) hasta fin de turno y tiene Arrollar. | por_cada | El motor no escala ATK por cantidad de aliados ni tiene Arrollar. |
| SoobMc | Indie | Al entrar | Gana Provocación. | otorgar_provocacion | El motor no tiene Provocación. |
| Sorato | Facción | Al recibir daño | Puede atacar dos veces en tu próximo turno. | ataque_doble | El motor no permite atacar dos veces en un turno futuro. |
| Sorato | Indie | Al entrar | Gana Provocación hasta tu próximo turno. | otorgar_provocacion | El motor no tiene Provocación. |
| Sr Axtrox | Facción | Una vez por turno | Si tienes 3+ Hechizos en tu Hiatus, inflige 3 de daño a un VTuber o al jugador rival. | condicional | Requiere 3 o más Hechizos en el Hiatus. |
| SrAkko | Facción | Una vez por turno | Copia el nombre y la facción de un VTuber en mesa hasta fin de turno. | copiar_nombre | copiar no copia nombre ni facción. |
| StellVT | Facción | Una vez por turno | Elige: inflige 2 de daño a un VTuber rival, da +2 DEF a un aliado o mira 3 cartas de tu mazo. | eleccion_modal | El motor no permite elegir entre varios efectos. |
| Sugar Molly | Indie | Al entrar | Gana Provocación hasta tu próximo turno. | otorgar_provocacion | El motor no tiene Provocación. |
| Suigintou | Facción | Al atacar | Si el VTuber defensor tiene DEF 2 o menos, destrúyelo y drena 1 Viewer. | destruir_por_defensa | destruir filtra por Ataque, no por Defensa, y no apunta al defensor. |
| Suinda | Facción | Al inicio de tu turno | Los VTubers rivales con ATK 2 o menos no pueden atacar hasta tu próximo turno. | filtro_ataque | No se puede restringir solo a rivales con ATK 2 o menos. |
| Sukunya | Indie | Al entrar | Gana Guardia: los ataques rivales deben ir primero a este VTuber. | otorgar_guardia | Obligar a atacar primero a este VTuber. |
| Susy Heartless | Facción | Una vez por turno | Anula 1 efecto rival que robe control o destierre. | anular_selectivo | Anula solo efectos que roben control o destierren. |
| Susy Heartless | Indie | Al entrar | Gana Provocación hasta tu próximo turno. | otorgar_provocacion | El motor no tiene Provocación. |
| Suwie | Indie | Al entrar | Entra girada (dormida), no puede ser elegida como objetivo hasta tu próximo turno y roba 1 carta. | no_objetivo | El motor no puede impedir que un VTuber sea elegido como objetivo. |
| Taiga ¡ops! | Facción | Al atacar | Si destruye al VTuber atacado, el daño sobrante va al jugador rival. | arrollar | El motor no tiene daño sobrante al jugador. |
| The_Froggy | Facción | Al atacar | Si ataca a un VTuber girado, inflige 2 de daño extra. | condicional | Todo el efecto depende de una condición que el motor no comprueba. |
| Tia Ivonis | Indie | Al entrar | Copia el texto de 1 VTuber de cualquier Hiatus hasta fin de turno. | copiar_texto_temporal | Copiar solo usa tu Hiatus, incluye stats y es permanente. |
| Tokisaki_DR34M | Facción | Una vez por turno | Si tienes 3+ cartas en el Hiatus, inflige 3 de daño a un VTuber rival. | condicional | Requiere 3 o más cartas en el Hiatus. |
| Tomi AF | Facción | Una vez por turno | Copia el texto de 1 VTuber aliado en mesa hasta fin de turno. | copiar_texto_temporal | Copiar copia también stats y para siempre. |
| Tsuki Akerman | Indie | Al entrar | Entra boca abajo hasta que ataque o sea atacada y roba 1 carta. | entrar_boca_abajo | El motor no permite entrar boca abajo. |
| UL!S35_KVИ_7⁷7 | Indie | Al entrar | Gana Provocación hasta tu próximo turno. | otorgar_provocacion | El motor no tiene Provocación. |
| UnaTortuga | Indie | Al entrar | Gana Guardia. | otorgar_guardia | El motor no tiene la palabra clave Guardia. |
| Vanar Techlab | Facción | Siempre (continua) | Tus otros VTubers aliados ganan +1 ATK mientras él tenga un Arma equipada. | condicional | El aura depende de tener un Arma equipada; el motor no lo condiciona. |
| Veguito Blaze | Indie | Al entrar | Gana Provocación hasta tu próximo turno. | otorgar_provocacion | El motor no tiene Provocación. |
| VTkairo | Indie | Al entrar | Busca 1 carta Taberna en tu mazo y ponla en tu mano. | buscar_carta_nombrada | buscar no filtra por nombre (Taberna). |
| WiroVT | Indie | Al entrar | Gana Provocación hasta tu próximo turno. | otorgar_provocacion | El motor no tiene Provocación. |
| Wolfshiro | Facción | Al atacar | Destruye 1 VTuber rival con Vida 1 y gana +2 ATK. | destruir_por_stat | Destruir filtra por Ataque, no por Vida. |
| Xenolancer | Facción | Al atacar | Si elimina al VTuber atacado, el daño sobrante más 1 va al jugador rival. | arrollar | El motor no pasa daño sobrante al jugador. |
| XiongVT | Facción | Al inicio de tu turno | Gana 1 Viewer por cada aliado Glitchborn en mesa (máx. 2). | contador | Viewers según aliados Glitchborn. |
| Yae Momo | Facción | Al atacar | Si el VTuber atacado tiene coste 2 o menos, devuélvelo a la mano de su dueño. | filtro_coste | Devolver no filtra por coste ni apunta al atacado. |
| Yasei Kohi | Indie | Al entrar | Gana Provocación. | otorgar_provocacion | El motor no tiene Provocación. |
| Yoeruu | Facción | Al ir al Hiatus | Una vez por partida, regresa del Hiatus a mesa al final del turno. | revivir_a_mesa | No existe volver a mesa desde el Hiatus una vez por partida. |
| Yokhaine | Facción | Al ir al Hiatus | Regresa del Hiatus a la mesa al inicio de tu tercer turno siguiente. | regresar_a_mesa | El motor no devuelve VTubers del Hiatus a la mesa en un turno futuro. |
| Yosius Kaldium | Facción | Al recibir daño | Si sobrevive al combate, envía al Hiatus al VTuber que lo dañó. | condicional | Depende de sobrevivir al combate y apunta al VTuber que lo dañó, sin límite de Ataque. |
| Yosius Kaldium | Indie | Al entrar | Busca 1 carta Elysia en tu mazo. | buscar_filtrado | Buscar no filtra por Elysia y no se sabe a qué tipo de carta corresponde. |
| Yumeka Kumori | Facción | Una vez por turno | Paga 1 Viewer: Busca 1 carta de Juego o Sueño y ponla en tu mano. | buscar_por_nombre | No se puede buscar cartas de Juego o Sueño. |
| Yuto Lullaby | Facción | Al inicio de tu turno | Gana Provocación; tus VTubers dormidos no pueden ser atacados hasta tu próximo turno. | otorgar_provocacion | El motor no tiene Provocación ni protección de VTubers dormidos. |
| Yuzuye Kurayami | Indie | Al entrar | Gana Guardia. | otorgar_guardia | El motor no tiene la palabra clave Guardia. |
| Zephyros VT | Indie | Al entrar | Busca 1 carta Libro en tu mazo. | buscar_filtrado | Buscar no filtra por subtipo Libro y no se sabe a qué tipo de carta corresponde. |
| Zerodawer | Indie | Al entrar | Busca cualquier carta en tu mazo y ponla en tu mano; pierdes 2 Vida. | pagar_vida | El motor no tiene pérdida de vida propia como coste ni busca cualquier tipo de carta. |
| Zquichy | Facción | Al ir al Hiatus | Al inicio de tu próximo turno, regresa a mesa girado y baraja 1 carta de tu Hiatus en tu mazo. | volver_a_mesa_desde_hiatus | Vuelve del Hiatus a la mesa en el turno siguiente. |
| Ztaellar | Facción | Al recibir daño | Anula la carta o efecto rival que la dañó. | anular_retroactivo | anular solo afecta al próximo efecto, no al que ya hizo daño. |
| ☆Prox☆SylverStar☆ | Indie | Al entrar | Entra boca abajo hasta tu próximo turno y roba 1 carta. | entrar_boca_abajo | El motor no permite entrar boca abajo. |
| ⭐CharlieVT⭐ | Facción | Al atacar | Puede atacar una segunda vez este turno. | ataque_doble | El motor no permite atacar una segunda vez. |
| 𝐻𝒾𝓉𝓉𝒶𝓇𝒾 𝒮𝒽𝒾𝓈𝒶𝓀𝓊 | Facción | Al inicio de tu turno | Drena 1 Viewer por cada VTuber rival Paralizado (máx. 2). | contador | Viewers según VTubers rivales paralizados. |
| 𝑷𝒉𝒊𝒍𝒖𝒇𝒇𝒚 | Facción | Al inicio de tu turno | Si no controlas un Escenario, pon en juego 1 Escenario de tu Hiatus. | invocar_escenario | No se puede poner en juego un Escenario desde el Hiatus ni condicionar a no controlar uno. |

## Detalle: aproximadas

| Carta | Cuál | Texto de la matriz | Patrón | Diferencia |
|---|---|---|---|---|
| Adal Okumura | Facción | Hasta 3 veces por partida, vuelve del Hiatus a tu mano. | volver_a_mano_propio | Elige cualquier VTuber del Hiatus y sin límite de 3 veces por partida. |
| AditaHyuugaVT | Indie | Puedes enviar 1 VTuber propio al Hiatus: roba 1 carta y gana 1 Viewer. | coste_opcional | El sacrificio no es opcional y debe ser otro VTuber propio. |
| AdonixVT | Facción | El VTuber atacado queda con Parálisis hasta tu próximo turno. | objetivo_atacante | Eliges el VTuber rival en vez del atacado. |
| Adriancito0 | Facción | Gana 1 Viewer; si controlas un Escenario, gana 2. | condicional | Siempre gana 1; se pierde el +1 extra por controlar un Escenario. |
| Adriancito0 | Indie | Mira las 3 primeras cartas de tu mazo; deja 1 arriba y el resto al fondo. | mirar_tope_fijo | Puedes dejar arriba cuantas quieras, no exactamente 1. |
| AgustusVT | Facción | Las cartas que juegues este turno cuestan 1 Viewer menos (mín. 1). | descuento_global | Solo la próxima carta cuesta 1 menos, no todas las del turno. |
| AI.CodeNya | Facción | Paga 2 Viewers: Anula 1 efecto rival. | anular_elegido | Anula la próxima habilidad o Canje rival, no uno elegido. |
| Aion Stelle | Indie | Mira las 2 primeras cartas de tu mazo. | mirar_tope_solo | Además de mirarlas puedes reordenarlas. |
| Airi Lockheartl | Facción | Baraja 1 carta en juego en el mazo de su dueño. | objetivo_carta_en_juego | Solo afecta a un VTuber rival, no a cualquier carta en juego. |
| Aivy Love&Craft | Facción | Busca 1 carta de tu mazo y ponla en tu mano. | buscar_cualquier_carta | Busca solo un VTuber, no cualquier carta. |
| Aivy Love&Craft | Indie | Invoca 1 token Craftito 1/1. | token_generico | Crea el token genérico Mod del chat 1/1/1 en vez del token con nombre propio. |
| Aizteryu | Facción | Recupera 1 carta Mythical Legacy de tu Hiatus a tu mano. | recuperar_carta_faccion | Recupera cualquier carta, sin filtro Mythical Legacy. |
| Akai Shizu | Facción | Destiérralo en vez de ir al Hiatus e inflige 3 de daño al jugador rival. | desterrarse | No se destierra; queda en el Hiatus. |
| Akanecchi | Facción | Roba 1 Viewer al rival; si su objetivo va al Hiatus, roba 1 más. | condicional | No drena el Viewer extra si su objetivo va al Hiatus. |
| Akari Doragon | Facción | Gana +2 Ataque en este combate; si elimina al VTuber, el daño sobrante va al jugador rival. | otorgar_arrollar | Se omite que el daño sobrante vaya al jugador rival. |
| Akari Neon | Facción | Es inmune a Hechizos rivales. | inmunidad_solo_rival | La inmunidad también cubre tus propios Hechizos. |
| Aki Chan | Facción | Un aliado gana +1 ATK y +1 DEF. | mismo_objetivo | Son dos elecciones separadas; el jugador debe elegir el mismo aliado. |
| AkiYu | Facción | Destierra al atacante si tiene ATK 2 o menos. | vtuber_atacado | Manda al Hiatus (no destierra) a un rival elegido con ATK 2 o menos. |
| Akumu | Facción | Es inmune a efectos de cartas Heaven's Arbiter y Netherbane rivales. | inmunidad_faccion_cartas | Cubre efectos de VTubers de esas facciones, no de otras cartas. |
| Albus Blackfire | Facción | Roba 1 carta; si es un Hechizo, invoca 1 token Hada 1/1. | condicional | Se omite el token Hada si la carta robada es un Hechizo. |
| Albus Blackfire | Indie | Tu próximo Hechizo este turno cuesta 1 Viewer menos. | descuento_por_tipo | El descuento aplica a tu próxima carta de cualquier tipo, no solo Hechizo. |
| Alehacker600_VT | Indie | Da +2 ATK a un VTuber aliado este turno; recibe 1 de daño. | mismo_objetivo | Se asume que el daño lo recibe este VTuber; el texto es ambiguo. |
| Alethia_Realm | Facción | Invoca 1 token Fragmento 1/1; mientras tengas un Fragmento, el rival no puede invocar tokens. | token_personalizado | Token Mod del chat 1/1/1 y falta impedir que el rival invoque tokens. |
| AleushaArt | Indie | Invoca 1 token Enfermero 0/2. | token_generico | Crea el token genérico Mod del chat 1/1/1 en vez del token con nombre y stats propios. |
| AleyPato | Indie | Invoca el token Pato Guardián (0/2) con Guardia. | token_con_guardia | Crea un token Mod del chat 1/1/1 genérico, sin Guardia ni sus stats. |
| Alice Fallwood | Facción | Reduce 2 el ATK del VTuber atacado; si llega a 0, va al Hiatus. | objetivo_atacado | Se elige el VTuber rival en vez del atacado. |
| Alice Fallwood | Indie | Invoca el token Freya 1/1. | token_generico | Crea el token genérico Mod del chat 1/1/1 en vez del token con nombre propio. |
| Alice Reyeto | Indie | Gana +1 ATK y Arrollar este turno. | arrollar | Gana +1 ATK este turno pero sin Arrollar. |
| AlitzelVT | Indie | Entra girada, gana +2 DEF hasta tu próximo turno y baraja 1 carta de tu Hiatus en tu mazo. | defensa_temporal | El +2 DEF es permanente, no hasta tu próximo turno. |
| Alternative Five | Facción | No puede ser afectada por VTubers rivales. | inmunidad_solo_rival | La inmunidad a VTubers también cubre efectos de tus propios VTubers. |
| Alternative Five | Indie | Mira las 3 primeras cartas de tu mazo; deja 1 arriba y el resto al fondo. | mirar_tope_fijo | Puedes dejar arriba cuantas quieras, no exactamente 1. |
| AnesragaVT | Indie | Invoca el token Pandita jefecito 1/1. | token_personalizado | El motor crea un token Mod del chat 1/1/1 genérico, no el token nombrado. |
| Ange Silk | Indie | Entra girada (dormida), gana +2 Defensa mientras siga dormida y roba 1 carta. | defensa_temporal | El +2 Defensa queda permanente aunque deje de estar dormida. |
| Ania Starlight | Facción | 1 carta rival en mesa queda con Ceguera hasta tu próximo turno y robas 1 carta. | ceguera_a_carta | La Ceguera del motor afecta la mano del rival, no a una carta en mesa. |
| Animated Ink ️ | Facción | El VTuber atacado queda con Parálisis hasta tu próximo turno. | objetivo_atacante | Eliges el VTuber rival en vez del atacado. |
| Ann | Facción | Anula 1 efecto rival que modifique los stats de un aliado. | anular_inmediato | Anula el próximo Canje o habilidad rival, sin importar si modifica stats. |
| Ann | Indie | Cura 3 de Vida a un VTuber. | objetivo_cualquiera | Solo puede curar a un VTuber propio, no a uno rival. |
| Anny Sooul | Indie | Invoca 1 token Tae 0/2. | token_personalizado | Crea un token Mod del chat 1/1/1 en vez de Tae 0/2. |
| Anyelou | Facción | Destruye al VTuber que lo bloquee si su DEF es 2 o menos. | destruir_por_defensa | Compara el Ataque en vez de la DEF y se elige el rival en vez del bloqueador. |
| Anyeluz | Indie | 1 VTuber rival no puede atacar en su próximo turno. | no_atacar | La Parálisis además le impide bloquear. |
| ArceusGP | Indie | Pon en juego el token Silver 1/1. | token_nombrado | Crea el token genérico Mod del chat 1/1/1 en vez del token nombrado. |
| AriGatoVT | Facción | Tu próximo VTuber de este turno cuesta 2 Viewers menos. | descuento_por_tipo | La rebaja vale para la próxima carta de cualquier tipo. |
| AriGatoVT | Indie | Busca 1 VTuber de una facción que no controles y ponlo en tu mano. | buscar_otra_faccion | Busca cualquier VTuber, sin filtrar facción. |
| Arimi Princess | Facción | Tus otros VTubers y tokens ganan +1 ATK. | aura_otros_propios | El aura también le da +1 ATK a este VTuber, no solo a los otros. |
| Arimi Princess | Indie | Pon en juego 1 token Arichi 1/1. | token_nombrado | Crea el token genérico Mod del chat 1/1/1 en vez del token nombrado. |
| Arthur Dreamur | Indie | Busca 1 VTuber de coste 2 o menos y ponlo en tu mano. | filtro_coste | Busca cualquier VTuber, sin límite de coste. |
| Artistademedia | Facción | Copia el texto y los stats de otro VTuber en mesa hasta fin de turno. | copia_temporal | La copia es permanente, no hasta fin de turno. |
| Aru Shiori | Facción | Pon boca abajo 1 carta rival en mesa, oculta y sin efecto hasta tu próximo turno, y el rival descarta 1 carta al azar. | boca_abajo | En vez de ponerlo boca abajo, se sella: no ataca, no bloquea ni usa habilidades. |
| Arzo 19 Art | Indie | Recupera 1 VTuber Inspirae de tu Hiatus a tu mano. | faccion_nombrada | El motor filtra por la facción de la carta; coincide solo si la carta es Inspirae. |
| Ashirito Kamen Hero | Facción | Destierra 1 token rival o 1 carta del Hiatus rival. | elegir_modo | Solo destierra del Hiatus rival; se pierde la opción de desterrar un token. |
| AshleyGaming66 | Facción | Tus Tripulantes y tus otros VTubers de la facción ganan +1 ATK. | aura_tokens | Los tokens Tripulante no reciben el bonus salvo que cuenten como de la facción. |
| AshleyGaming66 | Indie | Invoca 1 token Tripulante 1/1. | token_personalizado | El motor crea un token Mod del chat 1/1/1 genérico, no el token nombrado. |
| Asriel Shirotoshi | Facción | Tu primera Arma de este turno cuesta 2 Viewers menos. | descuento_por_tipo | La rebaja vale para la próxima carta de cualquier tipo. |
| Astra-Hop | Facción | En lugar de ir al Hiatus, vuelve a tu mano. | volver_a_mano | Va al Hiatus y luego el jugador elige un VTuber de ahí (puede ser este) para la mano. |
| AstroWolf | Facción | Busca 1 VTuber de Star Wanderers y ponlo en tu mano. | buscar_por_faccion | Busca cualquier VTuber, sin filtrar Star Wanderers. |
| Asuwix | Indie | Pon en juego 1 token Copito. | token_personalizado | El token Copito se crea como Mod del chat 1/1/1. |
| Athena Kamelot | Facción | Envía 1 VTuber propio al Hiatus: gana 2 Viewers e invoca 1 token Mapache 1/1. | token_generico | Sacrifica otro VTuber y crea el token genérico Mod del chat en vez de Mapache. |
| Aurum Dola | Facción | Recupera 1 VTuber de coste 2 o menos de tu Hiatus a tu mano. | filtro_coste | Recupera cualquier VTuber, sin límite de coste. |
| Auzura kumo | Facción | La próxima carta Tecnológica que juegues este turno cuesta 2 Viewers menos. | descuento_por_tipo | El descuento aplica a tu próxima carta de cualquier tipo, no solo Tecnológica. |
| Axelot | Facción | Al final del turno, regresa del Hiatus a tu mano. | regresar_a_mano | Vuelve a la mano al instante (no al final del turno) y se elige cualquier VTuber del Hiatus. |
| axirdia | Facción | Paga 1 Viewer: busca 1 Arma o Escenario en tu mazo y ponlo en tu mano. | buscar_varios_tipos | Solo busca Arma; no permite elegir Escenario. |
| axirdia | Indie | Tu próxima Arma este turno cuesta 1 Viewer menos. | descuento_por_tipo | El descuento aplica a tu próxima carta de cualquier tipo, no solo Arma. |
| AyikyVT | Facción | Es inmune a cartas Netherbane rivales. | inmunidad_rival | También ignora cartas Netherbane propias. |
| AzterothMG | Facción | Reduce en 2 el Ataque del VTuber atacado; si llega a 0, va al Hiatus. | objetivo_combate | El motor no tiene alcance para el VTuber del combate; el jugador elige el objetivo rival. |
| Azu Night | Indie | Busca 1 VTuber de coste 2 o menos y ponlo en tu mano. | filtro_coste | Busca cualquier VTuber, sin límite de coste. |
| Azurapyon | Facción | Roba 2 cartas y descarta 1; luego Gira a Azurapyon y baraja 1 carta de tu Hiatus en tu mazo. | limite_efectos | Se omite barajar 1 carta del Hiatus en el mazo por el máximo de 3 efectos. |
| Azurapyon | Indie | Pon en juego 1 token Pyon 0/1. | token_personalizado | El motor crea un token Mod del chat 1/1/1 en vez del token Pyon 0/1. |
| Azuri Panda | Indie | Entra dormida (girada), gana +2 DEF mientras lo esté y roba 1 carta. | defensa_temporal | El +2 DEF es permanente, no solo mientras esté girada. |
| A𝚗𝚝𝚑𝚎ᵛᵗ | Indie | Pon en juego 1 token Homúnculo 1/1. | token_nombrado | Crea el token genérico Mod del chat 1/1/1 en vez del token nombrado. |
| BakujiroVT | Facción | Gana +2 ATK este turno y Arrollar. | arrollar | El motor no tiene Arrollar; solo aplica el +2 ATK. |
| BatiiVT | Indie | Pon en juego el token Marcos 1/1. | token_nombrado | Crea el token genérico Mod del chat 1/1/1 en vez del token nombrado. |
| Bjorn Draugr | Facción | Drena 1 Viewer al rival; si destruye a un VTuber, puede atacar otra vez. | condicional | Falta el ataque extra si destruye a un VTuber. |
| BlackNight | Facción | Aplica Ceguera a 2 cartas de la mano rival. | ceguera_parcial | Ciega toda la mano rival hasta tu próximo turno en vez de solo esas cartas. |
| BlackNight | Indie | Regresa 1 VTuber rival de coste 2 o menos a la mano. | filtro_coste | Sin límite de coste 2 o menos. |
| Bom Val | Facción | Sacrifícalo: inflige 2 de daño a cada VTuber rival y 1 al jugador rival. | sacrificarse | Se manda al Hiatus al final, no como coste. |
| BreadTheMaria | Indie | Pon en juego 1 token Panda Rojo 1/1. | token_nombrado | Crea el token genérico Mod del chat 1/1/1 en vez del token nombrado. |
| Break LvL UP | Facción | Gana +1 DEF permanente (máx. +3). | tope_stat | El +1 DEF no tiene tope de +3. |
| BrisuSama | Indie | Mira la mano rival; si ves un VTuber, gana +1 ATK este turno. | condicional | Se pierde el +1 ATK si ves un VTuber. |
| BT Rey Maquina | Facción | El primer Hechizo del rival hasta tu próximo turno cuesta 2 Viewers más. | impuesto_por_tipo | Encarece todas las cartas del rival, no solo su primer Hechizo. |
| BurandGo | Facción | Gira 1 VTuber rival hasta tu próximo turno y el rival descarta 1 carta al azar. | girar_hasta_proximo_turno | Girar hasta tu próximo turno se modela como Parálisis (no ataca ni bloquea). |
| BurandGo | Indie | Aplica Ceguera a 1 carta de la mano rival. | ceguera_parcial | Ciega toda la mano rival hasta tu próximo turno en vez de solo esas cartas. |
| Buucita | Indie | Invoca 1 token Patito (1/1). | token_generico | Crea un token Mod del chat 1/1/1 genérico, no el token nombrado. |
| cami Senpai | Facción | Gana +1 ATK y +1 DEF (máx. +3 en total). | tope_acumulado | No existe el tope de +3; se acumula cada turno sin límite. |
| Camila Nugget | Indie | Invoca 1 token Slime 1/1. | token_personalizado | Crea un token Mod del chat 1/1/1 en vez del token con nombre y stats propios. |
| Camy Kaiser | Facción | Gana +2 DEF y tus otros VTubers +1 DEF hasta tu próximo turno. | defensa_temporal | La Defensa queda permanente en vez de hasta tu próximo turno. |
| Can Megurin | Facción | Recupera 1 VTuber Fantasma o de tu facción de tu Hiatus a tu mano. | filtro_busqueda | Solo recupera VTubers de su facción; no admite Fantasmas de otra facción. |
| Candy Onion | Indie | Destierra 1 VTuber del Hiatus rival. | filtro_hiatus | desterrar_hiatus elige cualquier carta, no solo VTubers. |
| CanelitaVT | Facción | Rescata 1 VTuber Gaian Oracle o Star Wanderers del Hiatus a tu mano. | filtro_faccion | Recupera cualquier VTuber, sin filtrar por Gaian Oracle o Star Wanderers. |
| CEJ Papá Luchón | Indie | Copia texto y stats de 1 VTuber en juego hasta fin de turno. | copiar_temporal | La copia es permanente, no hasta fin de turno. |
| ChainaVT | Facción | Gana 1 Viewer y pon en juego 1 token Cactus 0/1 (máx. 3). | token_nombrado | Token genérico Mod del chat 1/1/1 en vez de Cactus 0/1, y sin el tope de 3. |
| ChainaVT | Indie | Pon en juego 1 token Cactus 0/1. | token_nombrado | Crea el token genérico Mod del chat 1/1/1 en vez de Cactus 0/1. |
| Chan Sama | Indie | Entra girada, roba 1 carta y gana +2 DEF mientras siga así. | defensa_condicional | El +2 DEF es permanente, no solo mientras siga girada. |
| Cherimint | Facción | Toma el control de 1 VTuber rival restringido hasta fin de turno. | condicional | No exige que el VTuber rival esté restringido. |
| Chery Rutherford | Facción | 1 VTuber rival no puede atacar ni activar habilidades hasta tu próximo turno. | sellar_sin_bloqueo | Sellar además impide bloquear. |
| Chia Nyakami | Facción | Tus VTubers Gaian Oracle y Primal Monarch son inmunes a cartas Netherbane. | aura_faccion_nombrada | Protege a todos tus VTubers, no solo a Gaian Oracle y Primal Monarch. |
| Chii Amano | Facción | Toma control de un VTuber rival con ATK 2 o menos hasta fin de turno. | tomar_control_por_atk | El motor limita por Coste 2 o menos en vez de ATK 2 o menos. |
| ChikoTina | Facción | Aplica Ceguera a 2 cartas de la mano rival. | ceguera_parcial | Ciega toda la mano rival hasta tu próximo turno en vez de solo esas cartas. |
| Chrome Cottomtail | Indie | Pon en juego 1 token Guardia Real. | token_personalizado | El token Guardia Real se crea como Mod del chat 1/1/1. |
| Chromy | Indie | Pon en juego 1 Escenario Bosque de tu mazo. | poner_en_juego_desde_mazo | Va a la mano en vez de ponerse en juego y no filtra por Bosque. |
| Ciner𖹭sa | Facción | Toma el control de 1 VTuber rival con ATK 2 o menos hasta fin de turno. | tomar_control_por_atk | El motor limita por Coste 2 o menos en vez de ATK 2 o menos. |
| CorrTheory | Facción | Da +1 DEF a otro VTuber aliado (máx. +3). | otro_propio_elegido | Puede elegirse a sí mismo y no hay tope +3. |
| CrispisVT | Facción | Reduce el ATK del VTuber atacado en 1 por cada VTuber Abyssal tuyo; si llega a 0, va al Hiatus. | objetivo_atacado | Se elige el objetivo en vez del atacado y cuenta la facción de la fuente, no solo Abyssal. |
| CrispisVT | Indie | Descarta 1 carta: el rival descarta 1 carta. | descarte_como_coste | El descarte propio no condiciona el resto y el rival descarta al azar. |
| Cryomante | Facción | El VTuber atacado queda con Parálisis hasta tu próximo turno. | objetivo_atacante | Eliges el VTuber rival en vez del atacado. |
| CukiVT | Facción | Reduce el ATK de un VTuber rival en 1 por cada VTuber de tu facción (máx. 3); si llega a 0, va al Hiatus. | tope | El motor no aplica el máximo de 3. |
| CukiVT | Indie | Pon en juego 1 token Galleta 1/1. | token_personalizado | El motor crea un token Mod del chat 1/1/1 genérico en vez del token nombrado. |
| Cuyvestre | Facción | Gana +1 DEF permanente (máx. +3). | tope_stat | El +1 DEF no tiene tope de +3. |
| Dahlia Ka'i | Indie | Invoca 1 token Fauna de la selva 1/1. | token_personalizado | El motor crea un token Mod del chat 1/1/1 genérico, no el token nombrado. |
| DaikiRichVT | Facción | Tus otros VTubers ganan +1 ATK. | aura_otros_propios | El aura también le da +1 ATK a este VTuber, no solo a los otros. |
| DanemiKrool | Facción | Tus Cocodrilos y tus otros VTubers de la facción ganan +1 ATK. | aura_tokens | Los tokens Cocodrilo no reciben el bonus salvo que cuenten como de la facción. |
| DanemiKrool | Indie | Invoca 1 token Cocodrilo 2/1. | token_personalizado | El token Cocodrilo 2/1 se crea como Mod del chat 1/1/1. |
| Danniel Cookies | Facción | Roba 1 carta; si controlas otro VTuber Animal, roba 1 más. | condicional | Roba siempre 1; se pierde la carta extra por controlar otro VTuber Animal. |
| Danniel Cookies | Indie | Otro VTuber aliado gana +1 ATK y +1 DEF. | otro_propio_elegido | Puede elegir a este mismo VTuber y cada bonus podría ir a uno distinto. |
| Danny Dee UwU | Indie | Mira las 3 cartas del tope, toma 1 y manda el resto al fondo. | elegir_del_tope | Se deja la elegida arriba y se roba; el resto no va obligatoriamente al fondo. |
| Darkaer | Indie | Es inmune a Escenarios mientras esté en mesa. | activador_continua | Pasa a continua por la regla de inmunidad. |
| Darkart VT | Facción | Reduce el ATK de 1 VTuber rival en 1 por cada aliado de su facción; si llega a 0, va al Hiatus. | conteo_faccion_incluye_fuente | El motor cuenta también a la fuente entre los VTubers de su facción. |
| Darkart VT | Indie | Invoca 1 token Diablillo 1/1. | token_personalizado | Crea un token Mod del chat 1/1/1 en vez del token con nombre y stats propios. |
| DarkcoreT | Indie | Devuelve a la mano un VTuber rival de coste 1. | filtro_coste | Sin límite de coste 1. |
| DarKFoxVT | Facción | Vuelve del Hiatus a tu mano y cura 2 PV al jugador. | recuperarse_a_si_mismo | Eliges un VTuber del Hiatus; puede ser este u otro. |
| DarkXPMC | Facción | Anula el efecto de una carta rival; si lo haces, inflige 1 de daño al jugador rival. | condicional | Anula el próximo Canje o habilidad rival y el daño al jugador no depende de que se anule algo. |
| DelfinVT | Facción | Toma el control de 1 VTuber Machina Revenant o Glitchborn rival hasta fin de turno. | filtro_faccion | No limita a Machina Revenant o Glitchborn. |
| Demoharu | Facción | Vuelve del Hiatus a tu mano. | volver_a_mano_propio | Elige cualquier VTuber del Hiatus, no solo a sí mismo. |
| Demoharu | Indie | Invoca el token Gatito Fantasma 1/1. | token_generico | Crea el token genérico Mod del chat 1/1/1 en vez del token con nombre propio. |
| Detectibear | Facción | El rival descarta 1 carta de su mano a tu elección. | descarte_elegido | El rival descarta al azar en vez de a tu elección. |
| Didi404 | Facción | Paga 2 Viewers: toma el control de 1 VTuber rival hasta fin de turno; queda Sellado. | sellar_prestado | El VTuber tomado no queda Sellado. |
| Didi404 | Indie | Busca 1 carta Glitchborn en tu mazo y ponla en tu mano. | buscar_cualquier_carta | Solo busca VTubers Glitchborn, no cualquier carta Glitchborn. |
| DiFaii | Facción | Gana 1 Viewer; si tienes menos Viewers que el rival, gana 2. | condicional | Siempre gana 1; se pierde el +1 extra si tienes menos Viewers que el rival. |
| DiFaii | Indie | Roba 2 cartas y descarta 1 al azar. | descarte_aleatorio_propio | Eliges la carta a descartar en vez de al azar. |
| Dima Rathnow | Facción | Busca 1 Arma artefacto en tu mazo y ponla en juego. | poner_en_juego_desde_mazo | El Arma va a la mano en vez de ponerse en juego y no filtra artefacto. |
| Diximonroll | Facción | Gira 1 VTuber rival hasta tu próximo turno y el rival descarta 1 carta al azar. | girar_hasta_proximo_turno | Se usa Parálisis 1 turno en vez de girarlo (no cuenta como girado). |
| DJ TheoSan | Facción | Baraja en su mazo 1 carta rival en juego. | objetivo_carta | Solo puede elegir un VTuber rival, no cualquier carta en juego. |
| DKay | Facción | Destierra 1 carta del Hiatus rival; si es Brujo / Nigromante, roba 1. | condicional | No roba 1 si la carta desterrada es Brujo / Nigromante. |
| dodgie | Facción | Regresa a tu mano; la próxima vez que entre, roba 1 carta. | regresar_a_mano | Se roba al instante en vez de la próxima vez que entre; se elige cualquier VTuber del Hiatus. |
| Don Jaibo | Facción | Se Gira, gana +3 DEF hasta tu próximo turno y roba 1 carta. | defensa_temporal | La DEF es permanente en vez de hasta tu próximo turno. |
| Doppious | Facción | Sacrifica 1 Horrorsito para drenar 2 Viewers del rival. | sacrificar_token | Sacrifica cualquier otro VTuber propio, no solo un Horrorsito. |
| Doppious | Indie | Invoca 1 token Horrorsito 1/1. | token_generico | Crea el token genérico Mod del chat 1/1/1 en vez del token con nombre propio. |
| Dracorusterra | Facción | Gana +2 ATK y Arrollar hasta el final de tu próximo turno. | ataque_temporal_prolongado | El +2 ATK es permanente en vez de hasta tu próximo turno y se omite Arrollar. |
| DragnellforceVT | Facción | Es inmune a Hechizos rivales. | inmunidad_solo_rival | La inmunidad también cubre tus propios Hechizos. |
| Drakopomsky | Facción | Gana +1 ATK permanente (máx. +3) y Arrollar en este ataque. | arrollar | Sin Arrollar ni tope de +3. |
| Drakopomsky | Indie | Es inmune a Hechizos mientras esté en mesa. | activador_continua | Pasa a continua por la regla de inmunidad. |
| DraxMaker | Facción | Baraja un VTuber rival de coste 2 o menos en el mazo de su dueño. | filtro_coste | Sin límite de coste 2 o menos. |
| Dreamy | Facción | Roba 1 carta y gana 1 Viewer si controlas 2 o más VTubers. | condicional | Se omite el Viewer condicionado a controlar 2 o más VTubers. |
| DreamyTomato | Facción | Ganas 1 Viewer; ganas 1 más si tienes 3 o más tokens Slime-Tomate. | condicional | Falta el Viewer extra con 3 o más tokens Slime-Tomate. |
| DreamyTomato | Indie | Invoca 1 token Slime-Tomate 0/1. | token_personalizado | Crea un token Mod del chat 1/1/1 en vez de Slime-Tomate 0/1. |
| Dreamzzage | Facción | Si otro VTuber aliado sigue en mesa, regresa a tu mano. | condicional | Recupera un VTuber del Hiatus a elección sin comprobar si queda otro aliado. |
| DSimshys | Indie | Tu próximo Hechizo de este turno cuesta 1 Viewer menos. | descuento_por_tipo | La próxima carta cuesta 1 menos, sin exigir que sea Hechizo. |
| Duster Guster | Indie | Invoca 1 token Soldado Dulce (1/1) con Guardia. | token_con_guardia | Crea un token Mod del chat 1/1/1 genérico, sin Guardia ni sus stats. |
| E V E R G U M 08 | Facción | Muele 1 carta de tu mazo y regresa del Hiatus a tu mano. | regresar_a_mano | Se elige cualquier VTuber del Hiatus, no necesariamente esta carta. |
| Edmundo | Indie | Busca 1 Hechizo elemental y ponlo en tu mano. | filtro_subtipo | Busca cualquier Hechizo, no solo elemental. |
| EnderTuki | Indie | Invoca 1 token Prototipo 1/1. | token_personalizado | El motor crea un token Mod del chat 1/1/1 genérico en vez del token nombrado. |
| Eri Phantomhive | Facción | Destruye 1 carta rival en mesa con DEF 2 o menos. | destruir_por_defensa | Compara el Ataque en vez de la DEF y solo afecta VTubers. |
| Erkendir von Darkclaw | Indie | 1 VTuber rival no puede atacar hasta tu próximo turno. | no_atacar | La Parálisis además le impide bloquear. |
| EudyDae | Indie | Invoca 1 token Criatura del bosque 1/1. | token_personalizado | El motor crea un token Mod del chat 1/1/1 genérico en vez del token nombrado. |
| Evann Silber | Facción | Gana +2 ATK este turno; si destruye a un VTuber, el daño sobrante va al jugador rival. | arrollar | Falta que el daño sobrante pase al jugador rival. |
| EvelinAkko | Indie | Pon en juego 1 token Negrín 1/1. | token_personalizado | El motor crea un token Mod del chat 1/1/1 genérico en vez del token nombrado. |
| EX: Porygon Z - Explicador de VTubers | Facción | Mira las 3 primeras cartas de tu mazo y pon 1 VTuber de ellas en tu mano. | buscar_en_tope | Busca en todo el mazo en vez de solo entre las 3 primeras. |
| EXENTASER | Facción | Barájala en tu mazo y roba 1 carta. | volver_a_mano_propio | Baraja una carta elegida de tu Hiatus (puede ser esta) en vez de solo esta. |
| Eyra Flamenko | Facción | 1 VTuber rival no puede atacar hasta tu próximo turno. | solo_no_atacar | Parálisis además impide bloquear. |
| Faceless One | Facción | El VTuber que le hizo daño no puede atacar en su próximo turno. | objetivo_atacante | Se elige el rival en vez del que lo dañó y además no podrá bloquear. |
| Fanny | Facción | Mira la mano rival y obliga a descartar 1 carta. | descarte_elegido | El rival descarta al azar en vez de una carta elegida. |
| Fanty Boo | Facción | Recupera otro VTuber de tu Hiatus a tu mano. | excluir_fuente | El motor no excluye a este VTuber de la elección. |
| Fanty Boo | Indie | Pon en juego 1 token Alma. | token_personalizado | El token Alma se crea como Mod del chat 1/1/1. |
| Fenicchi | Facción | Regresa a tu mano al final del turno y roba 1. | volver_a_mano_propio | Vuelve al instante y a elección del Hiatus, no al final del turno. |
| FirentWolfen | Facción | Tras este ataque, puede atacar otra vez este turno. | ataque_doble | Se repite en cada ataque, así que podría encadenar más de dos ataques. |
| Firshi | Facción | Gira al VTuber que la dañó hasta su próximo turno y baraja 1 carta de tu Hiatus en tu mazo. | objetivo_combate | El motor no tiene alcance para el VTuber del combate; el jugador elige el objetivo rival. |
| Firshi | Indie | Un aliado cura 2 de Vida y gana +1 DEF. | mismo_objetivo | Son dos elecciones separadas; el jugador debe elegir el mismo aliado. |
| Fluffy_byte | Facción | Roba 2 cartas y descarta 1; si descartas un Hechizo, gana 1 Viewer. | condicional | Falta el Viewer si descartas un Hechizo. |
| Fluffy_byte | Indie | Invoca el token Conejito (slime 0/1). | token_personalizado | Crea un token Mod del chat 1/1/1 en vez de Conejito 0/1. |
| Fran42Resg | Facción | Copia el texto de un VTuber de tu Hiatus hasta fin de turno. | copiar_temporal | copiar también copia stats y no expira a fin de turno. |
| Fran42Resg | Indie | Descarta 1 carta: gana +1 ATK y +1 DEF. | coste_descartar | El descarte no es coste: gana los stats aunque no tenga cartas en mano. |
| Fraxter | Facción | Invoca 1 token Creación 1/1 y gana 1 Viewer extra. | token_generico | Crea el token genérico Mod del chat 1/1/1 en vez del token con nombre propio. |
| FShiro | Facción | El VTuber que le hizo daño no puede atacar hasta tu próximo turno. | objetivo_atacante | Eliges el objetivo en vez del que hizo daño, y la Parálisis además impide bloquear. |
| Funny Pink | Facción | 1 VTuber rival con ATK 2 o menos pasa a tu lado hasta fin de turno. | filtro_ataque | Filtra por coste 2 o menos en vez de ATK 2 o menos. |
| Gabuto | Facción | Inflige 2 de daño al VTuber que lo dañó; si es Netherbane, inflige 3. | objetivo_atacante | Se elige el rival en vez del que lo dañó y no hace 3 contra Netherbane. |
| Gala Yaki | Indie | Invoca 1 token Pulpito (1/1). | token_generico | Crea un token Mod del chat 1/1/1 genérico, no el token nombrado. |
| GamemasterTom | Facción | Busca en tu mazo 1 carta Glitchborn de coste 2 o menos y llévala a tu mano. | filtro_coste | Solo VTubers Glitchborn y sin límite de coste 2 o menos. |
| Gamz Botones | Indie | Invoca 1 token Tomate Guardián (0/2) con Guardia. | token_con_guardia | Crea un token Mod del chat 1/1/1 genérico, sin Guardia ni sus stats. |
| Gati | Indie | Pon en juego 1 token Gato. | token_personalizado | El token Gato se crea como Mod del chat 1/1/1. |
| GelPatLu | Indie | Invoca 1 token Copetón 1/1. | token_personalizado | El motor crea un token Mod del chat 1/1/1 genérico, no el token nombrado. |
| GeragerVT | Facción | Inflige 2 de daño al VTuber que lo dañó. | objetivo_combate | El motor no tiene alcance para el VTuber del combate; el jugador elige el objetivo rival. |
| Ghoshiro Fuwashi | Indie | Toma el control de 1 VTuber rival con ATK 1 o menos hasta fin de turno. | prestar_por_ataque | Limita por Coste 1 o menos en vez de ATK 1 o menos. |
| Glorita Pantherae | Indie | Gana +2 DEF hasta tu próximo turno. | defensa_temporal | El +2 DEF es permanente, no hasta tu próximo turno. |
| Godty | Indie | Pon en juego 1 token Fluffy 1/1. | token_personalizado | El motor crea un token Mod del chat 1/1/1 genérico en vez del token nombrado. |
| GoldenCraft VT | Facción | Tus otros VTubers Machina Revenant y Terran ganan +1 ATK. | aura_faccion_nombrada | Aplica a los otros VTubers de la facción de la fuente, no a las facciones nombradas. |
| Gomurya The Alien | Indie | Pon en juego 1 token Xenomorfo 1/1. | token_nombrado | Crea el token genérico Mod del chat 1/1/1 en vez del token nombrado. |
| Gumi Seiryu | Facción | Ni ella ni tus VTubers Humanos pueden ser afectados por Hechizos rivales. | filtro_tipo_vtuber | Solo protege a esta carta (no a tus Humanos) y contra cualquier Hechizo, no solo rivales. |
| Gwenn Von Micte | Facción | Rescata otro VTuber del Hiatus a tu mano. | excluir_fuente | Podría elegirse a sí mismo; el texto pide otro VTuber. |
| HAGANEMIKU01VT | Facción | Baraja un VTuber rival de coste 3 o menos en el mazo de su dueño. | filtro_coste | Sin límite de coste 3 o menos. |
| HAGANEMIKU01VT | Indie | Devuelve a la mano una carta rival de coste 1. | filtro_coste | Solo VTubers y sin límite de coste 1. |
| Haji Castella | Facción | No puede ser afectada por Hechizos ni Armas rivales. | inmunidad_solo_rival | La inmunidad también bloquea Hechizos y Armas propias, no solo rivales. |
| Happy Pizza | Facción | Envía 1 token Pizza al Hiatus: gana 2 Viewers. | sacrificar_token | Sacrifica cualquier otro VTuber propio, no solo un token Pizza. |
| Happy Pizza | Indie | Pon en juego 1 token Pizza. | token_generico | Crea un token Mod del chat 1/1/1 genérico, no el token nombrado. |
| Harper Strikes | Facción | El VTuber que la dañó y otro rival quedan en Parálisis hasta su próximo turno. | objetivo_combate | Se eligen dos VTubers rivales en vez de forzar al que la dañó. |
| Harper Strikes | Indie | Invoca 1 token Cervatillo 1/1. | token_personalizado | El motor crea un token Mod del chat 1/1/1 genérico en vez del token nombrado. |
| HaruarVT | Facción | Tu primer Bardo de este turno cuesta 2 Viewers menos. | descuento_por_tipo | La próxima carta cuesta 2 menos, sin exigir que sea Bardo. |
| Hatzuki Hoshi | Indie | Invoca el token Hoshi (1/1). | token_generico | Crea un token Mod del chat 1/1/1 genérico, no el token nombrado. |
| Hexa BlackStar | Facción | Tus tokens Pony y tus otros VTubers de la facción ganan +1 ATK. | aura_excluir_fuente | No incluye a los tokens Pony. |
| Hexa BlackStar | Indie | Invoca 1 token Pony 1/1. | token_generico | Crea el token genérico Mod del chat 1/1/1 en vez del token con nombre propio. |
| HexMasterSword | Facción | Trae 1 token o VTuber de coste 1 de tu Hiatus a la mesa. | invocar_token | Solo trae VTubers de coste 1 o menos, no tokens. |
| Hey Yoru VT | Facción | El atacante pierde 1 ATK; si llega a 0, va al Hiatus. | objetivo_atacante | Eliges el VTuber rival en vez del atacante. |
| Hi Genuz | Indie | Devuelve 1 VTuber rival de coste 2 o menos a la mano de su dueño. | filtro_coste | Devolver no filtra por coste 2 o menos. |
| Hiei | Facción | Reduce en 2 el ATK del VTuber atacado; si llega a 0, va al Hiatus. | objetivo_atacado | Se elige el VTuber rival en vez del atacado. |
| Hikari Ookami | Facción | Paga 1 Viewer para anular 1 Hechizo rival. | anular_filtrado | Anular cancela el próximo Canje o habilidad rival, no solo un Hechizo. |
| Hikari Ookami | Indie | Cura 2 de Vida a un VTuber. | objetivo_cualquiera | Solo puede curar VTubers propios, no cualquier VTuber. |
| Hikari Yumeno | Indie | Busca 1 Escenario Templo y ponlo en tu mano. | buscar_subtipo | Busca cualquier Escenario, sin filtrar Templo. |
| Hikaria | Facción | Gana +1 Vida permanente (máx. +3) y cura 1 a cada VTuber aliado. | tope_stat | El +1 Salud se acumula cada turno sin tope de +3. |
| Himarivt | Indie | Invoca 1 token Girasol 0/1. | token_personalizado | Crea un token Mod del chat 1/1/1 en vez de Girasol 0/1. |
| hitoriperezvt | Facción | Paga 2 Viewers: vuelve del Hiatus a tu mano. | recuperarse_a_si_mismo | Eliges un VTuber del Hiatus; puede ser este u otro. |
| Honey Label | Indie | Busca 1 VTuber animal y ponlo en tu mano. | buscar_filtrado | Busca cualquier VTuber, no solo uno animal. |
| Horikawa Jenny | Facción | Mira la mano rival y elige 1 carta para que la descarte. | descarte_elegido | El descarte es al azar, no elegido tras mirar. |
| Huetito | Indie | Pon en juego 1 token Pollito. | token_generico | Crea un token Mod del chat 1/1/1 genérico, no el token nombrado. |
| Huntleo | Facción | Mira 3 cartas del tope; si hay un Hechizo, ponlo en tu mano. | mirar_y_tomar | Miras 3 y robas la de arriba aunque no haya Hechizo. |
| iAlyx | Facción | Busca 1 carta Dreamlike o Star Wanderers de tu mazo y ponla en tu mano. | buscar_por_faccion | Busca cualquier VTuber, sin filtrar Dreamlike ni Star Wanderers. |
| Igna-Lun Darklium | Facción | Envía al Hiatus un VTuber rival de coste 3 o menos. | filtro_coste | Limita por Ataque 3 o menos en vez de coste. |
| Ikki Pudú | Indie | Pon en juego 1 token Pudú. | token_generico | Crea un token Mod del chat 1/1/1 genérico, no el token nombrado. |
| ImCxcyVT | Indie | Invoca 1 token Cxctrellita 0/1. | token_generico | Crea el token genérico Mod del chat 1/1/1 en vez del token con nombre y stats propios. |
| Imperium Kosumo | Facción | Pon en juego 1 Horror cósmico de coste 2 o menos de tu mano. | invocar_filtrado | Pone en juego cualquier VTuber de coste 2 o menos, no solo un Horror cósmico. |
| InfortuniiVT | Indie | Otro VTuber aliado gana +1 ATK este turno. | excluir_fuente | Podría elegirse a sí mismo; el texto pide otro aliado. |
| Iona N'nyarr | Indie | Pon en juego 1 token Mecha. | token_personalizado | El token Mecha se crea como Mod del chat 1/1/1. |
| Irelyth | Indie | Invoca 1 token Demonio del Pacto 1/1. | token_personalizado | Crea un token Mod del chat 1/1/1 en vez del token con nombre y stats propios. |
| Irith Dream | Facción | Tus otros VTubers de la facción son inmunes a los Hechizos rivales. | inmunidad_rival | La inmunidad cubre también los Hechizos propios. |
| ItsNoah | Indie | Tu próximo Hechizo de este turno cuesta 1 Viewer menos. | descuento_por_tipo | La próxima carta cuesta 1 menos, sin exigir que sea Hechizo. |
| ItzMokaccino | Facción | Envía 1 VTuber propio al Hiatus: busca cualquier carta de tu mazo y drena 1 Viewer del rival. | buscar_cualquier_carta | Busca solo un VTuber (no cualquier carta) y el sacrificado debe ser otro VTuber. |
| Jackpunk | Facción | Tus Armas y VTubers cuestan 1 Viewer menos este turno. | descuento_todas | Solo la próxima carta cuesta 1 menos, no todas las Armas y VTubers. |
| Jakigun (Conexión Tamers) | Indie | Pon en juego 1 token Compañero 1/1. | token_personalizado | El motor crea un token Mod del chat 1/1/1 genérico en vez del token nombrado. |
| Javii Neko | Facción | Vuelve a tu mano. | volver_a_mano_propio | Recupera cualquier VTuber de tu Hiatus (puede ser este) en vez de solo este. |
| Javii Neko | Indie | Destierra 1 VTuber de cualquier Hiatus. | desterrar_cualquier_hiatus | Solo destierra del Hiatus rival, no del propio, y cualquier carta. |
| Jelite V | Facción | Paraliza al VTuber que lo dañó hasta el final de su próximo turno. | objetivo_combate | Se elige el VTuber rival en vez de afectar al que lo dañó. |
| JeStar | Indie | Pon en juego 1 token Espectro 1/1. | token_nombrado | Crea el token genérico Mod del chat 1/1/1 en vez del token nombrado. |
| Jexreton | Facción | Reduce el ATK de un VTuber rival en 1 por cada VTuber de tu facción (máx. 3); si llega a 0, va al Hiatus. | tope | El motor no aplica el máximo de 3. |
| Jexreton | Indie | Busca 1 VTuber Demonio o Dragón en tu mazo y ponlo en tu mano. | filtro_busqueda | buscar no filtra Demonio o Dragón: puede buscar cualquier VTuber. |
| JimenitaVT | Facción | El rival descarta 1 carta que tú elijas; si era VTuber, drena 1 Viewer. | descarte_elegido | El descarte es al azar y falta el drenaje si era VTuber. |
| Joven Link | Facción | Gana 1 Viewer, o 2 si controlas 2 o más tokens Abeja. | condicional | Siempre gana 1; se pierde el +1 por tokens Abeja. |
| Joven Link | Indie | Pon en juego 1 token Abeja. | token_generico | Crea un token Mod del chat 1/1/1 genérico, no el token nombrado. |
| Joy The Goblin | Facción | Pon en juego 2 tokens Lacayo 1/1. | token_nombrado | Crea 2 tokens genéricos Mod del chat 1/1/1 en vez de Lacayo 1/1. |
| Kanade Koodo | Facción | Copia el texto de un VTuber en mesa hasta fin de turno. | copiar_temporal | copiar también copia stats y no expira a fin de turno. |
| Kanade Koodo | Indie | Mira las 3 primeras cartas de tu mazo; añade 1 a tu mano y manda el resto al fondo. | mirar_y_tomar | Se ordena el tope y se roba la elegida; el resto puede quedar arriba en vez de ir forzosamente al fondo. |
| KanahVT | Facción | Reduce en 2 el ATK del VTuber que la dañó; si llega a 0, va al Hiatus. | objetivo_combate | Se elige el VTuber rival en vez de afectar al que la dañó. |
| Kani | Indie | Invoca 1 token Cangrejo (0/2) con Guardia. | token_con_guardia | Crea un token Mod del chat 1/1/1 genérico, sin Guardia ni sus stats. |
| KAORI BLAZE | Facción | Toma control de un VTuber rival con ATK 2 o menos hasta fin de turno. | tomar_control_por_atk | El motor limita por Coste 2 o menos en vez de ATK 2 o menos. |
| Karma | Facción | Reduce 2 el ATK del VTuber que la dañó; si llega a 0, va al Hiatus. | objetivo_atacante | Se elige el rival en vez del que la dañó. |
| Katarina Akina | Indie | Invoca 1 token Espíritu de planta 1/1. | token_personalizado | El motor crea un token Mod del chat 1/1/1 genérico, no el token nombrado. |
| Katilamon | Facción | Busca 1 VTuber Dragón en tu mazo y ponlo en tu mano. | filtro_busqueda | buscar no filtra por tipo Dragón: puede buscar cualquier VTuber. |
| Katrya Desybell | Facción | Toma el control de 1 VTuber rival con ATK 2 o menos hasta fin de turno. | tomar_control_por_atk | El motor limita por Coste 2 o menos en vez de ATK 2 o menos. |
| Katsugo | Indie | Mira las 3 primeras cartas de tu mazo y manda 1 al fondo. | mirar_tope_limite | Permite mandar al fondo cualquier cantidad y reordenar, no exactamente 1. |
| Keiga King | Indie | Invoca 1 token Pingüino 1/1. | token_personalizado | El motor crea un token Mod del chat 1/1/1 genérico en vez del token nombrado. |
| Key Ami VT | Facción | Busca 1 Escenario o 1 carta de coste 2 o menos de tu mazo y ponla en tu mano. | buscar_por_coste | Solo busca Escenario; no ofrece la opción de carta de coste 2 o menos. |
| Khiby | Indie | Invoca 1 token Cerdito 1/1. | token_personalizado | El motor crea un token Mod del chat 1/1/1 genérico, no el token nombrado. |
| Kim Ookami | Facción | Gana 1 Viewer por cada token Kimmie que controles (máx. 2). | contador | Siempre da 1 Viewer; no depende de cuántos Kimmie controles. |
| Kim Ookami | Indie | Pon en juego 1 token Kimmie. | token_personalizado | El token Kimmie se crea como Mod del chat 1/1/1. |
| Kinetic | Indie | Busca 1 VTuber de coste 2 o menos y ponlo en tu mano. | filtro_coste | Busca cualquier VTuber, sin límite de coste. |
| Kirigumo ♡ Orpine | Facción | Cada VTuber aliado cura 1 de Vida; con 2+ Marimos ganas 1 Viewer temporal. | condicional | Se omite el Viewer condicionado a tener 2+ Marimos. |
| Kirigumo ♡ Orpine | Indie | Invoca 1 token Marimo 0/1. | token_personalizado | El token Marimo 0/1 se crea como Mod del chat 1/1/1. |
| Kirikofps | Facción | Tus tokens y tus otros VTubers que compartan facción reciben +1 ATK. | aura_tokens | Los tokens no reciben el bonus. |
| Kirikofps | Indie | Invoca 1 token Gatito 1/1. | token_personalizado | El motor crea un token Mod del chat 1/1/1 genérico, no el token nombrado. |
| Kitsu | Facción | Toma control de 1 VTuber rival con ATK 2 o menos hasta fin de turno. | filtro_ataque | Limita por coste 2 o menos en vez de ATK 2 o menos. |
| Kitsura VTuber | Indie | Invoca 1 token Calaverita 0/1. | token_personalizado | Crea un token Mod del chat 1/1/1 en vez de Calaverita 0/1. |
| Kotoko Usagawa | Indie | Invoca 1 token Nubito (1/1). | token_generico | Crea un token Mod del chat 1/1/1 genérico, no el token nombrado. |
| Kou Koi | Facción | Paraliza al VTuber que le hizo daño e inflígele 1 de daño. | objetivo_combate | El motor no tiene alcance para el VTuber del combate; el jugador elige el objetivo rival. |
| KOZ | Indie | Mira la mano rival y descarta 1 carta de ella. | descarte_elegido | El descarte es al azar, no elegido tras mirar. |
| Krusheku | Indie | Copia los stats de un VTuber aliado. | copiar_solo_stats | copiar también copia habilidades y puede elegir cualquier VTuber en mesa, no solo aliados. |
| Kumita | Facción | Copia la habilidad de otro Bardo aliado en mesa hasta fin de turno. | copia_temporal | Copia también stats, es permanente y no exige que sea Bardo. |
| Kuni Kiyohara | Facción | Tus VTubers son inmunes a efectos de cartas Mutant rivales. | inmunidad_faccion_cartas | Cubre efectos de VTubers Mutant, no de otras cartas de esa facción. |
| Kuro Amy | Facción | Rescata 1 VTuber del Hiatus a mesa; no puede usar habilidades hasta tu próximo turno. | revivir_a_mesa | No le impide usar habilidades hasta tu próximo turno. |
| Kuro Neko Alola | Indie | Busca 1 VTuber Brujo / Nigromante y ponlo en tu mano. | buscar_subtipo | Busca cualquier VTuber, sin filtrar Brujo/Nigromante. |
| Kuroiith | Indie | Invoca el token Yuki (1/1). | token_generico | Crea un token Mod del chat 1/1/1 genérico, no el token nombrado. |
| Kyronix | Indie | Mira la primera carta de tu mazo; puedes enviarla al Hiatus. | mirar_y_moler | La carta mirada puede ir al fondo del mazo en vez de al Hiatus. |
| Kyu VT | Facción | Drena 1 Viewer del rival; si no tiene Viewers, inflige 2 de daño a su jugador. | condicional | Solo drena; se pierde el daño al jugador si no tiene Viewers. |
| La Woneja | Facción | Recupera otro VTuber de tu Hiatus a tu mano. | excluir_fuente | El motor no excluye a este VTuber de la elección. |
| La Woneja | Indie | Busca 1 VTuber demonio y ponlo en tu mano. | buscar_subtipo | Busca cualquier VTuber, sin filtrar demonio. |
| Lalolined | Facción | Tus cartas cuestan 1 Viewer menos este turno. | descuento_global | El descuento solo aplica a la próxima carta, no a todas las del turno. |
| Lani The Bunny | Facción | El atacante queda con Parálisis hasta tu próximo turno. | vtuber_atacado | Paraliza a un rival elegido, no necesariamente al atacante. |
| Lani The Bunny | Indie | Es inmune a Hechizos mientras esté en mesa. | activador_continua | Pasa a continua por la regla de inmunidad. |
| LappFuhrer 4rt Reich | Facción | 1 VTuber rival no puede atacar ni activar habilidades hasta tu próximo turno. | sellar_sin_bloqueo | Sellar además le impide bloquear. |
| LaSandyVT | Facción | Roba 1 carta; si un VTuber propio atacó este turno, roba 2 en su lugar. | condicional | Siempre roba 1; se omite el robo extra si un VTuber propio atacó. |
| LaSandyVT | Indie | Pierde 1 de Ataque y tus otros VTubers ganan +1 Ataque este turno. | otros_propios | No hay alcance para tus otros VTubers; este VTuber recibe -1 permanente y +1 este turno. |
| LaTwosky76 | Facción | El defensor queda en Parálisis hasta su próximo turno y pierde 1 ATK. | objetivo_combate | Se elige el VTuber rival en vez del defensor y con 0 ATK va al Hiatus. |
| League Of Penguins | Facción | Busca 1 VTuber de coste 2 o menos en tu mazo y ponlo en tu mano. | filtro_coste | buscar no filtra por coste 2 o menos. |
| League Of Penguins | Indie | Pon en juego 1 token Pingüino 1/1. | token_nombrado | Crea el token genérico Mod del chat 1/1/1 en vez del token nombrado. |
| LearsikunVT | Facción | Es inmune a cartas Netherbane. | inmunidad_faccion_cartas | Cubre efectos de VTubers Netherbane, no de otras cartas de esa facción. |
| Leilani Sylvaine | Indie | Invoca el token Tutito 1/1. | token_generico | Crea el token genérico Mod del chat 1/1/1 en vez del token con nombre propio. |
| LeiVT | Facción | Una vez por partida, vuelve del Hiatus a tu mano. | recuperarse_a_si_mismo | Puede elegir otro VTuber y no tiene límite por partida. |
| Leshuga | Indie | Mira 2 cartas del tope, toma 1 y manda la otra al fondo. | mirar_y_tomar | Ordenas las 2 y robas la de arriba; el motor no obliga a mandar la otra al fondo. |
| Lexa VT | Indie | Invoca 1 token Kitsune 1/1. | token_personalizado | Crea un token Mod del chat 1/1/1 en vez del token con nombre y stats propios. |
| Liadoll | Facción | Toma el control de 1 VTuber rival con ATK 2 o menos hasta fin de turno. | tomar_control_por_atk | El motor limita por Coste 2 o menos en vez de ATK 2 o menos. |
| Lii Indigo | Facción | Tus VTubers de coste 2 o menos cuestan 1 Viewer menos este turno. | descuento_global | Solo la próxima carta cuesta 1 menos, sin limitar a VTubers de coste 2 o menos. |
| Lii Indigo | Indie | Busca 1 VTuber de coste 1 de tu mazo y ponlo en tu mano. | buscar_por_coste | Buscar no filtra por coste 1. |
| Lillia Luminaria | Indie | Busca 1 Escenario de bosque y ponlo en tu mano. | filtro_subtipo | Busca cualquier Escenario, no solo de bosque. |
| Limmy | Facción | Anula la activación de 1 efecto o carta rival. | anular_inmediato | Anula preventivamente el próximo Canje o habilidad rival, no una activación en curso. |
| Lirin | Indie | Entra Girada y roba 1 carta; al enderezarse, gana +1 ATK hasta fin de turno. | bonus_al_enderezar | Se omite el +1 ATK al enderezarse. |
| Lirith Nya | Facción | Vuelve a tu mano y roba 1 carta. | volver_a_mano_propio | Recupera un VTuber del Hiatus a elección (puede ser este). |
| Lizberry | Facción | Busca 1 carta, ponla en tu mano y luego descarta 1 carta. | buscar_cualquier_carta | Solo busca VTuber, no cualquier carta. |
| LlamitaSpain | Facción | Pon en juego 1 token Brote 0/2. | token_nombrado | Crea el token genérico Mod del chat 1/1/1 en vez de Brote 0/2. |
| Lornychi | Indie | 1 carta rival en mesa queda con Ceguera hasta tu próximo turno. | ceguera_a_carta | La Ceguera del motor afecta la mano del rival, no a una carta en mesa. |
| Lost Succubus | Indie | Toma el control de 1 VTuber rival con ATK 1 o menos hasta fin de turno. | prestar_por_ataque | Limita por Coste 1 o menos en vez de ATK 1 o menos. |
| Lotrun01 | Facción | Tus Armas y Hechizos cuestan 1 Viewer menos este turno. | descuento_multiple | Solo abarata la próxima carta, no todas las Armas y Hechizos del turno. |
| Lucian Draven | Facción | Paga 2 Viewers: regresa a mesa e Invoca 1 token Cuervo 1/1. | revivir_a_mesa | Puede elegir cualquier VTuber del Hiatus y el token es el genérico. |
| Lucian Draven | Indie | Invoca 1 token Cuervo 1/1. | token_generico | Crea el token genérico Mod del chat 1/1/1 en vez del token con nombre propio. |
| Lucio_Perez00 | Indie | Pon en juego 1 token Compañero de luz 1/1. | token_nombrado | Crea el token genérico Mod del chat 1/1/1 en vez del token nombrado. |
| Lucketry | Facción | Destierra 2 cartas del Hiatus rival e invoca 1 token Rata 1/1. | token_personalizado | El motor crea un token Mod del chat 1/1/1 genérico en vez del token nombrado. |
| Lucy Vaquita | Indie | Entra girada, gana +2 DEF mientras lo esté y roba 1 carta. | defensa_temporal | El +2 DEF es permanente, no solo mientras esté girada. |
| Luiz Metara | Facción | Mira la mano del rival y descarta 1 carta que no sea VTuber. | descarte_elegido | El rival descarta al azar en vez de una carta no VTuber elegida. |
| Lyneko | Facción | Pon en juego 1 VTuber de tu Hiatus con ATK 2 o menos. | invocar_por_atk | El motor limita por Coste 2 o menos en vez de ATK 2 o menos. |
| Lyra Oceanelle | Facción | Paraliza al VTuber defensor y a otro VTuber rival hasta tu próximo turno. | objetivo_atacante | Eliges ambos objetivos en vez del defensor y otro. |
| Lyra Oceanelle | Indie | Mira las 3 primeras cartas de tu mazo y pon 1 en tu mano. | mirar_y_tomar | Ordenas las 3 y robas la elegida; las otras se quedan arriba o al fondo. |
| Lyra Stella | Indie | Busca a Cygnus Stella en tu mazo. | buscar_filtrado | Busca cualquier VTuber, no solo a Cygnus Stella. |
| Maerina | Facción | Destierra 1 carta de cualquier Hiatus. | desterrar_hiatus_cualquiera | Solo puede desterrar del Hiatus rival, no del propio. |
| Magic Gladius | Facción | El primer Hechizo que juegues este turno cuesta 2 Viewers menos. | descuento_filtrado | El descuento vale para la próxima carta de cualquier tipo, no solo un Hechizo. |
| Mai Noboshi | Facción | Tus otros VTubers de su facción con Arma ganan +1 ATK. | requisito_arma | Da +1 ATK a los de la facción aunque no tengan Arma. |
| Mai Noboshi | Indie | Busca 1 Arma Espada y ponla en tu mano. | buscar_subtipo | Busca cualquier Arma, sin filtrar Espada. |
| Mai say Meow | Facción | Devuelve 1 carta rival en juego a la mano de su dueño. | objetivo_carta | Solo puede elegir un VTuber rival, no cualquier carta en juego. |
| Mai say Meow | Indie | Pon boca abajo 1 carta rival en mesa, oculta hasta tu próximo turno, y baraja 1 carta de tu Hiatus en tu mazo. | boca_abajo | En vez de ponerlo boca abajo, se sella: no ataca, no bloquea ni usa habilidades. |
| Mai Wakamori | Facción | Tus otros VTubers aliados ganan +1 ATK. | aura_excluir_fuente | El aura también le da +1 ATK a la propia fuente. |
| Mako Doppelganger | Indie | Copia el ATK y la DEF de un VTuber en mesa hasta fin de turno. | copia_temporal | Copia también Salud y habilidades, y es permanente, no hasta fin de turno. |
| MandraMatoon | Facción | Vuelve del Hiatus a tu mano y roba 1 carta. | recuperarse_a_si_mismo | Eliges un VTuber del Hiatus; puede ser este u otro. |
| ManzanaR13 | Facción | Da +2 DEF a un VTuber aliado y cúralo 2. | mismo_objetivo | Son dos elecciones separadas; el jugador debe elegir el mismo VTuber. |
| Mari Nanjo | Indie | Copia el ATK y la DEF de un VTuber en mesa. | copiar_solo_stats | copiar también copia Salud y habilidades. |
| MarshmallowVT | Facción | La próxima carta de Hechizo que juegues este turno cuesta 2 Viewers menos. | filtro_descuento | El descuento aplica a la próxima carta de cualquier tipo, no solo a un Hechizo. |
| Maru Fideos | Facción | Tus cartas Feastlords y Terran cuestan 1 Viewer menos este turno. | descuento_global | Solo la próxima carta cuesta 1 menos, sin limitar a Feastlords y Terran. |
| Maru Maru | Indie | Invoca 1 token Shaggy 1/1. | token_personalizado | Crea un token Mod del chat 1/1/1 en vez del token con nombre y stats propios. |
| Mattoposhi | Indie | Invoca 1 token Peluche 0/2. | token_personalizado | El token Peluche 0/2 se crea como Mod del chat 1/1/1. |
| Meica05 | Facción | Inflige 2 de daño a un VTuber o al jugador rival. | elegir_modo | Solo daña a un VTuber rival; se pierde la opción de dañar al jugador. |
| Meica05 | Indie | Invoca a su compañera 05 como token 1/1. | token_personalizado | El motor crea un token Mod del chat 1/1/1 genérico, no el token nombrado. |
| Meliinlive | Facción | Tus otros VTubers Resonantia y Primal Monarch ganan +1 ATK este turno. | aura_faccion_nombrada | Aplica a los otros VTubers de la facción de la fuente, no a las facciones nombradas. |
| Melty Hitoru | Indie | Invoca 1 token Wanko 1/1. | token_personalizado | Crea un token Mod del chat 1/1/1 en vez del token con nombre y stats propios. |
| Mendori | Indie | Invoca 1 token Ganado 0/2. | token_generico | Crea el token genérico Mod del chat 1/1/1 en vez del token con nombre y stats propios. |
| Merie Black | Facción | Invoca 1 token Brote 0/1 y ganas 1 Viewer temporal. | token_personalizado | El token Brote 0/1 se crea como Mod del chat 1/1/1. |
| Merie Black | Indie | Cura 2 de Vida a un VTuber. | objetivo_cualquiera | Solo puede curar VTubers propios, no cualquier VTuber. |
| Micchi285 | Facción | Regresa a la mano 1 VTuber rival de coste 2 o menos. | filtro_coste | Devolver no filtra por coste 2 o menos. |
| Micchi285 | Indie | Busca su forma Diosa del mar en tu mazo. | buscar_filtrado | Busca cualquier VTuber, no solo su forma Diosa del mar. |
| Michiyo Mao | Facción | Puede atacar dos veces este turno. | ataque_doble | Hay que activarla tras el primer ataque para prepararlo y atacar de nuevo. |
| Michy | Indie | Invoca el token Rukin (1/1). | token_generico | Crea un token Mod del chat 1/1/1 genérico, no el token nombrado. |
| Midnight Axolotl | Facción | Cura 3 a sí misma y gana +1 DEF permanente (máx. +3). | tope_stat | El +1 DEF no tiene tope de +3. |
| Midnight Axolotl | Indie | 1 carta rival en mesa queda con Ceguera hasta tu próximo turno. | ceguera_a_carta | La Ceguera del motor afecta la mano del rival, no a una carta en mesa. |
| Miiela | Facción | Gana 1 Viewer por cada VTuber o token animal propio en juego (máx. 2). | contador | Siempre da 1 Viewer; no escala con los animales en juego. |
| Miiela | Indie | Pon en juego 1 token Ratsupp. | token_personalizado | El token Ratsupp se crea como Mod del chat 1/1/1. |
| MiiileChan | Indie | Cura 2 de Vida a un VTuber. | objetivo_cualquiera | Solo puede curar VTubers propios, no cualquier VTuber. |
| Mika Winters | Facción | Recicla hasta 2 cartas de tu Hiatus al fondo de tu mazo y roba 1 carta. | hasta_n | Recicla 2 fijas en vez de hasta 2. |
| Mikehouldest | Facción | Mira las 2 primeras cartas del mazo rival y manda 1 al fondo. | fondo_obligatorio | Mandar 1 al fondo es opcional en el motor. |
| Mikehouldest | Indie | Pone boca abajo (dormido) a un VTuber rival hasta tu próximo turno y baraja 1 carta de tu Hiatus en tu mazo. | dormir | Dormido se modela como Parálisis. |
| Miki Geeky | Facción | Copia el texto de un VTuber en mesa hasta fin de turno. | copiar_temporal | copiar también copia stats y no expira a fin de turno. |
| Miki Geeky | Indie | Invoca 1 token Nene 1/1. | token_personalizado | Crea un token Mod del chat 1/1/1 en vez del token con nombre y stats propios. |
| MikiVine | Indie | Busca 1 Arma artefacto en tu mazo. | filtro_busqueda | buscar no filtra artefacto: puede buscar cualquier Arma. |
| Mikura Arky | Facción | Gira 1 VTuber a dormido y roba 1 carta: si es aliado, cúralo 3; si es rival, queda con Parálisis hasta tu próximo turno. | condicional | Solo la rama rival: gira y paraliza a un VTuber rival; no cura a un aliado. |
| MilesNiVT | Facción | La próxima carta Tecnológica que juegues este turno cuesta 2 Viewers menos. | descuento_por_tipo | El descuento aplica a tu próxima carta de cualquier tipo, no solo Tecnológica. |
| Mimi Bitter | Facción | Vuelve del Hiatus a tu mano. | volver_a_mano_propio | Elige cualquier VTuber del Hiatus, no solo a sí mismo. |
| Mimi Saturniidae | Facción | 1 VTuber aliado gana Prisa y +1 ATK este turno. | prisa | Preparar también endereza; cada efecto puede elegir objetivo por separado. |
| Mina Virtual | Facción | Tus otros VTubers de la facción ganan +1 ATK y +1 DEF. | aura_defensa | Solo da el +1 ATK continuo; el +1 DEF no cabe en una habilidad continua. |
| Mint Bunny (Marc) | Facción | Copia el ATK y la DEF de otro VTuber en mesa hasta fin de turno. | copia_temporal | Copia también Salud y habilidades, y es permanente, no hasta fin de turno. |
| Mirai VTuber | Facción | Tus otros VTubers ganan +1 ATK. | aura_otros_propios | El aura también le da +1 ATK a este VTuber, no solo a los otros. |
| Mirthax | Facción | Gana 1 Viewer extra; si controlas un token Abeja, gana 2. | condicional | No gana el Viewer adicional por controlar un token Abeja. |
| Mirthax | Indie | Invoca 1 token Abeja 1/1. | token_generico | Crea el token genérico Mod del chat 1/1/1 en vez del token con nombre propio. |
| Miss Akane | Facción | Pone boca abajo (dormido) a un VTuber rival hasta tu próximo turno y roba 1 carta. | dormir | Dormido se modela como Parálisis. |
| Miss Akane | Indie | Mira las 2 primeras cartas de tu mazo. | mirar_tope_solo | Además de mirarlas puedes reordenarlas. |
| Mitsuki Aisuru | Facción | Inflige 1 de daño a 2 VTubers rivales al azar. | objetivos_distintos | Los dos golpes al azar pueden caer en el mismo VTuber. |
| Mitsuki Moon | Indie | Busca 1 Escenario Santuario en tu mazo y ponlo en tu mano. | filtro_busqueda | buscar no filtra Santuario: puede buscar cualquier Escenario. |
| Miu Cybele | Facción | Tus VTubers de Heaven's Arbiter son inmunes a cartas de Netherbane. | alcance_faccion_nombrada | Supone que la carta es de Heaven's Arbiter. |
| Miunari_Sly | Facción | El VTuber que le hizo daño no puede atacar en el próximo turno de su dueño. | objetivo_atacante | Se elige el objetivo y además no puede bloquear. |
| MiyusVt | Facción | Envía un token aliado al Hiatus para traer 1 VTuber de tu Hiatus a la mesa con -1 ATK. | sacrificar_token | El coste acepta cualquier VTuber propio y el VTuber traído no pierde 1 ATK. |
| MiyusVt | Indie | Invoca el token Tío Cangrejo 0/2. | token_personalizado | Crea un token Mod del chat 1/1/1 en vez de Tío Cangrejo 0/2. |
| Mizzy Bubblepaws | Indie | Sella 1 carta rival hasta tu próximo turno. | objetivo_carta_en_juego | Solo puede sellar un VTuber rival, no cualquier carta. |
| Mojirou | Indie | Invoca a Gordito como token 1/2. | token_personalizado | El token Gordito 1/2 se crea como Mod del chat 1/1/1. |
| Momotan | Indie | Los Hechizos del rival cuestan 1 Viewer más hasta tu próximo turno. | impuesto_filtrado | Encarece todas las cartas del rival, no solo sus Hechizos. |
| Mon Ragnar | Facción | Gana +1 ATK y Arrollar en este combate. | otorgar_arrollar | El +1 ATK dura el turno en vez del combate y el motor no tiene Arrollar. |
| Monoko Lonkard | Facción | Busca 1 VTuber de coste 2 o menos de tu mazo y ponlo en tu mano. | buscar_por_coste | Buscar no filtra por coste 2 o menos. |
| Monoko Lonkard | Indie | Invoca 1 token Rokedachi 1/1. | token_generico | Crea el token genérico Mod del chat 1/1/1 en vez del token con nombre propio. |
| Mons | Facción | Gana +2 DEF hasta tu próximo turno y el token Brujo gana +1 ATK. | defensa_temporal | La DEF es permanente en vez de hasta tu próximo turno y se omite el +1 ATK del token Brujo. |
| Mons | Indie | Pon en juego 1 token Brujo 1/1 vinculado a Mons. | token_personalizado | El motor crea un token Mod del chat 1/1/1 genérico, sin vínculo con Mons. |
| MoonieChishiya | Facción | Baja el ATK del defensor en 1 por cada VTuber de tu facción; si llega a 0, va al Hiatus. | objetivo_combate | El motor no tiene alcance para el VTuber del combate; el jugador elige el objetivo rival. |
| MoonieChishiya | Indie | Invoca 1 token Sectario 1/1. | token_personalizado | El motor crea un token Mod del chat 1/1/1 genérico, no el token nombrado. |
| Morguii | Facción | Si el VTuber atacado tiene coste 2 o menos, toma su control hasta fin de turno. | vtuber_atacado | Toma cualquier rival de coste 2 o menos, no necesariamente el atacado. |
| Mori Bloom | Indie | Invoca 1 token Animal del Bosque 1/1. | token_generico | Crea el token genérico Mod del chat 1/1/1 en vez del token con nombre propio. |
| Mr Nightmare Kat | Indie | Gira (duerme) a 1 VTuber rival hasta tu próximo turno y el rival descarta 1 carta al azar. | girar_hasta_proximo_turno | Se usa Parálisis 1 turno en vez de girarlo (no cuenta como girado). |
| Mr Satan VT | Facción | Toma el control de 1 VTuber rival con ATK 2 o menos hasta fin de turno. | tomar_control_por_atk | El motor limita por Coste 2 o menos en vez de ATK 2 o menos. |
| Mr Valentay | Facción | Las cartas rivales que apunten a tus VTubers cuestan 1 Viewer más hasta tu próximo turno. | impuesto_condicional | Encarece todas las cartas rivales, no solo las que apunten a tus VTubers. |
| MrDonBamboo | Indie | Pon en juego 1 token Pharos 1/1. | token_personalizado | El motor crea un token Mod del chat 1/1/1 genérico en vez del token nombrado. |
| Muse | Facción | Envía 1 token aliado al Hiatus: roba 2 Viewers al rival. | sacrificar_token | Sacrifica cualquier otro VTuber propio, no solo un token. |
| Muse | Indie | Invoca 1 token Demonio 1/1. | token_generico | Crea el token genérico Mod del chat 1/1/1 en vez del token con nombre propio. |
| Naocchi | Indie | Roba 2 cartas y descarta 1 al azar. | descarte_aleatorio_propio | Eliges la carta a descartar en vez de al azar. |
| Naoyoon | Indie | Invoca 1 token Fenómeno 1/1. | token_personalizado | Crea un token Mod del chat 1/1/1 en vez del token con nombre y stats propios. |
| Nara Shiranui | Facción | Busca 1 VTuber de otra facción en tu mazo y ponlo en tu mano. | filtro_busqueda | buscar no filtra por otra facción: puede buscar cualquier VTuber. |
| NaraPlayVT | Facción | Tus otros VTubers Mythical Legacy y Star Wanderers son inmunes a Hechizos rivales. | aura_faccion_nombrada | Aplica a la facción de la fuente y también contra Hechizos propios. |
| Naruna Torami | Facción | Ganas 1 Viewer; ganas 2 si el rival tiene 4 o más cartas en mano. | condicional | No gana el segundo Viewer si el rival tiene 4 o más cartas en mano. |
| Nath Queen Bee | Indie | Busca a Deo en tu mazo o invoca 1 token Abeja 1/1. | eleccion_modal | Solo crea el token (genérico 1/1/1); se omite la opción de buscar a Deo. |
| NatyDunkVT | Facción | Gana 2 Viewers y pierde 1 Vida. | perder_vida | La pérdida de Vida se hace como daño a este VTuber. |
| NatyDunkVT | Indie | Tu próximo VTuber este turno cuesta 1 Viewer menos. | descuento_por_tipo | El descuento aplica a tu próxima carta de cualquier tipo, no solo VTuber. |
| Navin_Dubs | Facción | Al inicio de tu próximo turno, regresa a tu mano. | regresar_a_mano | Vuelve a la mano al instante y se elige cualquier VTuber del Hiatus. |
| Navin_Dubs | Indie | Gana +1 ATK y Arrollar hasta fin de turno. | otorgar_arrollar | El +1 ATK es exacto pero el motor no tiene Arrollar. |
| Naya Onuphyrus | Facción | Baja 2 ATK al defensor; si llega a 0, va al Hiatus. | objetivo_combate | El motor no tiene alcance para el VTuber del combate; el jugador elige el objetivo rival. |
| Naya Onuphyrus | Indie | Invoca 1 token Pitón 1/1. | token_personalizado | El motor crea un token Mod del chat 1/1/1 genérico, no el token nombrado. |
| Neko Luffy | Indie | Pon en juego el token IA Mirai 1/1. | token_nombrado | Crea el token genérico Mod del chat 1/1/1 en vez del token nombrado. |
| Nekolitio | Facción | Devuelve 1 VTuber propio a tu mano y juega otro de igual coste pagando 1 Viewer menos. | rejugar_mismo_coste | El descuento aplica a la próxima carta, no exige otra de igual coste. |
| Nekolitio | Indie | 1 carta rival en mesa queda con Ceguera hasta tu próximo turno. | ceguera_a_carta | La Ceguera del motor afecta la mano del rival, no a una carta en mesa. |
| NekoliveVT | Facción | Regresa 1 carta rival en juego a la mano de su dueño. | devolver_cualquier_carta | Solo puede devolver VTubers, no otras cartas en juego. |
| Neku 404 | Facción | Anula 1 efecto de un VTuber rival; si es Glitchborn, roba 1 carta. | anular_filtrado | Anula el próximo Canje o habilidad rival y se omite el robo si es Glitchborn. |
| NekuArg | Facción | Toma el control de un VTuber rival de coste 2 o menos; no puede atacar a su dueño. | restriccion_atacar_dueno | El VTuber robado sí puede atacar a su dueño. |
| Nene Paw | Facción | Tus tokens animales y tus otros VTubers de la facción ganan +1 ATK. | aura_tokens | Los tokens animales no reciben el bonus. |
| Nene Paw | Indie | Invoca 1 token Perrito 1/1. | token_personalizado | Crea un token Mod del chat 1/1/1 en vez del token con nombre y stats propios. |
| Nessary | Indie | Invoca 1 token Trazo 1/1. | token_generico | Crea el token genérico Mod del chat 1/1/1 en vez del token con nombre propio. |
| NessieUsagi | Indie | Busca 1 carta Mutant o animal y ponla en tu mano. | buscar_carta_faccion | Solo busca VTubers Mutant; no cubre cartas animal ni otros tipos. |
| Nesty Eco | Facción | Anula la activación de 1 efecto o carta rival. | anular_inmediato | Anula preventivamente el próximo Canje o habilidad rival, no una activación en curso. |
| Nesty Eco | Indie | Mira las 3 primeras cartas del mazo rival y manda 1 al fondo. | mirar_tope_limite | Permite mandar al fondo cualquier cantidad y reordenar, no exactamente 1. |
| Neyth | Indie | Cada jugador descarta 1 carta. | descarte_elegido | El rival descarta al azar en vez de elegir. |
| Nickthiz | Facción | Devuelve 1 Arma del Hiatus a tu mazo y gana +1 DEF (máx. +3). | reciclar_tipo | Devuelve cualquier carta, no solo un Arma; sin tope +3. |
| Nicte Cervus | Facción | Invoca 1 token Criatura 1/1 y cura 1 de Vida a cada aliado. | token_personalizado | El token Criatura se crea como Mod del chat 1/1/1. |
| Nio Nilak | Facción | Paraliza al VTuber que la dañó hasta tu próximo turno. | objetivo_atacante | Se elige el rival en vez del que la dañó. |
| NiroVT | Facción | Paga 1 Viewer: anula 1 efecto de una carta rival. | anular | Anula el próximo Canje o habilidad rival en vez de un efecto elegido. |
| NiroVT | Indie | Mira las 3 primeras cartas de cualquier mazo y reordénalas. | elegir_mazo | Siempre reordena tu mazo; no permite elegir el mazo rival. |
| NissaSamma | Facción | Toma el control de 1 VTuber rival con ATK 2 o menos hasta fin de turno. | filtro_ataque | Filtra por coste 2 o menos en vez de ATK 2 o menos. |
| Nitsumi Kaname | Indie | Es inmune a cartas de la facción Necrotic. | activador_continua | Pasa a continua por la regla de inmunidad. |
| NITTA | Facción | Da +1 Ataque permanente a otro VTuber propio. | otro_elegido | Puedes elegirse a sí mismo; el texto pide otro. |
| Noasauruss | Facción | Gana +2 ATK y Arrollar en este ataque. | arrollar | Gana +2 ATK este turno pero sin Arrollar. |
| NothingVT | Indie | Pon en juego 1 Escenario de tu mazo. | poner_en_juego_desde_mazo | El Escenario va a la mano en vez de ponerse en juego. |
| Nowa con Queso | Indie | Invoca 1 token Cuerpo 0/2. | token_generico | Crea el token genérico Mod del chat 1/1/1 en vez del token con nombre y stats propios. |
| Nozomi Marmoris | Indie | Busca 1 carta Perla o Escenario marino y ponla en tu mano. | buscar_por_nombre | Busca cualquier Escenario; no incluye cartas Perla. |
| Nudi Umiushi | Facción | Busca 1 VTuber animal y ponlo en tu mano. | buscar_subtipo | Busca cualquier VTuber, sin filtrar animal. |
| Nyaphie | Facción | Envía 1 carta propia al Hiatus: cura 2 a cada VTuber propio y gana 1 Viewer. | coste_carta | El coste exige mandar al Hiatus otro VTuber propio, no cualquier carta propia. |
| Nyaphie | Indie | Pon en juego 1 token Botan. | token_personalizado | El token Botan se crea como Mod del chat 1/1/1. |
| NyaruVT | Indie | Pon en juego 1 token Hija 1/1. | token_nombrado | Crea el token genérico Mod del chat 1/1/1 en vez del token nombrado. |
| Nyvek Dropout | Indie | Invoca 1 token Sueño 0/1. | token_generico | Crea el token genérico Mod del chat 1/1/1 en vez del token con nombre y stats propios. |
| Nyxoky | Facción | Gira 1 VTuber rival al azar y roba 1 carta; si ya estaba girado, barájalo en su mazo. | condicional | Se pierde barajar si ya estaba girado. |
| Nyxoky | Indie | Invoca 1 token Minion del Caos (1/1). | token_generico | Crea un token Mod del chat 1/1/1 genérico, no el token nombrado. |
| Okami Darakino | Facción | Vuelve a tu mano. | volver_a_mano_propio | Recupera cualquier VTuber de tu Hiatus (puede ser este) en vez de solo este. |
| OmegaBlasterX64 | Indie | Busca 1 carta Star Wanderers de coste 2 o menos en tu mazo. | filtro_coste | Solo VTubers y sin límite de coste 2 o menos. |
| OneLevelVT | Facción | Toma control de un VTuber rival con ATK 2 o menos hasta fin de turno. | filtro_ataque | Limita por coste 2 o menos en vez de ATK 2 o menos. |
| OOKAMIIVT | Facción | Tus otros VTubers aliados y tokens Lobo ganan +1 ATK. | aura_excluir_fuente | Incluye a la fuente y al token genérico, no a tokens Lobo específicos. |
| OOKAMIIVT | Indie | Invoca 1 token Lobo 1/1. | token_generico | Crea el token genérico Mod del chat 1/1/1 en vez del token con nombre propio. |
| Orion | Facción | Ganas 1 Viewer y, si controlas una Flor lunar, robas 1. | condicional | Se omite el robo condicionado a controlar una Flor lunar. |
| Pacraos | Facción | Regrésalo a tu mano; el próximo VTuber que juegues gana +1 ATK. | bonus_proxima_carta | Se pierde el +1 ATK al próximo VTuber que juegues. |
| Paima | Facción | Tu próxima Arma o token cuesta 2 Viewers menos. | descuento_por_tipo | La rebaja vale para la próxima carta de cualquier tipo. |
| Pamila Vol | Indie | 1 VTuber rival no puede atacar en su próximo turno. | no_atacar | La Parálisis además le impide bloquear. |
| pandoraleslie | Facción | Drena 1 Viewer al rival; si quedas con más Viewers que él, invoca 1 token Magia 1/1. | condicional | Falta el token si quedas con más Viewers. |
| Pangolí Pururu | Indie | Entra girada, roba 1 carta y gana +2 DEF mientras siga así. | defensa_condicional | El +2 DEF es permanente, no solo mientras siga girada. |
| Panisuya | Facción | Roba 1 carta; si es un VTuber, roba otra. | condicional | Roba siempre 1; se pierde la carta extra si la robada es un VTuber. |
| Panziitow | Indie | Sella 1 carta rival hasta tu próximo turno. | objetivo_carta_en_juego | Solo puede sellar un VTuber rival, no cualquier carta. |
| PapitasVT | Facción | Toma el control de 1 VTuber rival con ATK 2 o menos hasta fin de turno. | tomar_control_por_atk | El motor limita por Coste 2 o menos en vez de ATK 2 o menos. |
| Patikael | Indie | Invoca 1 token Ave 1/1. | token_generico | Crea el token genérico Mod del chat 1/1/1 en vez del token con nombre propio. |
| Patotodile | Facción | Inflige 2 de daño al VTuber atacado y 1 a su jugador. | vtuber_atacado | El daño va a un rival elegido, no necesariamente el atacado. |
| Paw Maru | Indie | Pon en juego 1 token Sim 1/1. | token_personalizado | El motor crea un token Mod del chat 1/1/1 genérico en vez del token nombrado. |
| PeladukiVT | Facción | Busca 1 carta en tu mazo y ponla en tu mano; luego baraja. | buscar_cualquier_carta | Busca solo un VTuber, no cualquier carta. |
| PhelWest | Facción | Se endereza y ganas 1 Viewer extra (2 si estaba dormido). | condicional | Gana siempre 1; se pierde el extra si estaba dormido. |
| pikapaty | Facción | Inflige 2 de daño al VTuber que la dañó. | objetivo_atacante | Eliges el VTuber rival en vez del que la dañó. |
| pikapaty | Indie | Pon en juego 1 token Pato 0/1. | token_nombrado | Crea el token genérico Mod del chat 1/1/1 en vez de Pato 0/1. |
| Pintorito | Facción | Recupera 1 carta Inspirae del Hiatus a tu mano y da +1 ATK a un aliado. | recuperar_carta_faccion | Recupera cualquier carta, sin filtro Inspirae. |
| Pipo Passcore | Indie | Gira 1 VTuber rival de coste 2 o menos (queda dormido hasta tu próximo turno) y el rival descarta 1 carta al azar. | filtro_coste | Gira a cualquier VTuber rival, sin el límite de coste 2. |
| Piri | Facción | Gana +2 ATK y Arrollar en este ataque. | arrollar | Gana +2 ATK este turno pero sin Arrollar. |
| Posytive Beats | Facción | Copia texto y stats de un VTuber en juego o en cualquier Hiatus hasta fin de turno. | copiar_temporal | Copia solo de la mesa (no de cualquier Hiatus) y la copia no expira a fin de turno. |
| PromeVT | Facción | Devuelve al mazo un VTuber rival de coste 2 o menos. | filtro_coste | Sin límite de coste 2 o menos. |
| PromeVT | Indie | Aplica Ceguera a 1 carta de la mano rival. | ceguera_parcial | Ciega toda la mano rival hasta tu próximo turno en vez de solo esas cartas. |
| Puparoid | Facción | Tus otros VTubers aliados ganan +1 ATK este turno. | aura_excluir_fuente | También le da +1 ATK a la propia fuente. |
| Radiant | Facción | Busca 1 Escenario en tu mazo y ponlo en juego. | buscar_a_mesa | Lo pone en tu mano en vez de en juego. |
| Radiant | Indie | Entra Girado y gana +2 DEF mientras siga Girado, y roba 1 carta. | defensa_temporal | La DEF extra es permanente, no solo mientras siga girado. |
| Raven & Abbadon | Facción | Sacrifica 1 token propio: gana +3 ATK hasta tu próximo turno. | ataque_temporal_extendido | Puede sacrificar cualquier VTuber propio, no solo tokens, y el +3 dura solo este turno. |
| Raven & Abbadon | Indie | Pon en juego el token Abbadon 1/1. | token_nombrado | Crea el token genérico Mod del chat 1/1/1 en vez del token nombrado. |
| RawrRina | Facción | Tus tokens y tus otros VTubers de la facción ganan +1 ATK. | aura_tokens | Los tokens no reciben el bonus. |
| RawrRina | Indie | Invoca 1 token Cushito 1/1. | token_personalizado | Crea un token Mod del chat 1/1/1 en vez del token con nombre y stats propios. |
| RaxielVT | Facción | Pon en juego 1 token Sombra 1/1 (2 si el Hiatus rival tiene 3+ VTubers). | token_nombrado | Crea 1 token genérico Mod del chat 1/1/1; sin el segundo token si el Hiatus rival tiene 3+ VTubers. |
| RayPlayVT | Indie | Invoca el token Luna (calabaza 1/2). | token_personalizado | Crea un token Mod del chat 1/1/1 en vez de Luna 1/2. |
| Renkunshiti | Facción | Copia el texto y el ATK de un VTuber en mesa hasta fin de turno. | copiar_temporal | La copia es permanente e incluye todos los stats impresos, no solo texto y Ataque hasta fin de turno. |
| RESCMAD | Indie | Destierra 1 VTuber de cualquier Hiatus. | desterrar_cualquier_hiatus | Solo destierra del Hiatus rival, no del propio, y cualquier carta. |
| RevanVR | Indie | Invoca 1 token Compañero 1/1. | token_personalizado | Crea un token Mod del chat 1/1/1 en vez del token con nombre y stats propios. |
| RinaUiVT | Facción | Anula 1 efecto de una carta rival que afecte a tus VTubers. | anular | Anula el próximo Canje o habilidad rival, afecte o no a tus VTubers. |
| RinaUiVT | Indie | Pon en juego 1 token Miin 1/2. | token_nombrado | Crea el token genérico Mod del chat 1/1/1 en vez de Miin 1/2. |
| Rinnachii | Facción | Ella y tus VTubers de su facción son inmunes a Hechizos de daño. | inmunidad_parcial | Inmune a todos los Hechizos, no solo a los de daño. |
| Riri Azazel | Facción | Envía al Hiatus al VTuber rival que la dañó si tiene 3 de ATK o menos. | objetivo_atacante | Se elige el rival en vez del que la dañó. |
| Ririauwu_ | Indie | Invoca 1 token Roro 0/2 con Provocación. | token_personalizado | Crea un token Mod del chat 1/1/1 sin Provocación en vez de Roro 0/2. |
| Risa Lab | Indie | Busca a Hanachi en tu mazo. | buscar_filtrado | Busca cualquier VTuber, no solo a Hanachi. |
| RojosenpaiVT | Facción | Busca 1 VTuber de tu facción y ponlo en tu mano. | buscar_por_faccion | Busca cualquier VTuber, sin filtrar facción. |
| Romeo18 | Indie | Invoca 1 token Maid 0/2. | token_personalizado | Crea un token Mod del chat 1/1/1 en vez de Maid 0/2. |
| Rose Loxy | Facción | Recupera otro VTuber de tu Hiatus a tu mano. | excluir_fuente | El motor no excluye a este VTuber de la elección. |
| Roween Cervine | Indie | Busca 1 VTuber Bardo y ponlo en tu mano. | buscar_filtrado | Busca cualquier VTuber, no solo un Bardo. |
| Ruby Crea | Indie | Gana 1 Viewer temporal; si tienes menos Viewers que tu rival, gana 2 en su lugar. | condicional | Siempre gana 1; se pierde el 2 si tienes menos Viewers que el rival. |
| Ruby Riot | Facción | Toma el control de 1 VTuber rival con ATK 2 o menos hasta fin de turno. | filtro_ataque | Filtra por coste 2 o menos en vez de ATK 2 o menos. |
| Ruby Riot | Indie | Invoca 1 token Rata (1/1). | token_generico | Crea un token Mod del chat 1/1/1 genérico, no el token nombrado. |
| Rufi Wisteria | Facción | Regresa del Hiatus a tu mano y gana +1 ATK al volver a entrar. | volver_a_mano | El jugador elige un VTuber del Hiatus (puede ser este) y no gana +1 Ataque al volver. |
| Runa Hoshino | Facción | Rescata 1 Hechizo o VTuber del Hiatus a tu mano. | filtro_tipo_hiatus | Puede recuperar cualquier carta, no solo Hechizo o VTuber. |
| Runa Hoshino | Indie | Invoca el token Foashito 1/1. | token_generico | Crea el token genérico Mod del chat 1/1/1 en vez del token con nombre propio. |
| Russel | Facción | Invoca 1 token Entidad Etérea 1/2. | token_personalizado | Crea un token Mod del chat 1/1/1 en vez de Entidad Etérea 1/2. |
| Rxtsuka | Facción | Tus Rebeldes y tus otros VTubers de su facción ganan +1 ATK. | token_generico | Los tokens genéricos no son Rebeldes; solo afecta a la facción. |
| Rxtsuka | Indie | Invoca 1 token Rebelde (1/1). | token_generico | Crea un token Mod del chat 1/1/1 genérico, no el token nombrado. |
| Ryn Kurogane | Facción | Roba 1 carta; si es un VTuber, roba 1 más. | condicional | No roba la carta extra si la robada es un VTuber. |
| Sachigami | Facción | Elige: recupera 1 VTuber de tu Hiatus a tu mano o destierra 1 carta del Hiatus rival. | elegir_modo | Siempre recupera un VTuber; se pierde la opción de desterrar del Hiatus rival. |
| Sakuyomi | Facción | Aplica Ceguera a 2 cartas de la mano rival. | ceguera_parcial | Ciega toda la mano rival hasta tu próximo turno en vez de solo esas cartas. |
| Sakuyomi | Indie | Gira 1 VTuber rival hasta tu próximo turno y el rival descarta 1 carta al azar. | girar_hasta_proximo_turno | Girar hasta tu próximo turno se modela como Parálisis (no ataca ni bloquea). |
| Sam Sensei | Facción | Tu primera carta de otra facción cuesta 1 Viewer menos este turno. | descuento_filtrado | El descuento vale para la próxima carta de cualquier facción. |
| Sana Numachi | Facción | 1 VTuber aliado gana +1 ATK permanente (máx. +3). | tope_ataque | Sin el tope de +3; se repite cada turno. |
| santhonyvt | Facción | Envía un token aliado al Hiatus para recuperar 1 VTuber Netherbane del Hiatus a tu mano. | sacrificar_token | El coste acepta cualquier VTuber propio, no solo un token. |
| Satoshi | Facción | Tus tokens y tus otros VTubers que compartan facción reciben +1 ATK. | aura_tokens | Los tokens no reciben el bonus. |
| Satoshi | Indie | Invoca 1 token Zorrito 1/1. | token_personalizado | Crea un token Mod del chat 1/1/1 en vez del token con nombre y stats propios. |
| Satu | Facción | Tus tokens y tus otros VTubers que compartan facción reciben +1 ATK. | aura_tokens | Los tokens no reciben el bonus. |
| Satu | Indie | Invoca 1 token Ranita 1/1. | token_personalizado | Crea un token Mod del chat 1/1/1 en vez del token con nombre y stats propios. |
| SayhoMl | Facción | Inflige 2 de daño al VTuber que la dañó. | objetivo_atacante | Eliges el VTuber rival en vez del que la dañó. |
| Sayu | Facción | Mira la mano rival y descarta 1 carta de ella. | descarte_elegido | El descarte es al azar, no elegido tras mirar. |
| Sayu | Indie | Invoca 1 token Criatura Marina (1/1). | token_generico | Crea un token Mod del chat 1/1/1 genérico, no el token nombrado. |
| Scorpgenm | Facción | Paga 1 Viewer para atacar una segunda vez este turno. | ataque_doble | Prepara a este VTuber; sirve solo si ya atacó antes de activarla. |
| Scoxta | Facción | Las cartas que juegues este turno cuestan 1 Viewer menos. | descuento_todas | Solo la próxima carta cuesta 1 menos, no todas las del turno. |
| Sefiron | Facción | Pon en mesa 1 VTuber de coste 2 o menos de tu Hiatus con -1 ATK. | modificador_al_invocar | Entra sin el -1 ATK. |
| Serrivel | Indie | Un VTuber rival no puede atacar hasta tu próximo turno. | solo_no_atacar | Parálisis además impide bloquear. |
| Shaavenia | Indie | Invoca el token Duhu (1/1). | token_generico | Crea un token Mod del chat 1/1/1 genérico, no el token nombrado. |
| shadowoski | Facción | Pone boca abajo (dormido) a un VTuber rival hasta tu próximo turno y el rival descarta 1 carta al azar. | dormir | Dormido se modela como Parálisis. |
| shadowoski | Indie | Aplica Ceguera a 1 carta rival. | ceguera_parcial | Ciega toda la mano rival hasta tu próximo turno en vez de 1 carta. |
| Shanty Tachyon | Facción | Toma el control de 1 VTuber rival con ATK 1 o menos hasta fin de turno. | filtro_ataque | Filtra por coste 1 o menos en vez de ATK 1 o menos. |
| Shanty Tachyon | Indie | Tus VTubers ganan +1 DEF hasta tu próximo turno. | defensa_temporal | El +1 DEF es permanente. |
| ShaoranVT | Facción | Sella 1 carta rival hasta tu próximo turno. | objetivo_carta | Solo sella VTubers, no cualquier carta rival. |
| shapixVT | Indie | Mira las 2 primeras cartas del mazo rival y pon 1 al fondo. | mirar_tope_limitado | Puede mandar al fondo 0, 1 o 2 cartas en vez de exactamente 1. |
| shary owo | Facción | Ganas 1 Viewer temporal por cada 2 Gatitos que controles (mínimo 1). | contador | Siempre da 1 Viewer; no escala con la cantidad de Gatitos. |
| shary owo | Indie | Invoca 1 token Gatito 1/1. | token_personalizado | El motor crea un token Mod del chat 1/1/1 genérico, no el token nombrado. |
| Shaulrs | Facción | Envía 1 VTuber propio al Hiatus: pon en juego gratis 1 VTuber Netherbane de Coste 3 o menos de tu mazo. | invocar_faccion | Sin filtro Netherbane y el coste no puede ser este mismo VTuber. |
| Sheida_VT | Facción | Da +1 DEF a hasta 3 VTubers aliados (máx. +3 cada uno). | hasta_n_objetivos | Afecta a todos tus VTubers, no solo hasta 3, y sin tope +3. |
| Shelly Hastur | Facción | Sella 1 VTuber rival e inflígele 1 de daño. | mismo_objetivo | Son dos elecciones separadas; el jugador debe elegir el mismo VTuber. |
| ShimpiVT | Indie | Invoca el token Shishi 1/1. | token_personalizado | El motor crea un token Mod del chat 1/1/1 genérico en vez del token nombrado. |
| Shin Kikuchi | Facción | Tus Canciones cuestan 1 Viewer menos este turno y un aliado gana +1 ATK. | descuento_filtrado | El descuento vale para la próxima carta de cualquier tipo, no para todas las Canciones. |
| Shinobu Amaterasu | Facción | Sella 1 VTuber rival; si es de Netherbane, destiérralo. | condicional | Se pierde el destierro si es de Netherbane. |
| Shiomii Kurayami | Indie | Invoca 1 token Familiar de Tinta 1/1. | token_personalizado | Crea un token Mod del chat 1/1/1 en vez del token con nombre y stats propios. |
| Shiro Nichibotsu | Facción | Tus otros VTubers de la facción no pueden ser objetivo de Hechizos rivales. | inmunidad_rival | Inmunes a efectos de cualquier Hechizo, no solo a ser objetivo de los rivales. |
| Shiro Yemon | Facción | 1 VTuber aliado gana +2 DEF y +1 ATK permanentes. | objetivo_compartido | Cada stat puede ir a un aliado distinto. |
| Shirobugs | Facción | Otro VTuber aliado gana +1 ATK y +1 DEF hasta fin de turno. | defensa_temporal | No da el +1 DEF temporal y podría elegirse a sí mismo. |
| Shishi Kurogane | Facción | Gana Provocación y +1 DEF permanente (máx. +3). | otorgar_provocacion | No otorga Provocación y el +1 DEF no tiene tope de +3. |
| ShizukaVT | Indie | Invoca 1 token Papua 1/1. | token_personalizado | El motor crea un token Mod del chat 1/1/1 genérico en vez del token nombrado. |
| Shubyuwu | Facción | Ganas 1 Viewer y no pagas Impuestos rivales este turno. | ignorar_impuesto | Falta la parte de no pagar Impuestos rivales. |
| SkillZ | Facción | Inflige 2 de daño al atacante y déjalo en Parálisis. | objetivo_combate | El motor no tiene alcance para el VTuber del combate; el jugador elige el objetivo rival. |
| SlashVT | Facción | Tus VTubers de coste 2 o menos cuestan 1 Viewer menos este turno. | descuento_global | Solo la próxima carta cuesta 1 menos, sin limitar a VTubers de coste 2 o menos. |
| SlashVT | Indie | Busca 1 VTuber de coste 2 o menos y ponlo en tu mano. | filtro_coste | Busca cualquier VTuber, sin límite de coste. |
| SlimyMana | Facción | Busca 1 carta Mutant en tu mazo y gana 1 Viewer. | buscar_carta_faccion | Solo busca VTubers Mutant, no cualquier carta Mutant. |
| SlimyMana | Indie | Invoca 1 token Slimy 1/1. | token_personalizado | Crea un token Mod del chat 1/1/1 en vez del token con nombre y stats propios. |
| Smiley | Facción | Pon en juego 1 token Muñeca 1/1. | token_nombrado | Crea el token genérico Mod del chat 1/1/1 en vez del token nombrado. |
| Snowi_rebirth | Facción | Vuelve del Hiatus a tu mano. | volver_a_mano_propio | Elige cualquier VTuber del Hiatus, no solo a sí mismo. |
| Snowi_rebirth | Indie | Busca 1 carta de coste 1 en tu mazo. | filtro_coste | Solo VTubers y sin límite de coste 1. |
| Snowy | Facción | Gira 1 VTuber rival a dormido y roba 1 carta: ese VTuber queda con Parálisis hasta tu próximo turno. | mismo_objetivo | Girar y paralizar se eligen por separado; el jugador debe elegir el mismo VTuber. |
| Soft Bunny | Indie | Busca 1 VTuber Paladín y ponlo en tu mano. | buscar_filtrado | Busca cualquier VTuber, no solo un Paladín. |
| Sora_VTuber | Facción | El próximo VTuber Inspirae que juegues este turno cuesta 2 Viewers menos. | filtro_descuento | El descuento aplica a la próxima carta de cualquier tipo, no solo a un VTuber Inspirae. |
| Sorel | Facción | Tus VTubers ganan +1 ATK y +1 Vida hasta fin de turno. | salud_temporal | La Vida extra es permanente en vez de hasta fin de turno. |
| SpartyVT | Facción | Regresa a tu mano al final del turno. | volver_a_mano_propio | Vuelve de inmediato y elige cualquier VTuber del Hiatus, no solo a sí mismo al final del turno. |
| SpartyVT | Indie | Paga 2 de Vida: gana +2 ATK este turno. | pagar_vida | El pago de Vida se hace como daño, que la Defensa podría reducir. |
| Srta Luyho | Facción | Regresa a tu mano. | volver_a_mano_propio | Recupera un VTuber del Hiatus a elección (puede ser este). |
| StarAngel | Facción | Es inmune a efectos de cartas Heaven's Arbiter rivales. | inmunidad_faccion_cartas | Cubre efectos de VTubers Heaven's Arbiter, no de otras cartas de esa facción. |
| Starby Bunny | Facción | 1 aliado gana +1 ATK permanente (máx. +3). | tope_ataque | Sin el tope de +3; se repite cada turno. |
| StellVT | Indie | Pon en juego el token Zenit 0/2. | token_personalizado | El motor crea un token Mod del chat 1/1/1 en vez del token Zenit 0/2. |
| SucreMay | Indie | Tu próxima carta de Arte este turno cuesta 1 Viewer menos. | filtro_descuento | El descuento aplica a la próxima carta de cualquier tipo, no solo a una de Arte. |
| Suinda | Indie | Invoca 1 token Pimpollito (1/1). | token_generico | Crea un token Mod del chat 1/1/1 genérico, no el token nombrado. |
| Sukunya | Facción | Es inmune a efectos de cartas Primal Monarch rivales. | inmunidad_faccion_cartas | Cubre efectos de VTubers Primal Monarch, no de otras cartas de esa facción. |
| Sun Levy | Indie | Tu próximo Hechizo este turno cuesta 1 Viewer menos. | descuento_por_tipo | El descuento aplica a tu próxima carta de cualquier tipo, no solo Hechizo. |
| SunnyNintendo | Facción | Busca 1 VTuber Primal Monarch de coste 2 o menos en tu mazo. | filtro_coste | Sin límite de coste 2 o menos. |
| SuperAlejo66 | Facción | Ceguera sobre 2 cartas de la mano rival y roba 1. | ceguera_parcial | La Ceguera afecta a toda la mano rival, no solo a 2 cartas. |
| SuperAlejo66 | Indie | Invoca a G-rio como token Dino 2/1. | token_personalizado | El token Dino 2/1 se crea como Mod del chat 1/1/1. |
| Suwie | Facción | Roba 2 cartas si está girada (dormida); si no, roba 1. | condicional | Siempre roba 1; se omite el robo extra si está dormida. |
| Takao El Ogro | Facción | Sacrifica 1 VTuber propio para ganar +2 ATK, +1 Vida y Arrollar este turno. | arrollar | Sin Arrollar y la Vida extra es permanente. |
| TamyLionVT | Facción | Gana +1 ATK hasta fin de turno y tiene Arrollar. | otorgar_arrollar | El +1 ATK es exacto pero el motor no tiene Arrollar. |
| TCrow | Facción | Vuelve a tu mano. | volver_a_mano_propio | Recupera cualquier VTuber de tu Hiatus (puede ser este) en vez de solo este. |
| Tenshy Kyami | Facción | Elige: gana +2 ATK este turno o +2 DEF hasta tu próximo turno. | elegir_modo | Siempre +2 ATK este turno; no se puede elegir +2 DEF. |
| Teru Watanabe | Facción | Paga 1 Viewer: Anula 1 efecto rival. | anular_elegido | Anula la próxima habilidad o Canje rival, no uno elegido. |
| The Lady Pancake | Facción | Invoca 1 token Pancake 0/1 y gana 1 Viewer. | token_personalizado | Crea un token Mod del chat 1/1/1 en vez de Pancake 0/1. |
| TheSonicexeGP | Facción | Al final del turno, regresa del Hiatus a tu mano. | regresar_a_mano | Vuelve a la mano al instante (no al final del turno) y se elige cualquier VTuber del Hiatus. |
| TheSonicexeGP | Indie | Pon boca abajo 1 carta rival hasta tu próximo turno y roba 1 carta. | boca_abajo_rival | Se aproxima poner boca abajo con Sellar 1 turno; solo afecta VTubers. |
| Togitsune | Facción | Regresa 1 carta en juego a la mano de su dueño. | alcance_cualquiera | Solo puede devolver VTubers rivales, no propios. |
| Toko | Facción | Tus Pingüinos y tus otros VTubers de la facción ganan +1 ATK. | aura_filtro_tipo | Los Pingüinos fuera de la facción no reciben el bonus. |
| Toko | Indie | Invoca 1 token Pingüino 1/1. | token_personalizado | El motor crea un token Mod del chat 1/1/1 genérico en vez del token nombrado. |
| Torisu Farmland | Indie | Pon en juego el Escenario Torisu Farmland de tu mazo. | poner_en_juego_desde_mazo | Va a la mano en vez de ponerse en juego y no filtra Torisu Farmland. |
| Tozura | Facción | El VTuber atacado no puede bloquear ni usar habilidades hasta tu próximo turno. | objetivo_combate | El jugador elige el objetivo rival y el sello además le impide atacar. |
| Triskel | Facción | Devuelve a la mano a 1 VTuber rival de coste 2 o menos. | filtro_coste | No limita a coste 2 o menos. |
| Tsuyoi Osore | Facción | Rescata otro VTuber del Hiatus a tu mano. | excluir_fuente | Podría elegirse a sí mismo; el texto pide otro VTuber. |
| UL!S35_KVИ_7⁷7 | Facción | Es inmune a Hechizos rivales y a efectos de Robar control. | inmunidad_robar_control | No es inmune a robar control y también ignora Hechizos propios. |
| Ulthar | Facción | Mira la mano rival y descarta 1 carta de ella. | descarte_elegido | El descarte es al azar, no elegido tras mirar. |
| Victor Nephalem | Facción | Destruye al VTuber atacado si su ATK es 2 o menos. | objetivo_atacado | Se elige el VTuber rival en vez del atacado. |
| Vivi Magica | Facción | Mira las 3 primeras cartas de tu mazo; pon 1 en tu mano y el resto al fondo. | mirar_y_tomar | Se ordena el tope y se roba la elegida; el resto puede quedar arriba en vez de ir forzosamente al fondo. |
| Vorsline | Indie | Invoca 1 token Mariposa 0/1. | token_personalizado | Crea un token Mod del chat 1/1/1 en vez de Mariposa 0/1. |
| Willow Sundae | Facción | Busca 1 VTuber animal de coste 2 o menos y ponlo en tu mano. | buscar_filtrado | Busca cualquier VTuber, sin filtrar por animal ni por coste 2 o menos. |
| Wolf Hikari | Indie | Pon en juego 1 token Cuervo de Raum 1/1. | token_nombrado | Crea el token genérico Mod del chat 1/1/1 en vez del token nombrado. |
| Wolfshiro | Indie | Gana Arrollar y +1 ATK hasta fin de turno. | otorgar_arrollar | Se omite Arrollar; solo gana +1 Ataque este turno. |
| WolfyVT | Indie | Invoca 1 token Lobo 1/1. | token_generico | Crea el token genérico Mod del chat 1/1/1 en vez del token con nombre propio. |
| Xayami | Facción | Gana 1 Viewer; si Kovu está en mesa, gana 1 más. | condicional | Falta el Viewer extra si Kovu está en mesa. |
| Xayami | Indie | Invoca el token Kovu (gato negro 1/1). | token_personalizado | Crea un token Mod del chat 1/1/1 en vez de Kovu 1/1. |
| Xia Channel | Facción | Los VTubers del rival cuestan 1 Viewer más hasta tu próximo turno. | impuesto_filtrado | Encarece todas las cartas del rival, no solo sus VTubers. |
| Xia Channel | Indie | Mira las 3 cartas del tope; si hay un Escenario, puedes ponerlo en tu mano. | mirar_y_tomar | Busca un Escenario en todo el mazo, no solo entre las 3 primeras. |
| XiongVT | Indie | Da +1 ATK a otro VTuber aliado este turno. | otro_propio_elegido | Puede elegirse a sí mismo. |
| xKcao | Facción | Tus tokens Pato y tus otros VTubers de la facción ganan +1 ATK. | aura_excluir_fuente | No incluye a los tokens Pato. |
| xKcao | Indie | Invoca 1 token Pato 1/1. | token_generico | Crea el token genérico Mod del chat 1/1/1 en vez del token con nombre propio. |
| Xoiker | Indie | Invoca 1 token Modelo 3D 1/1. | token_personalizado | El motor crea un token Mod del chat 1/1/1 genérico en vez del token nombrado. |
| YadiDoll | Facción | Tu primera Canción del turno cuesta 1 Viewer menos y un aliado gana +1 ATK hasta fin de turno. | descuento_filtrado | El descuento vale para la próxima carta de cualquier tipo, no solo una Canción. |
| Yae Momo | Indie | Oculta 1 carta rival en mesa, que queda boca abajo hasta tu próximo turno, y roba 1 carta. | ocultar_boca_abajo | Se sella en vez de ponerla boca abajo. |
| Yexikaa | Facción | Roba 1 carta y tus VTubers ganan +1 Vida si controlas un token Petunia. | condicional | Se omite el +1 Vida condicionado a controlar un token Petunia. |
| Yexikaa | Indie | Pon en juego 1 token Petunia. | token_personalizado | El token Petunia se crea como Mod del chat 1/1/1. |
| Yharely Kirigiri | Facción | Mira 3 cartas del tope y pon 1 de ellas en tu mano. | mirar_y_tomar | Miras y ordenas 3 y robas la de arriba; las demás quedan arriba o al fondo. |
| Yiss Joestar ⭐💜 | Facción | Mira las 2 primeras cartas de tu mazo, manda 1 al Hiatus y rescata 1 carta del Hiatus a tu mano. | elegir_del_tope | Muele la primera carta sin elegir entre las 2 primeras. |
| Yomi Gardenia | Facción | Vuelve del Hiatus a tu mano al final del turno. | volver_a_mano_propio | Vuelve de inmediato y elige cualquier VTuber del Hiatus, no solo a sí mismo al final del turno. |
| Yoqi Pudu | Indie | Pon en juego 1 token Luna. | token_personalizado | El token Luna se crea como Mod del chat 1/1/1. |
| Yue Nabi | Facción | Destierra 1 VTuber de cualquier Hiatus y cura 2 PV al jugador. | desterrar_cualquier_hiatus | Solo destierra del Hiatus rival, no del propio, y cualquier carta. |
| Yuki Tsuki VT | Indie | Mira las 2 primeras cartas de tu mazo; deja 1 arriba y la otra al fondo. | mirar_tope_fijo | Puedes dejar arriba cuantas quieras, no exactamente 1. |
| Yuko Yumetsu | Facción | Toma el control de 1 VTuber rival con ATK 2 o menos hasta fin de turno. | filtro_ataque | Filtra por coste 2 o menos en vez de ATK 2 o menos. |
| Yume Cloud | Facción | Tus VTubers son inmunes a Hechizos rivales. | inmunidad_rival | También ignora los Hechizos propios. |
| Yume Cloud | Indie | Gira 1 VTuber rival hasta tu próximo turno y roba 1 carta. | girar_prolongado | El VTuber se endereza normalmente en su turno. |
| Yummy Hime | Facción | Invoca 1 token Súbdito Dulce (1/1). | token_generico | Crea un token Mod del chat 1/1/1 genérico, no el token nombrado. |
| YunYuanVT | Facción | Aplica Ceguera a 2 cartas de la mano rival hasta tu próximo turno. | ceguera_parcial | Ciega toda la mano rival hasta tu próximo turno en vez de solo esas cartas. |
| Yuto Lullaby | Indie | Gira 1 VTuber aliado a dormido y baraja 1 carta de tu Hiatus en tu mazo: ese VTuber gana +2 DEF mientras duerma. | defensa_temporal | El +2 DEF es permanente y se elige por separado del VTuber girado. |
| YuukaVT | Indie | Pon en juego 1 token Compañero de Fuego 1/1. | token_personalizado | El motor crea un token Mod del chat 1/1/1 genérico en vez del token nombrado. |
| Yuun Kurosu | Facción | Tus otros VTubers animales de la facción tienen +1 Ataque. | aura_filtrada | El bonus llega a todos tus otros VTubers de la facción, no solo a los animales. |
| Yuun Kurosu | Indie | Busca 1 VTuber animal y ponlo en tu mano. | buscar_filtrado | Busca cualquier VTuber, no solo uno animal. |
| Yuzu Kurozawa | Facción | Anula 1 efecto de una carta rival. | anular_elegido | Anula la próxima habilidad o Canje rival, no uno elegido. |
| Zakkam Devanam | Facción | Toma el control de 1 VTuber rival Paralizado hasta fin de turno. | condicional | No exige que el VTuber rival esté Paralizado. |
| Zaren | Indie | Aplica Ceguera a 1 carta rival. | ceguera_parcial | Ciega toda la mano rival hasta tu próximo turno en vez de 1 carta. |
| Zelmore Ryuguet | Facción | Copia el texto de un VTuber rival en juego hasta fin de turno. | copiar_temporal | La copia es permanente e incluye los stats impresos, no solo el texto hasta fin de turno. |
| Zendrick_San | Facción | Copia el texto de un VTuber en mesa hasta fin de turno. | copiar_temporal | copiar también copia stats y no expira a fin de turno. |
| Zereff 404 | Facción | Inflige 1 de daño a 2 VTubers rivales al azar. | objetivos_distintos | Los dos golpes al azar pueden caer en el mismo VTuber. |
| Zero Sky | Facción | Tus VTubers son inmunes a cartas Machina Revenant. | inmunidad_faccion_cartas | Cubre efectos de VTubers de esa facción, no de otras cartas de ella. |
| Zero Sky | Indie | Busca 1 carta Inspirae y ponla en tu mano. | buscar_carta_faccion | Solo busca VTubers Inspirae, no cualquier carta Inspirae. |
| Zhukaritas | Facción | Regresa a tu mano sin ir al Hiatus y roba 1 carta. | volver_a_mano_propio | Si el daño lo derrota, puede ir al Hiatus antes de volver a la mano. |
| Zhukaritas | Indie | Baraja en su mazo 1 carta rival en juego de coste 1. | filtro_coste | No limita a coste 1 y solo afecta a VTubers. |
| ZilvyVT | Facción | Copia el texto y los stats de otro VTuber en mesa hasta fin de turno. | copia_temporal | La copia es permanente, no hasta fin de turno. |
| ZilvyVT | Indie | Toma el control de 1 VTuber rival con ATK 1 hasta fin de turno. | prestar_por_ataque | Limita por Coste 1 o menos en vez de ATK 1. |
| Zimuth | Facción | Da +1 DEF a cada VTuber aliado Machina Revenant (máx. +3). | filtro_faccion | Usa la facción de la fuente y sin tope +3. |
| ZockevVT | Facción | Puede atacar a dos VTubers rivales distintos este turno. | ataque_doble | Prepararlo tras atacar permite un segundo ataque, sin exigir objetivo distinto. |
| Zoel Angel | Facción | Regresa del Hiatus a tu mano. | regresar_a_mano | Se elige cualquier VTuber del Hiatus, no necesariamente esta carta. |
| 𝗚𝗜𝗙𝗧𝗦𝗖𝗛𝗟𝗔𝗡𝗚𝗘𝗡 | Indie | Mira la mano rival; puedes descartar 1 carta de ella. | descarte_elegido | El rival descarta al azar en vez de la carta que eliges. |
