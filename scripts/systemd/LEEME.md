# Publicación automática (VPS)

`scripts/auto-deploy.sh` vigila los cuatro repos y publica lo nuevo. La web (`vtuberdex`) sigue la etiqueta `vX.Y.Z` más
alta que crea CI en `main` (y solo si ese commit está en `main`); los plugins (`vtuberdex-minecraft`, `vtuberdex-mochilas`,
`vtuberdex-entregas`) siguen la punta de `master` (`RAMA`). Los tres plugins se instalan juntos, con un solo reinicio, cuando el servidor está vacío;
entregas se recompila también cuando cambian los otros dos.
Explicación y trampas: cabecera del script.

```bash
sudo install -m 755 scripts/auto-deploy.sh /usr/local/sbin/vtuberdex-autodeploy
sudo install -m 644 scripts/systemd/vtuberdex-autodeploy.{service,timer} /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now vtuberdex-autodeploy.timer
journalctl -u vtuberdex-autodeploy -f          # qué hizo
systemctl list-timers vtuberdex-autodeploy     # cuándo vuelve a mirar
VTD_AUTO_DRY=1 /usr/local/sbin/vtuberdex-autodeploy   # solo informa
```

Tras actualizar el script, haz primero una vuelta con `VTD_AUTO_DRY=1`: debe decir qué etiqueta publicaría. Si el
`web.desplegado` guardado es de la rama antigua, la primera vuelta real publica la etiqueta más alta.

Estado en `~/.local/share/vtuberdex-auto/` (`*.desplegado`, `*.fallido`, `<repo>.pendiente`; repos: web, java, mochilas, entregas). Borrar `web.fallido` y
`web.desplegado` reinicia el punto de partida / reintenta. Tras actualizar el script hay que volver a copiarlo.

Al instalar esta versión por primera vez, `mochilas` y `entregas` solo anotan su punto de partida (no publican nada); desde la
vuelta siguiente se despliega lo NUEVO.

# Respaldo y vigía (VPS)

`vtuberdex-respaldo` (cada 6 h) y `vtuberdex-vigia` (cada 2 min). Instalación, avisos y restauración: `docs/operacion.md`.
