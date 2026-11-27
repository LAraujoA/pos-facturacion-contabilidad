# Guía rápida: SQL Server + API mínima

Bro, la idea es esta:

```
index.html / app.js  ──HTTP──▶  API (Node)  ──SQL──▶  SQL Server Express
   (localStorage)                 server/              db/schema.sql
```

El navegador **no se conecta directo a SQL Server**. Por eso va una API en medio.

El front **ya está enchufado**: al cargar trae catálogo, ventas y asientos desde la API; al facturar crea/actualiza el cliente, registra la venta con `sp_RegistrarVenta` y vuelve a sincronizar. Si la API no responde, cae automáticamente al `localStorage` de demostración y el header muestra `API local`.

La URL se configura en:

```
js/api-config.js
```

```js
window.PERLA_API_URL = 'http://localhost:3000';
```

Déjala en `''` si quieres forzar el modo local.

---

## 1. Instalar SQL Server Express + SSMS

1. Descarga e instala **SQL Server Express**:
   https://www.microsoft.com/es-es/sql-server/sql-server-downloads
   - Elige *Basic* / *Custom*, da clic en *Accept* e instala.
   - Anota el nombre de la instancia. Normalmente es:
     ```
     localhost\SQLEXPRESS
     ```

2. Instala **SQL Server Management Studio (SSMS)**:
   https://aka.ms/ssmsfullsetup

3. Abre SSMS → conéctate a:
   ```
   Server name: localhost\SQLEXPRESS
   Authentication: Windows Authentication
   ```

4. Habilita `sa` (para que la API pueda entrar con usuario/contraseña):
   - En SSMS, clic derecho en el servidor → **Properties** → **Security**.
   - Marca **SQL Server and Windows Authentication mode** → OK.
   - Reinicia el servicio (clic derecho en el servidor → **Restart**).
   - Luego: **Security → Logins → sa → Properties**
     - pon contraseña,
     - en **Status** marca **Grant** y **Enabled**.

5. Habilita TCP/IP (importante para Node):
   - Abre **SQL Server Configuration Manager**.
   - **SQL Server Network Configuration → Protocols for SQLEXPRESS** → habilita **TCP/IP**.
   - Doble clic en TCP/IP → pestaña **IP Address** → al final, en **IPAll**, pon:
     ```
     TCP Port = 1433
     ```
     y borra `TCP Dynamic Ports` si tiene algo.
   - Reinicia el servicio de SQL Server.

> Si solo lo usas en tu PC, no necesitas abrir firewall. Si lo vas a usar desde otra máquina, abre el puerto 1433.

---

## 2. Crear la base de datos

El archivo es:

```
db/schema.sql
```

### Opción A: desde SSMS (más fácil)

1. File → Open → File → selecciona `db\schema.sql`.
2. Presiona **F5** (Execute).

Eso crea:
- base `PerlaDeOriente`,
- 10 tablas,
- datos semilla (productos, clientes, cuentas, parámetros, secuencias),
- el procedure `dbo.sp_RegistrarVenta`.

> ⚠️ Ojo: el script empieza con `DROP TABLE IF EXISTS`. Si lo vuelves a correr, borra los datos de prueba. Está pensado para desarrollo, no para producción.

### Opción B: desde terminal

Desde la raíz del repo:

```powershell
sqlcmd -S "localhost\SQLEXPRESS" -U sa -P "TU_PASSWORD" -i db\schema.sql
```

---

## 3. Levantar la API

Revisa que tengas Node 18 o más:

```powershell
node --version
```

Entra a `server/` y copia el ejemplo de configuración:

```powershell
cd server
Copy-Item .env.example .env
notepad .env
```

Ajusta sobre todo esta línea:

```env
DB_PASSWORD=TU_PASSWORD_DE_SA
```

> Si tu `sa` usa `admin123`, pon exactamente `DB_PASSWORD=admin123` en tu `.env`. El `.env.example` es solo plantilla.

Si tu instancia no es la default, también:

```env
DB_SERVER=localhost\SQLEXPRESS
```

> Si usas instancia nombrada, pon `DB_SERVER='localhost\SQLEXPRESS'` con comillas simples para que la barra llegue simple.
> Mejor aún: habilita TCP/IP con puerto fijo 1433 y deja solo `DB_SERVER=localhost`.

Instala dependencias y corre:

```powershell
npm install
npm start
```

Debe salir algo como:

```
[DB] Conectado a localhost/PerlaDeOriente
[API] Escuchando en http://localhost:3000
```

> La raíz `/` solo devuelve un JSON informativo. Para probar SQL usa `/health`.
> Ojo: `[API] Escuchando...` no prueba SQL. La conexión a BD se hace en la primera petición.

---

## 4. Probar que todo responde

En otra terminal de PowerShell:

```powershell
Invoke-RestMethod http://localhost:3000/health
```

Debe devolver `ok: True`, el nombre de la BD y la hora del server.

Catálogo:

```powershell
Invoke-RestMethod http://localhost:3000/api/productos
```

Clientes:

```powershell
Invoke-RestMethod http://localhost:3000/api/clientes
```

Crear una CCF de prueba (cliente 2 es Gran Contribuyente):

```powershell
$body = @{
  tipoDte = '03'
  clienteId = 2
  formaPago = 'cash'
  esSimulado = $true
  items = @(
    @{ productoId = 1; cantidad = 2 }
  )
} | ConvertTo-Json

Invoke-RestMethod -Method Post `
  -Uri http://localhost:3000/api/ventas `
  -Body $body `
  -ContentType 'application/json'
```

Respuesta esperada:

```json
{
  "ok": true,
  "ventaId": 1,
  "numeroControl": "DTE-03-M001P001-000000000000001"
}
```

Ver el asiento contable generado:

```powershell
Invoke-RestMethod http://localhost:3000/api/asientos
```

---

## 5. Qué hace `sp_RegistrarVenta`

Todo en **una sola transacción**. Si algo falla, hace `ROLLBACK` y no queda medio desorden:

1. Valida tipo de documento, forma de pago, cliente y stock.
2. Toma el correlativo de `SecuenciasComprobantes` con `UPDLOCK, HOLDLOCK` → evita duplicados si dos POS facturan al mismo tiempo.
3. Calcula base, IVA 13%, retención 1% (solo CCF + Gran Contribuyente + base ≥ $100).
4. Inserta en `Ventas` con `DteUuid = NEWID()`.
5. Inserta `VentaDetalles` guardando **precio y costo snapshot** (para que facturas viejas no cambien si mañana subes el precio).
6. Descuenta stock y escribe `MovimientosInventario`.
7. Arma el asiento en partida doble:

   | Cuenta | Concepto | Debe | Haber |
   |---|---|---:|---:|
   | 110101 | Caja / tarjeta / por cobrar | Total | |
   | 110503 | Anticipo IVA retenido 1% | Retención | |
   | 510101 | Ventas | | Base |
   | 210701 | Débito fiscal IVA | | IVA |
   | 610101 | Costo de ventas | Costo | |
   | 120101 | Inventarios | | Costo |

8. Confirma con `COMMIT`.

El `NumeroControl` no lo manda el cliente: lo calcula SQL Server con columna computada. Por eso no se puede duplicar.

---

## 6. Endpoints disponibles

| Método | Ruta | Para qué |
|---|---|---|
| GET | `/health` | Probar conexión a BD |
| GET | `/api/productos` | Catálogo activo |
| GET | `/api/clientes` | Clientes + `EsGranContribuyente` |
| POST | `/api/clientes` | Crear/actualizar cliente del ticket → `clienteId` |
| POST | `/api/ventas` | Registrar venta completa → `ventaId`, `numeroControl` |
| GET | `/api/ventas` | Listado de comprobantes |
| GET | `/api/ventas/:id` | Detalle de una venta (cabecera + artículos) |
| GET | `/api/asientos` | Libro diario con sus líneas |

---

## 7. Flujo ya conectado en el front

1. Al cargar, `app.js` llama a `syncFromApi()` y toma catálogo, ventas y asientos de SQL Server.
2. El ticket tiene selector de **forma de pago** (`cash`, `card`, `credit`).
3. Al facturar:
   - `POST /api/clientes` crea o actualiza el cliente (por DUI/NIT) y devuelve `clienteId`;
   - `POST /api/ventas` manda `tipoDte`, `clienteId`, `formaPago`, `plazoCredito` y los ítems con `productoId`/`cantidad`;
   - el SP calcula totales, descuenta stock, genera correlativo y asiento en una sola transacción;
   - `GET /api/ventas/:id` trae el comprobante real para el modal.
4. El `numeroControl` mostrado viene de SQL Server. El UUID y el QR siguen siendo **ilustrativos**.
5. Si la API falla, el POS sigue funcionando con `localStorage` y avisa en el header.
6. El check de **Gran contribuyente** solo aparece en **CCF**; en Factura se oculta porque la retención 1% no aplica.
7. Ya no hay botón **Reiniciar Demo**: para volver al estado inicial en desarrollo, vuelve a ejecutar `db/schema.sql` (recuerda que borra las tablas).

> El comprobante continúa diciendo que es un documento simulado y no un DTE enviado a Hacienda.
