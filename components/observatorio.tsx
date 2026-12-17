// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.

/** El decorado queda fuera del flujo para que no intervenga en la medición de las hojas. */
export function CieloDelObservatorio() {
  return (
    <div className="dex-cielo" aria-hidden="true">
      <div className="dex-luceros" />
    </div>
  );
}

/** Cuatro grabados independientes conservan la proporción al variar las columnas del álbum. */
export function EsquinasDelObservatorio() {
  return (
    <div className="dex-grabados" aria-hidden="true">
      {["superior-izq", "superior-der", "inferior-izq", "inferior-der"].map((esquina) => (
        <svg key={esquina} className={esquina} viewBox="0 0 72 72" fill="none">
          <path d="M2 71V25A23 23 0 0 1 25 2H71M8 54V30A22 22 0 0 1 30 8H54" stroke="currentColor" />
          <path d="M2 47Q7 7 47 2M12 26Q22 22 26 12" stroke="currentColor" />
          <path d="M11 1Q12 10 21 11Q12 12 11 21Q10 12 1 11Q10 10 11 1Z" fill="var(--dex-luz)" />
          <path d="m4 49 3 6-3 6-3-6zM49 4l6-3 6 3-6 3z" fill="currentColor" />
        </svg>
      ))}
    </div>
  );
}
