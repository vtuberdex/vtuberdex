// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** Lo que lleva puesto una cuenta y los cosméticos de la tienda: comprarlos con solares y elegir cuáles usa. */
import { ejecutorDeSolicitudes } from "@/lib/solicitudes.mjs";
import { adornoDe, ponerAdorno, quitarCosmeticos } from "@/server/src/tcg-adornos.mjs";
import { comprarCosmetico, cosmeticosDe } from "@/server/src/tcg-fragmentos.mjs";
import { cosmeticoPorId, type TipoDeCosmetico } from "@/shared/tcg-cosmeticos.mjs";

import { llevarMarco } from "./guerra";
import { llevarTitulo } from "./logros";

/** Lo que lleva de cada tipo, o `null`. El título puede ser un logro y el marco, una facción. */
export type Adorno = Record<TipoDeCosmetico, string | null>;

export const adornoDeCuenta = async (cuenta: string) => (await adornoDe(await ejecutorDeSolicitudes(), cuenta)) as Adorno;

/** Los que puede usar, por el orden en que los compró. `aunqueDeba`: también los que tiene retenidos por una devolución. */
export const cosmeticosDeCuenta = async (cuenta: string, opciones?: { aunqueDeba: boolean }): Promise<string[]> => cosmeticosDe(await ejecutorDeSolicitudes(), cuenta, opciones);

/** Se lo pone, y vuelve a mirar: si una devolución se cruzó y lo dejó debiendo, se lo quita y da `false`. */
async function poner(cuenta: string, tipo: TipoDeCosmetico, id: string): Promise<boolean> {
  const e = await ejecutorDeSolicitudes();
  await ponerAdorno(e, { cuenta, [tipo]: id });
  const puede = (await cosmeticosDeCuenta(cuenta)).includes(id);
  if (!puede) {
    await quitarCosmeticos(e, cuenta);
  }
  return puede;
}

/** Lo compra y se lo pone. Si ya era suyo no cobra ni cambia lo que lleva. `false` si no le alcanza. */
export async function comprar(cuenta: string, { id, tipo }: { id: string; tipo: TipoDeCosmetico }): Promise<boolean> {
  const resultado = await comprarCosmetico(await ejecutorDeSolicitudes(), { cuenta, id });
  if (resultado === "nuevo") {
    await poner(cuenta, tipo, id);
  }
  return resultado !== "no_alcanza";
}

/** Se pone algo de lo suyo, o nada (`null`). `false` si no lo tiene. */
export async function llevar(cuenta: string, tipo: TipoDeCosmetico, id: string | null): Promise<boolean> {
  const cosmetico = cosmeticoPorId(id);
  if (!cosmetico && (tipo === "titulo" || tipo === "marco")) {
    return tipo === "titulo" ? llevarTitulo(cuenta, id) : llevarMarco(cuenta, id);
  }
  if (id === null) {
    await ponerAdorno(await ejecutorDeSolicitudes(), { cuenta, [tipo]: null });
    return true;
  }
  return cosmetico?.tipo === tipo && (await cosmeticosDeCuenta(cuenta)).includes(id) && poner(cuenta, tipo, id);
}
