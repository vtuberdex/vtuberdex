// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/**
 * Paso 2: imágenes — reutiliza el gestor (arrastrar y soltar, vista previa), avisa de lo que falta, pide
 * quién hizo la ilustración y, con personaje, deja alinear el dibujo (encuadre) viendo la carta del catálogo
 * y la del juego.
 */
import type { Encuadre, VtuberDetail } from "@/lib/types";
import { EncuadreDeFicha } from "@/components/admin/encuadre-dibujo";
import type { IlustradorForm } from "@/components/admin/form-model";
import { IlustradorCampo } from "@/components/admin/ilustrador-campo";
import { ImageManager } from "@/components/image-manager";

export function ImagesStep({
  token,
  detail,
  onUpdated,
  encuadre,
  onEncuadre,
  ilustrador,
  onIlustrador,
}: Readonly<{
  token: string;
  detail: VtuberDetail;
  onUpdated: (detail: VtuberDetail) => void;
  /** Encuadre del dibujo en el formulario (se guarda con «Guardar», como el resto de la ficha). */
  encuadre: Encuadre | null;
  onEncuadre: (encuadre: Encuadre | null) => void;
  /** Quién hizo la ilustración; también se guarda con «Guardar». */
  ilustrador: IlustradorForm;
  onIlustrador: (ilustrador: IlustradorForm) => void;
}>) {
  return (
    <div className="space-y-4">
      <p className="text-sm text-dex-muted">
        Sube el personaje (la imagen principal), el logo y, si quieres, un
        fondo. Puedes arrastrar los archivos sobre cada tarjeta. Este paso se
        puede omitir y volver después.
      </p>
      {!detail.images.character && (
        <output
          data-testid="no-character-warning"
          className="block rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-sm text-amber-100"
        >
          Sin imagen de personaje la carta se verá vacía. Puedes seguir, pero
          conviene subirla.
        </output>
      )}
      <ImageManager token={token} detail={detail} onUpdated={onUpdated} />
      <IlustradorCampo token={token} valor={ilustrador} onCambio={onIlustrador} />
      <EncuadreDeFicha token={token} card={detail} valor={encuadre} onCambio={onEncuadre} />
    </div>
  );
}
