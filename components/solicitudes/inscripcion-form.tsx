// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/**
 * Formulario PÚBLICO de inscripción de una ficha, en CINCO pasos y con el correo demostrado ANTES de
 * rellenar la ficha:
 *
 *   1. Nombre artístico y correo → el servidor manda un código.   2. Se pega el código (o se abre el enlace
 *   del correo, que trae aquí con el código puesto).   3. Color, idiomas, frase y redes.   4. Imágenes y
 *   personaje.   5. Gustos, términos y envío.
 *
 * BORRADOR: al validar el código el servidor emite una `sesion` (se puede usar muchas veces) y desde ahí lo
 * que se escribe se guarda solo, atado al correo. Si se cierra la pestaña o no alcanza a terminar, basta
 * volver, escribir el mismo correo y un código nuevo: se recupera lo guardado y se sigue donde se quedó. Si solo
 * se recarga la pestaña no hace falta ni eso (`inscripcion-en-curso.ts`). Al
 * enviar, el servidor toma el correo de la sesión (no del cuerpo), crea la solicitud en la cola (sin segundo
 * correo) y borra el borrador.
 *
 * No publica nada: el mensaje final dice «recibida», no «creada». El correo es confidencial (nunca viaja a la
 * ficha: ver `server/src/solicitudes.mjs`). El arte del personaje se pide como ENLACE y no como archivo: un
 * formulario público que recibe archivos es una puerta abierta a subir basura; el mantenedor lo descarga y lo
 * sube por su gestor de imágenes.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useI18n } from "@/lib/i18n";
import type { Clave } from "@/lib/i18n/mensajes";
import { BCP47 } from "@/lib/i18n/locales";

import { ApiError, api, type BorradorDeInscripcion } from "@/lib/api";
import { TERMINOS_VERSION } from "@/lib/terminos";
import { useOpcionesFicha } from "@/components/solicitudes/use-opciones-ficha";
import { SubidaImagen } from "@/components/solicitudes/subida-imagen";
import { CAMPOS_PERFIL } from "@/components/solicitudes/campos-ficha";
import {
  AceptaTerminos,
  Aviso,
  Campo,
  claseInput,
} from "@/components/solicitudes/campos";
import {
  avisar,
  codigoDeFallo,
  olvidarAvisos,
  useEmbudo,
} from "@/components/solicitudes/embudo";
import {
  guardarEnCurso,
  leerEnCurso,
  olvidarEnCurso,
} from "@/components/solicitudes/inscripcion-en-curso";
import {
  faltasDelPaso,
  pasoDelCampo,
  type Falta,
} from "@/components/solicitudes/validar-inscripcion";
import {
  BarraDePasos,
  BotoneraPasos,
  CamposDelPaso,
  CamposPaisYSigno,
  EditorRedes,
  FichaRecibida,
  PasoCodigo,
  PasoCorreo,
  SelectorIdiomas,
  perfilVacio,
  redesEscritas,
  useCodigoDelEnlace,
  useEscritoAntesDeCargar,
  useEnvio,
  type Perfil,
  type Red,
} from "@/components/solicitudes/pasos-ficha";

/** Cuánto se espera tras el último cambio para guardar el borrador (no una petición por tecla). */
const ESPERA_GUARDADO_MS = 1200;

const TOTAL_PASOS = 5;
type Paso = 1 | 2 | 3 | 4 | 5;

type EstadoBorrador = {
  estado: "guardando" | "guardado" | "error";
  hora?: string;
};

/** El borrador guarda el paso en que se quedó, pero nunca antes del 3 (los dos primeros son el correo). */
function pasoDelBorrador(paso: Paso): 3 | 4 | 5 {
  if (paso >= 5) {
    return 5;
  }
  return paso >= 4 ? 4 : 3;
}

const texto = (v: unknown) => (typeof v === "string" ? v : "");
const perfilDe = (d: BorradorDeInscripcion) =>
  Object.fromEntries(
    CAMPOS_PERFIL.map((c) => [c.clave, texto(d[c.clave])]),
  ) as Perfil;

/**
 * Dónde se retoma un borrador: en el paso en que se quedó, o antes si en uno anterior falta algo. Los que
 * nacieron del enlace del correo se guardaron SIN nombre y se quedaban en el paso 5 sin forma de completarlo.
 */
function pasoParaSeguir(d: BorradorDeInscripcion, name: string): 3 | 4 | 5 {
  const estado = {
    name,
    email: "",
    codigo: "",
    languages: Array.isArray(d.languages) ? d.languages : [],
    socials: Array.isArray(d.socials) ? d.socials : [],
    imageId: texto(d.imageId),
    logoId: texto(d.logoId),
    cardText: texto(d.cardText),
    perfil: perfilDe(d),
    acepta: false,
  };
  const guardado = pasoDelBorrador(d.paso);
  const pendiente = ([3, 4] as const).find(
    (p) => p < guardado && faltasDelPaso(p, estado).length > 0,
  );
  return pendiente ?? guardado;
}

/** «Volver» existe en el paso del código (para corregir el correo) y desde el 4; en el 3 no se vuelve al código ya gastado. */
const tieneVolver = (paso: Paso) => paso === 2 || paso >= 4;

/** La línea bajo la barra de pasos: guardando, guardado (con hora si la hay) o el fallo. Solo desde el paso 3. */
function EstadoDelBorrador({
  paso,
  borrador,
}: Readonly<{ paso: Paso; borrador: EstadoBorrador | null }>) {
  const { t } = useI18n();
  if (paso < 3 || !borrador) {
    return null;
  }
  let texto: string;
  if (borrador.estado === "guardando") {
    texto = t("ins.borradorGuardando");
  } else if (borrador.estado === "guardado") {
    texto = borrador.hora
      ? t("ins.borradorGuardadoHora", { hora: borrador.hora })
      : t("ins.borradorGuardado");
  } else {
    texto = t("ins.borradorError");
  }
  return (
    <p
      className="mt-2 text-xs text-dex-muted"
      data-testid="inscripcion-borrador"
      aria-live="polite"
    >
      {texto}
    </p>
  );
}

/** «Recuperamos tu borrador del …»: solo desde el paso 3, cuando el código trajo un borrador. */
function AvisoRecuperado({
  paso,
  fecha,
}: Readonly<{ paso: Paso; fecha: string | null }>) {
  const { t } = useI18n();
  if (!fecha || paso < 3) {
    return null;
  }
  return (
    <Aviso tipo="ok">
      <strong>{t("ins.recuperadoTitulo")}</strong>
      {t("ins.recuperadoTexto", { fecha })}
    </Aviso>
  );
}

/** Un faltante de la lista: lleva el foco a su campo. */
function BotonDeFalta({
  campo,
  texto,
  alIr,
}: Readonly<{ campo: string; texto: string; alIr: (campo: string) => void }>) {
  const ir = () => alIr(campo);
  return (
    <li>
      <button
        type="button"
        className="text-left underline underline-offset-2"
        onClick={ir}
      >
        {texto}
      </button>
    </li>
  );
}

/** La lista completa de lo que falta en el paso (nada si está todo). */
function ListaDeFaltas({
  faltas,
  textoDe,
  alIr,
}: Readonly<{
  faltas: Falta[];
  textoDe: (f: Falta) => string;
  alIr: (campo: string) => void;
}>) {
  const { t } = useI18n();
  if (faltas.length === 0) {
    return null;
  }
  return (
    <div data-testid="inscripcion-faltas">
      <Aviso tipo="error">
        <p className="font-bold">{t("ins.falta.titulo")}</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          {faltas.map((f) => (
            <BotonDeFalta
              key={f.campo}
              campo={f.campo}
              texto={textoDe(f)}
              alIr={alIr}
            />
          ))}
        </ul>
      </Aviso>
    </div>
  );
}

export function InscripcionForm() {
  const { t, locale } = useI18n();
  const { paises, idiomas } = useOpcionesFicha();
  const [name, setName] = useState("");
  const entradaNombre = useEscritoAntesDeCargar(setName);
  const [email, setEmail] = useState("");
  const [codigo, setCodigo] = useState("");
  /** Lo que canjea el código: autoriza guardar el borrador y enviar. Vive en memoria y en esta pestaña. */
  const [sesion, setSesion] = useState("");
  const [country, setCountry] = useState("");
  const [languages, setLanguages] = useState<string[]>([]);
  const [phrase, setPhrase] = useState("");
  const [paso, setPaso] = useState<Paso>(1);
  const [perfil, setPerfil] = useState<Perfil>(perfilVacio);
  const [zodiac, setZodiac] = useState("");
  const [cardText, setCardText] = useState("");
  const [themeColor, setThemeColor] = useState("");
  /** Ids de las imágenes ya subidas (`SubidaImagen`): lo que viaja con el formulario y con el borrador. */
  const [imageId, setImageId] = useState("");
  const [logoId, setLogoId] = useState("");
  const [socials, setSocials] = useState<Red[]>([{ platform: "", url: "" }]);
  const [acepta, setAcepta] = useState(false);
  const [website, setWebsite] = useState("");
  /** Paso en el que se intentó avanzar con campos sin completar: desde ahí la lista se recalcula al escribir. */
  const [intento, setIntento] = useState<Paso | null>(null);
  const formulario = useRef<HTMLFormElement>(null);
  const { enviando, error, setError, intentar } = useEnvio();
  const [enviada, setEnviada] = useState(false);
  /** Este correo ya tenía una inscripción en espera: se dice al confirmar el código, no tras rellenar todo. */
  const [yaPendiente, setYaPendiente] = useState(false);
  /** Estado del borrador: lo que se le muestra a la persona. */
  const [borrador, setBorrador] = useState<EstadoBorrador | null>(null);
  const [recuperado, setRecuperado] = useState<string | null>(null);
  /** La pestaña la abrió el botón del correo (la que pidió el código ya contó en el paso 2). */
  const [porEnlace, setPorEnlace] = useState(false);
  useEmbudo(paso, porEnlace);
  const avisarFallo = (causa: unknown) =>
    avisar({ evento: "fallo", paso, detalle: codigoDeFallo(causa) });
  const avisarFalloDeImagen = useCallback(
    (causa: unknown) =>
      avisar({ evento: "fallo", paso: 4, detalle: codigoDeFallo(causa, true) }),
    [],
  );

  const faltas: Falta[] = useMemo(
    () =>
      intento === paso
        ? faltasDelPaso(paso, { name, email, codigo, languages, socials, imageId, logoId, cardText, perfil, acepta })
        : [],
    [intento, paso, name, email, codigo, languages, socials, imageId, logoId, cardText, perfil, acepta],
  );
  /** `aria-invalid` de un campo: lo pinta de rojo (ver `claseInput`) y avisa a lectores de pantalla. */
  const malo = useCallback(
    (campo: string) => (faltas.some((f) => f.campo === campo) ? true : undefined),
    [faltas],
  );
  const hayFalta = (campo: string) => faltas.some((f) => f.campo === campo);

  /** Lleva el foco al control (o al primero del grupo) que falta. */
  const irAlCampo = useCallback((campo: string) => {
    const destino = formulario.current?.querySelector<HTMLElement>(`[data-campo="${campo}"]`);
    if (!destino) {
      return;
    }
    destino.scrollIntoView?.({ block: "center", behavior: "smooth" });
    (destino.matches("input,select,textarea,button") ? destino : destino.querySelector<HTMLElement>("input,button"))?.focus({ preventScroll: true });
  }, []);

  const textoDeFalta = useCallback((f: Falta) => {
    if (f.campo === "acepta") {
      return t("ins.falta.terminos");
    }
    if (f.campo === "languages") {
      return t((f.detalle as Clave | undefined) ?? "ins.falta.idiomas");
    }
    if (f.campo === "socials") {
      return `${t("ins.redes")}: ${t("ins.falta.redes")}`;
    }
    if (f.detalle) {
      return t(f.detalle as Clave, { campo: t(f.etiqueta as Clave) });
    }
    return t(f.motivo === "vacio" ? "ins.falta.vacio" : "ins.falta.invalido", { campo: t(f.etiqueta as Clave) });
  }, [t]);

  /** Lo que se guarda como borrador: los campos del formulario y el paso (3 a 5). Nunca los términos ni la trampa. */
  const instantanea = (): BorradorDeInscripcion => ({
    name,
    country,
    languages,
    phrase,
    cardText,
    themeColor,
    imageId,
    logoId,
    zodiac,
    ...perfil,
    socials,
    paso: pasoDelBorrador(paso),
  });

  // Autoguardado: mientras hay sesión y se está rellenando (pasos 3 a 5), se guarda un instante después de
  // dejar de escribir. Es un efecto y no un `onChange` por campo: son ~25 campos y una sola vía para todos.
  const huella = JSON.stringify(instantanea());
  useEffect(() => {
    if (!sesion || paso < 3 || enviada) {
      return undefined;
    }
    setBorrador({ estado: "guardando" });
    const espera = setTimeout(() => {
      api
        .guardarBorradorDeInscripcion(
          sesion,
          JSON.parse(huella) as BorradorDeInscripcion,
        )
        .then(({ actualizado }) =>
          setBorrador({
            estado: "guardado",
            hora: new Date(actualizado).toLocaleTimeString(BCP47[locale], {
              hour: "2-digit",
              minute: "2-digit",
            }),
          }),
        )
        .catch(() => setBorrador({ estado: "error" }));
    }, ESPERA_GUARDADO_MS);
    return () => clearTimeout(espera);
    // `huella` ya resume todos los campos y el paso; `sesion`/`enviada` cambian el permiso de guardar.
  }, [huella, sesion, paso, enviada, locale]);

  /** Carga en el formulario lo que había guardado. Un nombre en blanco no pisa el recién escrito. */
  const aplicarBorrador = (d: BorradorDeInscripcion) => {
    setName((actual) => texto(d.name) || actual);
    setCountry(texto(d.country));
    setLanguages(Array.isArray(d.languages) ? d.languages : []);
    setPhrase(texto(d.phrase));
    setCardText(texto(d.cardText));
    setThemeColor(texto(d.themeColor));
    setImageId(texto(d.imageId));
    setLogoId(texto(d.logoId));
    setZodiac(texto(d.zodiac));
    setPerfil(perfilDe(d));
    setSocials(
      Array.isArray(d.socials) && d.socials.length
        ? d.socials
        : [{ platform: "", url: "" }],
    );
  };

  // La pestaña se recargó: se sigue donde estaba. Va ANTES del enlace del correo, que manda sobre el paso.
  useEffect(() => {
    const enCurso = leerEnCurso();
    if (!enCurso) {
      return;
    }
    aplicarBorrador(enCurso.datos);
    setEmail(enCurso.email);
    setSesion(enCurso.sesion);
    setPaso(enCurso.paso);
    // Solo al montar: lo guardado se lee una vez.
  }, []);

  useCodigoDelEnlace((deEnlace) => {
    setCodigo(deEnlace);
    setPorEnlace(true);
    setPaso(2);
  });

  useEffect(() => {
    if (paso === 1 || enviada) {
      return;
    }
    guardarEnCurso({
      paso,
      email,
      sesion,
      datos: JSON.parse(huella) as BorradorDeInscripcion,
    });
  }, [huella, paso, email, sesion, enviada]);

  const enviar = async (evento: React.SubmitEvent) => {
    evento.preventDefault();
    setError(null);
    // La validación es nuestra (el formulario va `noValidate`): la burbuja nativa señala un solo campo y no
    // cubre idiomas, redes ni términos. Se muestra la lista completa del paso y el foco va al primer faltante.
    const pendientes = faltasDelPaso(paso, { name, email, codigo, languages, socials, imageId, logoId, cardText, perfil, acepta });
    if (pendientes.length) {
      setIntento(paso);
      avisar({ evento: "falta", paso, faltas: pendientes });
      requestAnimationFrame(() => irAlCampo(pendientes[0].campo));
      return;
    }
    if (paso === 1) {
      await intentar(async () => {
        await api.pedirCodigoDeInscripcion(email, website);
        setPaso(2);
        window.scrollTo({ top: 0 });
      }, "ficha.errorCodigo", avisarFallo);
      return;
    }
    if (paso === 2) {
      await intentar(async () => {
        const canje = await api.verificarCodigoDeInscripcion(codigo.trim());
        if (canje.pendiente) {
          olvidarEnCurso();
          avisar({ evento: "pendiente", paso });
          olvidarAvisos();
          setYaPendiente(true);
          return;
        }
        setSesion(canje.sesion);
        if (canje.borrador) {
          // Había un borrador de este correo: manda sobre lo recién escrito y se sigue donde se quedó.
          aplicarBorrador(canje.borrador.datos);
          setRecuperado(
            new Date(canje.borrador.actualizado).toLocaleString(BCP47[locale], {
              dateStyle: "medium",
              timeStyle: "short",
            }),
          );
          setPaso(
            pasoParaSeguir(
              canje.borrador.datos,
              texto(canje.borrador.datos.name) || name,
            ),
          );
        } else {
          setRecuperado(null);
          setPaso(3);
        }
        window.scrollTo({ top: 0 });
      }, "ficha.errorConfirmar", avisarFallo);
      return;
    }
    if (paso < 5) {
      setPaso((paso + 1) as Paso);
      window.scrollTo({ top: 0 });
      return;
    }
    await intentar(
      async () => {
        // Sin `email`: el servidor lo toma de la sesión (el correo ya demostrado).
        await api.enviarInscripcion({
          sesion,
          name,
          country,
          languages,
          phrase,
          cardText,
          themeColor,
          imageId,
          logoId,
          zodiac,
          ...perfil,
          socials: redesEscritas(socials),
          aceptaTerminos: true,
          terminosVersion: TERMINOS_VERSION,
          website,
        });
        olvidarEnCurso();
        avisar({ evento: "enviada", paso });
        olvidarAvisos();
        setEnviada(true);
      },
      "ins.errorEnviar",
      (causa) => {
        avisarFallo(causa);
        if (causa instanceof ApiError && causa.status === 410) {
          // La sesión caducó (el borrador sigue guardado): hay que demostrar el correo otra vez.
          olvidarEnCurso();
          setSesion("");
          setCodigo("");
          setPaso(1);
          return;
        }
        // Rechazó un campo de otro paso: se lleva a la persona a donde se corrige, con el motivo a la vista.
        const ruta =
          causa instanceof ApiError && Array.isArray(causa.issues)
            ? String((causa.issues[0] as { path?: string })?.path ?? "")
            : "";
        const destino = pasoDelCampo(ruta);
        if (destino) {
          setPaso(destino);
          requestAnimationFrame(() => irAlCampo(ruta.split(".")[0]));
        }
      },
    );
  };

  const cambiarNombre = (e: React.ChangeEvent<HTMLInputElement>) =>
    setName(e.target.value);
  const cambiarColor = (e: React.ChangeEvent<HTMLInputElement>) =>
    setThemeColor(e.target.value);
  const cambiarFrase = (e: React.ChangeEvent<HTMLInputElement>) =>
    setPhrase(e.target.value);
  const cambiarLore = (e: React.ChangeEvent<HTMLTextAreaElement>) =>
    setCardText(e.target.value);
  const volver = useCallback(() => {
    setError(null);
    setPaso((paso - 1) as Paso);
  }, [paso, setError]);

  /** Para quien volvió con el código en la mano: antes solo se llegaba al paso 2 pidiendo otro. */
  const conCodigo = useCallback(() => {
    setError(null);
    setIntento(null);
    setPaso(2);
  }, [setError]);

  const campoNombre = (
    <Campo etiqueta={t("ins.nombreArtistico")} obligatorio>
      <input
        ref={entradaNombre}
        className={claseInput}
        required
        data-campo="name"
        aria-invalid={malo("name")}
        maxLength={160}
        value={name}
        onChange={cambiarNombre}
      />
    </Campo>
  );

  if (yaPendiente) {
    return (
      <FichaRecibida
        testId="inscripcion-pendiente"
        titulo="ins.pendienteTitulo"
        texto="ins.pendienteTexto"
      />
    );
  }

  if (enviada) {
    return (
      <FichaRecibida
        testId="inscripcion-enviada"
        titulo="ins.recibidaTitulo"
        texto="ins.recibidaTexto"
      />
    );
  }

  return (
    <form
      onSubmit={enviar}
      className="relative space-y-6"
      data-testid="inscripcion-form"
      ref={formulario}
      noValidate
    >
      <BarraDePasos
        testId="inscripcion-paso"
        paso={paso}
        total={TOTAL_PASOS}
        titulo={t(`ins.titulo.${paso}` as Clave)}
      >
        <EstadoDelBorrador paso={paso} borrador={borrador} />
      </BarraDePasos>

      <AvisoRecuperado paso={paso} fecha={recuperado} />

      {paso === 1 && (
        <PasoCorreo
          marcado={malo}
          leyenda={t("ins.paraEmpezar")}
          ayuda={t("ins.correoAyuda")}
          privacidad={t("ins.privacidad")}
          email={email}
          setEmail={setEmail}
          website={website}
          setWebsite={setWebsite}
        >
          {campoNombre}
        </PasoCorreo>
      )}
      {paso === 1 && (
        <button
          type="button"
          className="text-sm text-dex-accent underline underline-offset-2"
          onClick={conCodigo}
        >
          {t("ins.yaTengoCodigo")}
        </button>
      )}

      {paso === 2 && (
        <PasoCodigo
          testId="inscripcion-codigo"
          email={email}
          codigo={codigo}
          setCodigo={setCodigo}
          marcado={malo}
        />
      )}

      {paso === 3 && (
        <fieldset className="space-y-4 rounded-2xl border border-dex-line bg-dex-panel/70 p-5">
          <legend className="px-2 text-sm font-bold text-dex-ink">
            {t("ins.fichaPublica")}
          </legend>
          {campoNombre}
          <Campo etiqueta={t("ficha.colorMarca")} ayuda={t("ins.colorAyuda")}>
            <input
              type="color"
              aria-label={t("ficha.colorMarca")}
              className="mt-1 h-10 w-full cursor-pointer rounded-lg border border-dex-line bg-dex-void p-1 sm:w-48"
              value={themeColor || "#5eead4"}
              onChange={cambiarColor}
            />
          </Campo>
          <SelectorIdiomas
            marcado={hayFalta("languages")}
            leyenda={
              <>
                {t("ficha.leyendaIdiomas")}{" "}
                <span className="text-rose-300" aria-hidden>
                  *
                </span>
              </>
            }
            idiomas={idiomas}
            languages={languages}
            setLanguages={setLanguages}
          />
          <Campo etiqueta={t("ficha.frase")} ayuda={t("ficha.fraseAyuda")}>
            <input
              className={claseInput}
              maxLength={600}
              value={phrase}
              onChange={cambiarFrase}
            />
          </Campo>
          <EditorRedes
            marcado={hayFalta("socials")}
            titulo={
              <>
                {t("ins.redes")}{" "}
                <span className="text-rose-300" aria-hidden>
                  *
                </span>
              </>
            }
            socials={socials}
            setSocials={setSocials}
          />
        </fieldset>
      )}

      {paso === 4 && (
        <>
          <fieldset
            className="space-y-4 rounded-2xl border border-dex-line bg-dex-panel/70 p-5"
            data-testid="inscripcion-paso-2"
          >
            <legend className="px-2 text-sm font-bold text-dex-ink">
              {t("ins.imagenes")}
            </legend>
            <p className="text-xs text-dex-muted">{t("ins.imagenesAyuda")}</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <SubidaImagen
                formulario="inscripcion"
                credencial={sesion}
                tipo="character"
                campo="imageId"
                etiqueta={t("ficha.avatar")}
                ayuda={t("ins.avatarAyuda")}
                obligatorio
                id={imageId}
                onId={setImageId}
                invalido={hayFalta("imageId")}
                alFallar={avisarFalloDeImagen}
              />
              <SubidaImagen
                formulario="inscripcion"
                credencial={sesion}
                tipo="logo"
                campo="logoId"
                etiqueta={t("ficha.logo")}
                obligatorio
                id={logoId}
                onId={setLogoId}
                invalido={hayFalta("logoId")}
                alFallar={avisarFalloDeImagen}
              />
            </div>
          </fieldset>

          <fieldset className="space-y-4 rounded-2xl border border-dex-line bg-dex-panel/70 p-5">
            <legend className="px-2 text-sm font-bold text-dex-ink">
              {t("ficha.tuPersonaje")}
            </legend>
            <p className="text-xs text-dex-muted">
              {t("ins.personajeAyudaA")}
              <span className="text-rose-300">*</span>
              {t("ins.personajeAyudaB")}
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <CamposDelPaso
                n={2}
                marcado={malo}
                perfil={perfil}
                setPerfil={setPerfil}
                obligatorio
              />
              <CamposPaisYSigno
                paises={paises}
                country={country}
                setCountry={setCountry}
                zodiac={zodiac}
                setZodiac={setZodiac}
                vacio={t("ficha.elige")}
              />
            </div>
            <Campo
              etiqueta={t("ficha.lore")}
              obligatorio
              ayuda={t("ins.loreAyuda")}
            >
              <textarea
                className={`${claseInput} min-h-28`}
                required
                data-campo="cardText"
                aria-invalid={malo("cardText")}
                maxLength={4000}
                value={cardText}
                onChange={cambiarLore}
              />
            </Campo>
          </fieldset>
        </>
      )}

      {paso === 5 && (
        <>
          <fieldset
            className="space-y-4 rounded-2xl border border-dex-line bg-dex-panel/70 p-5"
            data-testid="inscripcion-paso-3"
          >
            <legend className="px-2 text-sm font-bold text-dex-ink">
              {t("ficha.tusGustos")}
            </legend>
            <p className="text-xs text-dex-muted">{t("ins.gustosAyuda")}</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <CamposDelPaso
                n={3}
                marcado={malo}
                perfil={perfil}
                setPerfil={setPerfil}
                obligatorio
              />
            </div>
          </fieldset>

          <AceptaTerminos
            idUnico="acepta-terminos-inscripcion"
            marcada={acepta}
            alCambiar={setAcepta}
            invalida={malo("acepta")}
          />
        </>
      )}

      <ListaDeFaltas faltas={faltas} textoDe={textoDeFalta} alIr={irAlCampo} />

      <BotoneraPasos
        paso={paso}
        total={TOTAL_PASOS}
        error={error}
        enviando={enviando}
        conVolver={tieneVolver(paso)}
        alVolver={volver}
        textoEnviar={t("ins.enviar")}
      />
    </form>
  );
}
