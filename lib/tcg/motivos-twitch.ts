// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** Por qué no se pudo entrar con Twitch: viaja como `?twitch=<motivo>` a `/game/entrar`, que enseña el texto. */
export const MOTIVOS_TWITCH = {
  cancelado: "No se completó el permiso en Twitch. Puedes intentarlo otra vez.",
  caducado: "Esa entrada con Twitch caducó. Empieza otra vez desde aquí.",
  sin_ficha: "Ninguna ficha tiene ese canal de Twitch. Entra con la cuenta del canal que sale en tu ficha.",
  con_correo: "Tu ficha ya tiene un correo. Escríbelo aquí y te mandamos el código.",
  demasiados: "Demasiados intentos desde esta red. Espera unos minutos.",
  fallo: "No se pudo entrar con Twitch. Prueba en un momento.",
} as const;

export type MotivoTwitch = keyof typeof MOTIVOS_TWITCH;
