# Operación de la VPS

Respaldo, avisos y correo: qué hay, cómo se instala y qué hacer cuando algo falla. Los comandos se corren en la VPS como
`madkoding`. Atajos que usan todos los bloques:

```bash
WEB=~/.local/share/vtuberdex-auto/web          # clon que publica el autodeploy: siempre la versión en línea
NODE=/opt/node-v22.23.3/bin/node
```

## Instalar respaldo y vigía

```bash
# 1. Dónde avisar. Discord: Ajustes del servidor > Integraciones > Webhooks > Nuevo webhook > Copiar URL.
sudo install -m 600 /dev/null /etc/vtuberdex-vigia.env
sudo nano /etc/vtuberdex-vigia.env
#   VTD_VIGIA_DISCORD=https://discord.com/api/webhooks/...
#   VTD_VIGIA_CORREO=tu-correo

# 2. Permiso para ver la cola de correo (sin él esa revisión se salta).
sudo usermod -aG Debian-exim madkoding

# 3. Los dos temporizadores.
sudo install -m 644 $WEB/scripts/systemd/vtuberdex-{respaldo,vigia}.{service,timer} /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl start vtuberdex-respaldo && journalctl -u vtuberdex-respaldo -n 5   # debe decir «restaurada y comprobada»
sudo systemctl enable --now vtuberdex-respaldo.timer vtuberdex-vigia.timer
sudo rm /etc/cron.d/vtuberdex-respaldo                                             # el de las 03:30, ya reemplazado

# 4. Comprobar los avisos.
sudo systemd-run --pipe --uid=madkoding -p EnvironmentFile=/etc/vtuberdex-vigia.env $NODE $WEB/scripts/vigilar.mjs --prueba
$NODE $WEB/scripts/vigilar.mjs --seco
```

Usa los dos canales: si lo que se rompe es el correo, el aviso por correo tampoco sale. Los `.service` no se actualizan
solos al publicar; los scripts sí.

## Respaldo

- Cada 6 horas (`vtuberdex-respaldo.timer`), en `~/backups/vtuberdex/`. Se quedan las 8 últimas, una por día de 14 días y
  una por semana de 8 semanas.
- Es una copia consistente con el servicio encendido (`VACUUM INTO`). Copiar solo el `.db` pierde lo que está en el `-wal`.
- Cada copia se restaura en una carpeta temporal y se compara tabla por tabla con la base viva. Solo entonces cuenta.
- La carpeta es 700 y las copias 600: llevan correos y nombres civiles.
- **No incluye** `/etc/vtuberdex.env` (guárdalo en tu gestor de contraseñas) ni el mundo de Minecraft (tiene el suyo).

### Copia fuera de la VPS

Sin esto, si se pierde el disco se pierde la base y también sus copias. Con [rclone](https://rclone.org/crypt/) cifrado:

```bash
sudo apt install rclone
rclone config    # 1) remoto «nube» (Google Drive, B2...)  2) remoto «vtuberdex-cifrado», tipo crypt, sobre nube:vtuberdex-respaldo
```

Guarda las dos contraseñas del `crypt` FUERA de la VPS: sin ellas la copia no se puede abrir. Después añade a
`/etc/vtuberdex-vigia.env` la línea `VTD_RESPALDO_REMOTO=vtuberdex-cifrado:` y lanza `sudo systemctl start vtuberdex-respaldo`.
Sube una copia por día y guarda 60 días. Si falla, avisa el vigía.

### Restaurar

```bash
$NODE $WEB/scripts/restaurar-db.mjs --probar                 # ¿sirve la última copia? No toca producción

sudo systemctl stop vtuberdex vtuberdex-directos             # con ellos encendidos se niega
sudo $NODE $WEB/scripts/restaurar-db.mjs --restaurar         # la última; otra: --copia ~/backups/vtuberdex/<archivo>.db
sudo systemctl start vtuberdex vtuberdex-directos
```

La base que había queda al lado, como `turso-local.db.antes-<fecha>`, por si hay que volver. Bórrala cuando todo esté bien.
Desde la copia de fuera: `rclone copy vtuberdex-cifrado:2026-12-24.db /tmp/` y luego `--copia /tmp/2026-12-24.db`.

La prueba de punta a punta (se pierde la base y vuelven la cuenta, el mazo, la colección y los sobres) está en
`server/test/respaldo.test.mjs` y corre en cada PR.

## Avisos

| Quién mira | Qué | Dónde avisa |
| --- | --- | --- |
| `scripts/vigilar.mjs`, cada 2 min en la VPS | web, servicios, disco, certificado, respaldo, publicación, cola de correo y errores de la web | Discord y correo |
| `.github/workflows/vigia.yml`, cada 15 min desde GitHub | que la web responda por internet | issue con etiqueta `caida` asignado a `madkoding` |
| `.github/workflows/correo-dns.yml`, los lunes | SPF, DKIM, DMARC, MX y nombre inverso | ejecución fallida en GitHub |

- Avisa al romperse, lo recuerda cada 12 horas y avisa al volver. La web y los servicios tienen que fallar dos vueltas
  seguidas, porque publicar los reinicia.
- «Errores de la web» sale con 5 o más `console.error` en 15 minutos, o con un solo correo que no se pudo enviar. La web los
  anota en `/var/lib/vtuberdex/errores-web.jsonl` sin correos, códigos ni enlaces (`lib/errores-app.mjs`).

### Si la web no responde

```bash
systemctl status vtuberdex nginx; journalctl -u vtuberdex -n 50; df -h /
sudo systemctl restart vtuberdex
ls -lt /srv/vtuberdex/releases | head                        # volver a la versión anterior:
sudo ln -sfn /srv/vtuberdex/releases/<anterior> /var/www/vtuberdex.com && sudo systemctl restart vtuberdex
```

## Que los correos lleguen

`node scripts/correo-dns.mjs` revisa el DNS. El 2026-12-24 SPF, DKIM (2048 bits) y DMARC estaban bien, y Gmail los daba por buenos en
un correo real. Faltaban tres cosas: el MX, los informes de DMARC y el nombre del servidor. Este se presenta como `vmi3636846`, que no es un nombre completo, y su nombre inverso es el genérico del
proveedor. Gmail [exige](https://support.google.com/mail/answer/81126) que el nombre inverso exista y vuelva a la misma IP;
Outlook desconfía de los genéricos.

Pasos, en este orden (la IP que envía es 45.66.137.102, la del SPF):

1. **Cloudflare > DNS**: registro A `mail` a la IP que envía, en «Solo DNS» (nube gris). Con la nube naranja apunta a Cloudflare y
   el nombre inverso no coincide.
2. **Panel de Contabo > Reverse DNS**: en esa IPv4, el lápiz, y poner `mail.vtuberdex.com`.
3. **Exim** se presenta con ese nombre:

   ```bash
   echo 'MAIN_HARDCODE_PRIMARY_HOSTNAME = mail.vtuberdex.com' | sudo tee -a /etc/exim4/conf.d/main/00_local_macros
   sudo update-exim4.conf && sudo systemctl restart exim4
   sudo exim4 -bP primary_hostname        # mail.vtuberdex.com
   ```

4. **Recibir respuestas, rebotes e informes**: Cloudflare > Email Routing, dar de alta el dominio y reenviar `no-responder@` y
   `dmarc@` a tu correo. Cloudflare pedirá su SPF: **edita el registro que ya existe, no crees otro** (con dos
   `v=spf1` no vale ninguno). Tiene que quedar `v=spf1 ip4:45.66.137.102 include:_spf.mx.cloudflare.net ~all`.
5. **Informes**: el TXT `_dmarc` queda `v=DMARC1; p=quarantine; adkim=s; aspf=s; rua=mailto:dmarc@vtuberdex.com`. Ahí se ve quién
   rechaza los correos.
6. **Outlook y Hotmail**: busca rechazos con `sudo grep -E 'S3140|S3150|5\.7\.' /var/log/exim4/mainlog*`. Con S3140 o S3150 la IP está
   bloqueada en Outlook.com y Hotmail: se pide el desbloqueo en <https://olcsupport.office.com>. Con 5.7.511 el bloqueo es de
   Microsoft 365 (correos de empresas): <https://sender.office.com>.

Para comprobarlo de verdad, pide un código de inscripción a una cuenta de Gmail y a otra de Outlook. En Gmail, «Mostrar
original» tiene que decir PASS en SPF, DKIM y DMARC.

## Abrir la tienda del juego (PayPal)

Mientras falten las credenciales, `/game/tienda` funciona solo con fragmentos lunares y dice que la venta no está abierta.

1. **Pedir permiso a PayPal.** Su [política de uso aceptable](https://www.paypal.com/cl/legalhub/acceptableuse-full) exige aprobación previa para las monedas
   virtuales de juegos. Conviene contarles que solo compran cosméticos a precio fijo, sin nada al azar. Sin ella pueden limitar la cuenta y retener el dinero.
2. **Crear la aplicación** en developer.paypal.com > Apps & Credentials, en **Live**, con una cuenta de empresa. Da un cliente y un secreto.
3. **Ponerlas en la VPS** y reiniciar el servicio:

   ```bash
   sudo nano /etc/vtuberdex.env
   #   VTUBERDEX_PAYPAL_CLIENTE=...
   #   VTUBERDEX_PAYPAL_SECRETO=...
   sudo systemctl restart vtuberdex
   ```

4. **Poner el aviso** (webhook) en esa misma aplicación, con la dirección `https://vtuberdex.com/api/game/tienda/paypal` y los eventos `Payment capture
   completed`, `denied`, `pending`, `refunded` y `reversed`. Sirve para enterarse de una devolución o de un pago retenido sin que nadie abra la tienda.
5. **Probar** con una compra propia de 5 USD y devolverla desde PayPal: los fragmentos tienen que llegar y después descontarse.

Para probar sin dinero, en tu computador y nunca en la VPS: credenciales de **Sandbox** y `VTUBERDEX_PAYPAL_PRUEBAS=1`.

- **Alguien pagó y no recibió nada:** mantenedor > Juego TCG > Tienda > «Revisar en PayPal». Si PayPal dice que está cobrado, lo entrega.
- **Devolver una compra:** se devuelve en PayPal. Los fragmentos se descuentan solos con el aviso, o al pulsar «Revisar en PayPal». Si ya los
  había gastado, queda debiéndolos y no puede usar sus cosméticos hasta cubrirlos. Una devolución de solo una parte no descuenta nada.
- **Cerrar la venta:** pon `VTUBERDEX_TIENDA_CERRADA=1` y reinicia. Los fragmentos se siguen gastando y PayPal sigue avisando de pagos retenidos y
  devoluciones. No quites las dos credenciales mientras quede alguna compra sin resolver: sin ellas no hay a quién preguntarle.
