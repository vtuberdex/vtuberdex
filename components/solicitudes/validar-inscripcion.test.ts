// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { describe, expect, it } from 'vitest';

import { CAMPOS_PERFIL, type ClavePerfil } from '@/components/solicitudes/campos-ficha';
import { completarEnlace, faltasDelPaso, pasoDelCampo, type EstadoInscripcion } from './validar-inscripcion';

const perfilLleno = Object.fromEntries(CAMPOS_PERFIL.map((c) => [c.clave, 'x'])) as Record<ClavePerfil, string>;

const base: EstadoInscripcion = {
  name: 'Nombre',
  email: 'ana@example.com',
  codigo: 'a'.repeat(20),
  languages: ['es'],
  socials: [{ platform: 'Twitch', url: 'https://twitch.tv/ana' }],
  imageId: 'img',
  logoId: 'logo',
  cardText: 'Historia',
  perfil: perfilLleno,
  acepta: true,
};

const motivoDelCorreo = (email: string) =>
  faltasDelPaso(1, { ...base, email }).find((f) => f.campo === 'email')?.motivo ?? null;

describe('faltasDelPaso', () => {
  it('no marca nada con todo completo', () => {
    for (const paso of [1, 2, 3, 4, 5] as const) {
      expect(faltasDelPaso(paso, base)).toEqual([]);
    }
  });

  it('acepta los correos reales, con mayúsculas o espacios a los lados', () => {
    for (const email of ['ana@example.com', 'Ana.Perez@Gmail.com', 'x.y+z@sub.dominio.cl', '  ana@ejemplo.cl  ', 'a@b.co.uk']) {
      expect(motivoDelCorreo(email)).toBeNull();
    }
  });

  it('dice QUÉ está mal en el correo (y lo mismo que dirá el servidor)', () => {
    const detalle = (email: string) =>
      faltasDelPaso(1, { ...base, email }).find((f) => f.campo === 'email')?.detalle;
    expect(motivoDelCorreo('')).toBe('vacio');
    expect(detalle('ana pe@gmail.com')).toBe('ins.correo.espacios');
    for (const email of ['ana', '@b.cl', 'a@@b.cl', 'a@b@c.cl']) {
      expect(detalle(email)).toBe('ins.correo.arroba');
    }
    for (const email of ['josé@gmail.com', 'nuñez@hotmail.es', 'ana@gmáil.com']) {
      expect(detalle(email)).toBe('ins.correo.caracteres');
    }
    for (const email of ['ana@gmail..com', 'ana@gmail.com.', '.ana@gmail.com', 'a@.b.cl']) {
      expect(detalle(email)).toBe('ins.correo.puntos');
    }
    for (const email of ['a@bc', 'ana@gmail.c', 'ana@gmail,com', 'ana@-gmail.com']) {
      expect(detalle(email)).toBe('ins.correo.dominio');
    }
  });

  it('un dominio largo sin punto se resuelve en tiempo lineal', () => {
    const inicio = performance.now();
    expect(motivoDelCorreo(`a@${'b'.repeat(50_000)}`)).toBe('invalido');
    expect(performance.now() - inicio).toBeLessThan(200);
  });

  it('el código corto distingue vacío de mal copiado', () => {
    expect(faltasDelPaso(2, { ...base, codigo: '' })[0]?.motivo).toBe('vacio');
    expect(faltasDelPaso(2, { ...base, codigo: 'abc' })[0]?.motivo).toBe('invalido');
    expect(faltasDelPaso(2, { ...base, codigo: 'abc' })[0]?.detalle).toBe('ins.falta.codigo');
  });

  it('el código de 12 caracteres vale escrito de cualquier forma', () => {
    for (const codigo of ['K7QM-3XRD-9PWT', 'k7qm3xrd9pwt', ' k7qm 3xrd 9pwt ']) {
      expect(faltasDelPaso(2, { ...base, codigo })).toEqual([]);
    }
    expect(faltasDelPaso(2, { ...base, codigo: 'K7QM-3XRD-9PW' })[0]?.motivo).toBe('invalido');
  });

  it('las redes: sin nada es vacío; a medias o sin enlace válido, inválido', () => {
    const redes = (socials: EstadoInscripcion['socials']) => faltasDelPaso(3, { ...base, socials });
    expect(redes([{ platform: '', url: '' }])).toEqual([{ campo: 'socials', etiqueta: 'ins.redes', motivo: 'vacio' }]);
    expect(redes([{ platform: 'Twitch', url: 'mi canal' }])[0]?.motivo).toBe('invalido');
    expect(
      redes([
        { platform: 'Twitch', url: 'https://twitch.tv/ana' },
        { platform: 'YouTube', url: '' },
      ])[0]?.motivo,
    ).toBe('invalido');
  });

  it('respeta el orden de los campos de cada paso', () => {
    const vacio: EstadoInscripcion = { ...base, name: '', email: '', languages: [], socials: [], imageId: '', logoId: '', cardText: '', acepta: false };
    expect(faltasDelPaso(1, vacio).map((f) => f.campo)).toEqual(['name', 'email']);
    expect(faltasDelPaso(3, vacio).map((f) => f.campo)).toEqual(['name', 'languages', 'socials']);
    expect(faltasDelPaso(4, vacio).map((f) => f.campo)).toEqual(['imageId', 'logoId', 'cardText']);
    expect(faltasDelPaso(5, vacio).map((f) => f.campo)).toEqual(['acepta']);
  });

  it('un enlace sin https:// vale (se completa); uno con espacios no, igual que en el servidor', () => {
    const redes = (url: string) => faltasDelPaso(3, { ...base, socials: [{ platform: 'Twitch', url }] });
    expect(redes('twitch.tv/ana')).toEqual([]);
    expect(redes('https://twitch.tv/ana vt')[0]?.motivo).toBe('invalido');
    expect(completarEnlace(' www.twitch.tv/ana ')).toBe('https://www.twitch.tv/ana');
    expect(completarEnlace('http://twitch.tv/ana')).toBe('http://twitch.tv/ana');
    for (const otro of ['@ana', 'ana', 'ana@gmail.com', 'javascript:alert(1)', '']) {
      expect(completarEnlace(otro)).toBe(otro);
    }
  });

  it('más de 6 idiomas se avisa en su paso (el servidor no los acepta)', () => {
    const languages = ['es', 'en', 'pt', 'ja', 'fr', 'it', 'de'];
    expect(faltasDelPaso(3, { ...base, languages })[0]).toMatchObject({ campo: 'languages', detalle: 'ins.falta.idiomasMax' });
    expect(faltasDelPaso(3, { ...base, languages: languages.slice(0, 6) })).toEqual([]);
  });

  it('sabe en qué paso se corrige cada campo que rechaza el servidor', () => {
    expect(pasoDelCampo('name')).toBe(3);
    expect(pasoDelCampo('socials.0.url')).toBe(3);
    expect(pasoDelCampo('logoId')).toBe(4);
    expect(pasoDelCampo('height')).toBe(4);
    expect(pasoDelCampo('favoriteFood')).toBe(5);
    expect(pasoDelCampo('(root)')).toBeNull();
  });
});
