// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { formulariosEs } from "./textos/formularios";
import { miFichaEs } from "./textos/mificha";
import { nivelesEs } from "./textos/niveles";
import { minecraftEs } from "./textos/minecraft";
import { fichasEs } from "./textos/fichas";
/**
 * Textos de la interfaz en español: la FUENTE de las claves. `en.ts` y `ja.ts` se tipan contra
 * este objeto, así que olvidar una traducción (o dejar una de más) rompe `tsc`.
 *
 * Plurales: una clave `x_one` / `x_other` se pide como `t('x', { n })` y se elige con
 * `Intl.PluralRules` del idioma activo (el japonés no tiene plural: solo usa `_other`).
 */
export const es = {
  "idioma.selector": "Idioma",

  "pie.navegacion": "Inscripción y términos",
  "pie.inscribir": "Inscribir mi ficha",
  "pie.actualizar": "Actualizar mi ficha",
  "pie.baja": "Darme de baja",
  "pie.terminos": "Términos y Condiciones",
  "pie.derechos":
    "© VTuberDex · Prohibido el scraping y entrenar IA con este contenido ·",
  "pie.derechosVer": "Cláusula 18",
  "vrton.aria": "Invitación a VRTon 2026",
  "vrton.evento": "Evento solidario en realidad virtual",
  "vrton.fechas": "6 y 7 de noviembre",
  "vrton.horas": "24+ horas de amor",
  "vrton.apoyo": "En apoyo a",
  "vrton.teleton": "Teletón Chile",
  "vrton.cta": "Quiero asistir",
  "menu.abrir": "Abrir menú",
  "menu.cerrar": "Cerrar menú",
  "menu.titulo": "Menú",
  "menu.inicio": "Catálogo",
  "menu.grupo.explorar": "Explorar",
  "menu.grupo.fichas": "Mi ficha",
  "menu.grupo.juego": "Juego y comunidad",
  "menu.cartas": "Juego de cartas",
  "menu.grupo.legal": "Legal",

  "abriendo.detalle": "Accediendo al detalle",

  "buscador.placeholder": "Busca por nombre, número, grupo o frase…",
  "buscador.etiqueta": "Buscar VTuber",
  "buscador.limpiar": "limpiar",
  "buscador.limpiarEtiqueta": "Limpiar búsqueda",
  "buscador.buscando": "Buscando…",
  "buscador.encontrados_one": "{n} VTuber encontrado",
  "buscador.encontrados_other": "{n} VTubers encontrados",

  "orden.etiqueta": "Orden",
  "orden.dex": "Número (asc.)",
  "orden.dexDesc": "Número (desc.)",
  "orden.nombre": "Nombre (A-Z)",
  "orden.poder": "Poder (mayor)",

  "paginacion.etiqueta": "Paginación de resultados",
  "paginacion.anterior": "← Anterior",
  "paginacion.siguiente": "Siguiente →",

  "filtros.titulo": "Filtros",
  "filtros.calculando": "Calculando…",
  "filtros.enCatalogo": "{n} en catálogo",
  "filtros.limpiar": "Limpiar ({n})",
  "filtros.pais": "País",
  "filtros.idioma": "Idioma",
  "filtros.faccion": "Facción",
  "filtros.grupo": "Grupo",
  "filtros.artista": "Artista",
  "filtros.verMenos": "ver menos",
  "filtros.verTodos": "ver todos ({n})",
  "filtros.cerrar": "Cerrar filtros",
  "filtros.verResultados_one": "Ver {n} resultado",
  "filtros.verResultados_other": "Ver {n} resultados",

  "catalogo.premium": "Premium",
  "catalogo.error": "No se pudo cargar el catálogo: {error}",
  "catalogo.sinResultados": "Sin resultados",
  "catalogo.sinResultadosAyuda":
    "Prueba con otro nombre, un número de dex o quita algún filtro.",
  "catalogo.limpiarBusqueda": "Limpiar búsqueda",

  "libro.etiqueta": "Libro de cartas, página {page} de {total}",
  "libro.anterior": "Página anterior",
  "libro.siguiente": "Página siguiente",
  "libro.pagina": "Página {page} de {total}",
  "libro.plano": "Tu navegador no puede mostrar el 3D, así que ves las cartas planas. Activa la aceleración por hardware en sus ajustes y reinícialo.",
  "libro.recargar": "Recargar",

  "detalle.noEncontrado": "VTuber no encontrado",
  "detalle.slugInexistente": "Ese slug no existe en el catálogo.",
  "detalle.errorDesconocido": "error desconocido",
  "detalle.volverCatalogo": "Volver al catálogo",
  "detalle.catalogo": "← Catálogo",
  "detalle.sinPais": "Sin país registrado",
  "detalle.fichaCompleta": "Ficha completa",
  "detalle.fichaBasica": "Ficha básica",
  "detalle.premiumDesde": "Premium desde {fecha}",
  "detalle.graduado": "Graduada",
  "detalle.ilustracion": "Ilustración",
  "detalle.juego": "Jugar al juego de cartas",
  "detalle.sinCorreoTitulo": "Falta E-Mail",
  "detalle.sinCorreoAyuda": "Contacta a {correo}",
  "detalle.historia": "Su historia",
  "detalle.ocrAyuda":
    "Fiabilidad de la lectura OCR del texto impreso en la carta",

  "traduccion.traducir": "Traducir a {idioma}",
  "traduccion.original": "Ver original",
  "traduccion.traduciendo": "Traduciendo…",
  "traduccion.descargando": "Descargando el traductor ({pct} %)…",
  "traduccion.aviso":
    "Traducción automática en tu dispositivo; puede tener errores.",
  "traduccion.avisoDescarga":
    "Se descarga un modelo de traducción (unos 100 MB, una sola vez) y corre en tu navegador.",
  "traduccion.fallo": "No se pudo traducir en este navegador.",

  "perfil.titulo": "Ficha personal",
  "perfil.vacio": "Este VTuber todavía no tiene ficha personal publicada.",
  "perfil.cumpleanos": "Cumpleaños",
  "perfil.altura": "Altura",
  "perfil.modelo": "Modelo",
  "perfil.signo": "Signo",
  "perfil.pais": "País",
  "perfil.hashtag": "Hashtag",
  "perfil.hashtagArte": "Hashtag de arte",
  "perfil.colorFavorito": "Color favorito",
  "perfil.videojuegoFavorito": "Videojuego favorito",
  "perfil.serieFavorita": "Serie favorita",
  "perfil.animeFavorito": "Anime favorito",
  "perfil.animalFavorito": "Animal favorito",
  "perfil.comidaFavorita": "Comida favorita",
  "perfil.comidaOdiada": "Comida que detesta",
  "perfil.musicaFavorita": "Música favorita",

  "atributos.titulo": "Atributos",
  "atributos.nivel": "NIVEL {n}",
  "rango.novato": "Novato",
  "rango.aprendiz": "Aprendiz",
  "rango.veterano": "Veterano",
  "rango.elite": "Élite",
  "rango.maestro": "Maestro",
  "rango.leyenda": "Leyenda",
  "rango.sig": "Siguiente rango: {rango} en el nivel {n}",
  "rango.max": "Rango máximo alcanzado",
  "atributos.experiencia": "Experiencia",
  "atributos.sinStats": "Sin stats publicados para este VTuber.",
  "stat.speed": "Velocidad",
  "stat.mp": "MP",
  "stat.magicDefense": "Defensa Mágica",
  "stat.magicAttack": "Ataque Mágico",
  "stat.level": "Nivel",
  "stat.hp": "HP",
  "stat.exp": "EXP",
  "stat.evasion": "Evasión",
  "stat.defense": "Defensa",
  "stat.critic": "Crítico",
  "stat.attack": "Ataque",
  "stat.accuracy": "Precisión",
  "stat.luck": "Suerte",

  "habilidades.titulo": "Habilidades",
  "habilidades.vacio": "Sin habilidades registradas.",
  "habilidades.activas": "Habilidades activas",
  "habilidades.pasivas": "Habilidades pasivas",
  "habilidades.ultimate": "Habilidad ultimate",
  "habilidades.otras": "Otras habilidades",
  "habilidades.sinNombre": "Sin nombre",
  "habilidad.tipo.soporte": "Soporte",
  "habilidad.tipo.ofensivo": "Ofensivo",
  "habilidad.tipo.defensivo": "Defensivo",
  "habilidad.tipo.pasivo": "Pasivo",
  "habilidad.tipo.activo": "Activo",
  "habilidad.tipo.ultimate": "Ultimate",

  "directo.titulo": "Directo y contenido",
  "directo.envivo": "EN DIRECTO",
  "directo.espectadores": "{n} espectadores",
  "directo.ver": "Ver en {plataforma}",
  "directo.sinDirecto": "{plataforma}: sin directo ahora",
  "directo.suscriptores": "{n} suscriptores",
  "directo.vistas": "{n} vistas",
  "directo.videos": "{n} vídeos",
  "directo.ultimos": "Últimos vídeos de YouTube",
  "redes.titulo": "Redes",

  "like.dar": "Dar like",
  "like.dado": "Like dado hoy",
  "like.noDisponible": "Los likes no están disponibles ahora mismo.",
  "like.gracias": "¡Gracias! +{xp} de experiencia. Vuelve mañana.",
  "like.fallo": "No se pudo dar el like.",
  "like.ayuda":
    "1 like por día. Cada like suma {xp} de experiencia a la ficha.",
  "like.manana": "Vuelve mañana para dar otro.",

  "voz.silenciar": "Silenciar",
  "voz.escuchar": "Escuchar",
  "voz.silenciada": "Voz silenciada",
  "voz.silenciarEtiqueta": "Silenciar la voz de la ficha",
  "voz.escucharEtiqueta": "Escuchar la voz de la ficha",

  "premium.cartaPremium": "Carta premium",
  "premium.cartaDeteriorada": "Carta deteriorada",
  "premium.deteriorada": "DETERIORADA",
  "premium.racha_one": "{n} mes seguido",
  "premium.racha_other": "{n} meses seguidos",

  "donar.etiqueta": "Donar",
  "donar.texto":
    "Si quieres apoyar el desarrollo del proyecto, puedes realizar una donación voluntaria. Los fondos se destinan al desarrollo y futuras expansiones del proyecto.",
  "donar.comoFunciona": "Cómo funcionan las donaciones",
  "donar.paso1": "Dona desde 1 USD. Cada dólar cubre un mes.",
  "donar.paso2": "Escribe el código de tu carta en la nota del pago.",
  "donar.paso3":
    "Lo que llevas donado sube el grado de tu carta, de a medio punto.",
  "donar.paso4": "Si donas cada mes sin saltarte ninguno, tu racha crece.",
  "donar.paso5":
    "Si dejas de donar, tu carta conserva su grado. Solo se pausa la racha.",
  "donar.resumen": "En total: {ejemplo}. La Black Label está reservada.",
  "donar.ejemploGrado": "{usd} USD → grado {grado}",
  "donar.voluntario":
    "Donar es voluntario; el grado es un reconocimiento decorativo.",
  "donar.codigoViaja":
    "Este código viaja con tu pago para que sepamos a qué carta ({nombre}) va tu donación:",
  "donar.codigoNota":
    "Escribe este código en la nota del pago para que sepamos a qué carta ({nombre}) va tu donación (al pulsar «Donar con PayPal» se copia solo):",
  "donar.copiar": "Copiar código",
  "donar.copiado": "Copiado ✓",
  "donar.noCopio": "No se pudo copiar: selecciónalo a mano.",
  "donar.boton": "Donar con PayPal",
  ...formulariosEs,
  ...fichasEs,
  ...miFichaEs,
  ...nivelesEs,
  ...minecraftEs,
} as const;

export type Mensajes = { [K in keyof typeof es]: string };
