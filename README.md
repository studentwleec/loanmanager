# LoanManager Pro

Sistema completo de administración de préstamos personales con cuotas semanales
(quincenales o mensuales), construido con **Next.js 16 (App Router)**, **React 19**,
**TypeScript**, **Tailwind CSS 4**, **PostgreSQL/Supabase** y **Supabase Auth**.

No es una maqueta: todas las operaciones financieras (préstamos, cuotas, pagos,
anulaciones, renovaciones, gastos e ingresos) se ejecutan mediante funciones
transaccionales de PostgreSQL y quedan registradas en el libro de caja y en la
auditoría.

---

## 1. Funcionalidades

### Panel general
- KPIs en vivo desde PostgreSQL: capital disponible, capital prestado y recuperado,
  ganancias proyectadas y cobradas, dinero pendiente, préstamos activos, clientes,
  cuotas pendientes y atrasadas, cobros del día y del mes, renovaciones disponibles,
  ingreso por contrato y gastos del mes.
- Gráficos con Recharts: cobros de los últimos 7 días y evolución financiera semanal
  (cobrado, capital y ganancia).
- Próximas cuotas, cuotas atrasadas, cobros recientes y resumen contable del mes.

### Clientes
- CRUD completo con código único, nombre, teléfono, dirección, notas, cobrador
  asignado y estado (activo/inactivo).
- Búsqueda, filtros por estado y cobrador, paginación.
- Historial de préstamos, cuotas y pagos; totales de deuda, pagado y balance.

### Préstamos
- Selección de cliente, capital, fecha de entrega, primera fecha de pago, frecuencia,
  número de cuotas, cobrador y notas.
- Valores por defecto configurables (10 % contrato, 30 % ganancia, 10 cuotas, semanal).
- Vista previa en vivo del contrato, ganancia, deuda total, monto entregado y plan de
  cuotas antes de confirmar.
- Generación automática de cuotas con fechas y montos exactos.
- Detalle con cuotas, pagos, progreso, renovación y balance.

### Pagos y recibos
- Pagos totales o parciales por cuota, con método de pago y notas.
- Clave de idempotencia: un doble envío no duplica el cobro.
- Actualiza cuota, préstamo, capital recuperado, ganancia reconocida y caja en una
  sola transacción.
- Recibo con logo, negocio, código único, cliente, préstamo, cuota, monto, balance
  pendiente, fecha y cobrador.
- Descarga en PDF (`@react-pdf/renderer`), impresión y envío por WhatsApp.
- Anulación auditada con motivo: no se borra el pago, se revierte y queda en auditoría.

### Renovaciones
- Disponibles a partir de la cuota mínima configurada (8 por defecto).
- Sugiere el nuevo capital editable; calcula contrato, ganancia, total y desembolso.
- Liquida el saldo anterior, marca el préstamo como renovado, crea el préstamo nuevo
  vinculado y conserva todo el historial.
- Bloquea renovaciones duplicadas y exige confirmación del administrador.

### Contabilidad
- Estado de resultados del período: cobros, capital recuperado, ganancia reconocida,
  ingreso por contrato, otros ingresos, gastos, resultado neto, aportes, desembolsos
  y caja neta.
- Libro de caja con filtros por fecha y tipo, referencia a préstamo/recibo y desglose
  capital / ganancia / contrato.
- Registro de gastos e ingresos; anulación de gastos con motivo y auditoría.

### Reportes
- Préstamos activos, pagados y renovados; cartera y balance pendiente.
- Cobros diarios, semanales o mensuales; capital recuperado y ganancias.
- Gastos (incluye anulados para trazabilidad) y desempeño por cobrador.
- Filtros por rango de fechas y agrupación.
- Exportación a **Excel** (`exceljs`, 4 hojas) y **PDF** (`@react-pdf/renderer`).

### Usuarios y seguridad
- Roles **Administrador** y **Cobrador**; no existe registro público.
- Creación de usuarios, cambio de rol/estado y restablecimiento de contraseña por el
  administrador (service role, solo servidor).
- Perfil propio con actualización de datos y contraseña.
- Protección de rutas en el proxy, guardas de sesión en el servidor (DAL) y políticas
  RLS en la base de datos.

### Configuración
- Identidad del negocio, logo (bucket `branding`), moneda, locale y zona horaria.
- Porcentajes por defecto, cuotas y frecuencia, mínimo de cuotas para renovar.
- Prefijos de códigos (cliente, préstamo, recibo) y texto del recibo.

---

## 2. Fórmulas financieras

El motor trabaja en **centavos enteros** y redondea con regla comercial (mitad hacia
arriba). Los centavos sobrantes se distribuyen en las primeras cuotas para que la suma
sea exactamente igual a la deuda total.

```
contrato        = capital × tasa_contrato        (10 % por defecto)
ganancia        = capital × tasa_ganancia        (30 % por defecto)
total_deuda     = capital + ganancia
desembolso      = capital − contrato
cuota           = total_deuda ÷ número_de_cuotas
```

- Al crear el préstamo, el contrato se reconoce como **ingreso no monetario** en el
  libro (`direction = 'none'`) y el desembolso sale de caja.
- La ganancia **no** se reconoce al crear el préstamo: cada pago se divide
  proporcionalmente entre capital y ganancia, y solo la porción cobrada se reconoce.
- Pagos parciales permitidos; nunca se aceptan sobrepagos.
- No hay recargos automáticos por atraso.

---

## 3. Requisitos

- Node.js 20 o superior (probado con Node 26) y npm.
- Un proyecto **Supabase** (PostgreSQL + Auth + Storage).

---

## 3.1 Inicio rápido: SQLite en desarrollo (sin Supabase)

Para probar la aplicación completa sin crear un proyecto Supabase:

```bash
npm install
npm run dev
```

`npm run dev` arranca Next.js con `DEV_DB=sqlite` y crea automáticamente la base
de datos local en **`.data/loanmanager.db`**.

- **Cuenta inicial:** `admin@loanmanager.local` / `admin1234`
- Puedes cambiarla antes del primer arranque con `DEV_ADMIN_EMAIL`,
  `DEV_ADMIN_PASSWORD` y `DEV_ADMIN_NAME`.
- Para reiniciar los datos: detén el servidor y borra la carpeta `.data/`.
- Los logos subidos se guardan en `public/uploads/`.
- Para desarrollar contra Supabase (por ejemplo, para probar RLS), usa
  `npm run dev:supabase` con `.env.local` configurado.

> `npm start` y el despliegue usan Supabase/PostgreSQL. SQLite es solo para
> desarrollo local. El archivo `.data/` está excluido de Git.

La lógica financiera del modo SQLite (cuotas, pagos, sobrepagos, idempotencia y
renovaciones) está cubierta por `tests/dev/sqlite.test.ts`.

---

## 4. Instalación paso a paso (Supabase / producción)

### 4.1 Dependencias

```bash
npm install
```

### 4.2 Crear el proyecto en Supabase

1. Entra a <https://supabase.com/dashboard> y crea un proyecto.
2. Guarda la **Project URL**, la **anon key** y la **service_role key** desde
   *Project Settings → API*.

### 4.3 Aplicar las migraciones

Las migraciones están en `supabase/migrations/` y deben ejecutarse **en orden**:

| Archivo | Contenido |
| --- | --- |
| `0001_schema.sql` | Enums, tablas, restricciones, índices, vistas y triggers |
| `0002_functions.sql` | RPC transaccionales, reportes y métricas |
| `0003_rls.sql` | Row Level Security, políticas y permisos |
| `0004_seed.sql` | Roles y configuración inicial (sin datos de ejemplo) |
| `0005_storage.sql` | Bucket `branding` y políticas del logo |

**Opción A — SQL Editor (sin CLI):** abre cada archivo en orden y ejecútalo completo
en el editor SQL de Supabase.

**Opción B — Supabase CLI:**

```bash
supabase init          # solo si el proyecto aún no tiene supabase/config.toml
supabase link --project-ref TU_PROJECT_REF
supabase db push
```

> `0005_storage.sql` crea el bucket público `branding` para el logo del negocio.

### 4.4 Variables de entorno

```bash
cp .env.example .env.local
```

Completa en `.env.local`:

```ini
NEXT_PUBLIC_SUPABASE_URL=https://tu-proyecto.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...   # solo servidor, nunca en el cliente
APP_TIMEZONE=America/Santo_Domingo
```

La `service_role` se usa únicamente en el servidor para crear usuarios y el bootstrap.
Nunca la prefijes con `NEXT_PUBLIC_`.

### 4.5 Crear el primer administrador

> Solo para Supabase. En el modo SQLite de `npm run dev` el administrador se crea
> automáticamente.

```bash
npm run bootstrap -- --email=admin@negocio.com --password=Secreta123 --name="Ana Pérez"
```

También puedes usar `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_PASSWORD`,
`BOOTSTRAP_ADMIN_NAME` y `BOOTSTRAP_ADMIN_PHONE`. Si el usuario de auth ya existe, el
script lo reutiliza, actualiza la contraseña y lo promueve a administrador activo.

### 4.6 Ejecutar

```bash
npm run dev        # desarrollo → http://localhost:3000
npm run build      # build de producción
npm start          # servidor de producción
```

Inicia sesión en `/login`. No hay registro público: los cobradores se crean desde
**Usuarios** con una cuenta de administrador.

---

## 5. Pruebas y calidad

```bash
npm test           # 55 pruebas: 28 unitarias + 24 SQL + 3 del modo SQLite
npm run test:db    # solo integración con PGlite (PostgreSQL embebido)
npm run typecheck  # TypeScript estricto
npm run lint       # ESLint
npm run build      # build de producción
```

La integración usa `@electric-sql/pglite` para ejecutar las migraciones reales y
verificar: generación de cuotas, restricciones, RLS, pagos, idempotencia, sobrepagos,
anulaciones, renovaciones, P&L, reportes y dashboard. No requiere Supabase para correr.

---

## 6. Estructura del proyecto

```
loanmanager/
├── scripts/
│   ├── bootstrap-admin.ts        # crea el primer administrador (Supabase)
│   └── dev.mjs                   # npm run dev con SQLite local
├── supabase/migrations/          # esquema, RPC, RLS, seed y storage
├── src/
│   ├── app/
│   │   ├── (app)/                # rutas autenticadas
│   │   │   ├── dashboard/  clientes/  prestamos/  pagos/
│   │   │   ├── recibos/  renovaciones/  contabilidad/
│   │   │   ├── reportes/  usuarios/  configuracion/  perfil/
│   │   │   ├── layout.tsx        # shell con sidebar y topbar
│   │   │   ├── error.tsx  loading.tsx
│   │   ├── actions/              # server actions (mutaciones)
│   │   ├── api/                  # PDF de recibos y exportaciones
│   │   ├── login/  forgot-password/  reset-password/  auth/
│   │   └── setup/                # ayuda si faltan credenciales
│   ├── components/               # UI, gráficos, shell, formularios
│   └── lib/
│       ├── finance/              # dinero, préstamos, prorrateo, renovación, fechas
│       ├── dev/                  # backend SQLite para npm run dev
│       ├── data/                 # consultas de servidor (RLS/SQLite)
│       ├── pdf/                  # documentos PDF
│       ├── supabase/             # clientes server/browser/admin/sesión
│       ├── auth.ts               # requireUser / requireAdmin
│       ├── constants.ts  types.ts  display.ts  utils.ts
├── tests/                        # unitarias y de integración SQL
```

---

## 7. Modelo de datos

Tablas principales: `roles`, `users`, `clients`, `loans`, `installments`, `payments`,
`renewals`, `expenses`, `cash_movements`, `audit_logs`, `business_settings`.

- Dinero en `numeric(14,2)`; identificadores `uuid`; fechas `date`/`timestamptz`.
- Restricciones `check`, claves foráneas e índices para búsquedas y reportes.
- Vistas con `security_invoker = true`: `v_loans`, `v_installments`, `v_payments`,
  `v_cash_movements`, `v_renewals`, `v_audit_logs`.
- Códigos únicos por año: cliente (`CLI-00001`), préstamo (`P-2026-00001`) y recibo
  (`REC-2026-000001`), generados de forma segura ante concurrencia.

Operaciones críticas expuestas como RPC `security definer` con validación de rol:
`create_loan`, `register_payment`, `void_payment`, `renew_loan`, `create_expense`,
`void_expense`, `register_income`. Las escrituras directas a tablas financieras están
revocadas o restringidas.

---

## 8. Roles y permisos

| Acción | Administrador | Cobrador |
| --- | :---: | :---: |
| Ver/crear/editar clientes | ✅ | solo lectura de sus asignados |
| Crear préstamos y renovar | ✅ | ❌ |
| Registrar pagos | ✅ | ✅ (solo préstamos asignados) |
| Anular pagos/gastos | ✅ | ❌ |
| Ver cuotas y recibos | ✅ | ✅ (solo los suyos) |
| Contabilidad y reportes | ✅ | ❌ |
| Usuarios y configuración | ✅ | ❌ |

La autorización se aplica en tres capas: proxy de rutas, guardas del servidor y RLS de
PostgreSQL. Nunca se confía solo en la interfaz.

---

## 9. Despliegue

### Vercel (recomendado)

1. Importa el repositorio en Vercel.
2. Configura las variables de entorno del paso 4.4 (incluida `SUPABASE_SERVICE_ROLE_KEY`).
3. Build command `npm run build`; framework Next.js.
4. En Supabase → *Authentication → URL Configuration*, agrega el dominio de producción
   como **Site URL** y en **Redirect URLs** (`https://tu-dominio/auth/confirm`).
5. Aplica las migraciones en el proyecto de producción antes del primer acceso.
6. Ejecuta el bootstrap apuntando a producción (`npm run bootstrap -- ...`).

### Otros entornos

Cualquier host con Node 20+ puede ejecutar `npm run build && npm start`. Usa HTTPS y
mantén la service role solo en el servidor.

### Copias de seguridad

Activa los backups automáticos del proyecto Supabase (o `pg_dump` programado). Los
registros financieros no se eliminan desde la app: se anulan con motivo y auditoría.

---

## 10. Notas de seguridad

- Sin registro público ni credenciales en el frontend.
- Sesiones gestionadas con `@supabase/ssr`; refresco en el proxy y validación en el DAL.
- Validación en formularios, en server actions (Zod) y en la base de datos.
- Pagos idempotentes y transaccionales; sobrepagos rechazados.
- Anulaciones y ajustes documentados en `audit_logs`; nada se borra en silencio.
- Cabeceras de seguridad configuradas en `next.config.ts`.

Si faltan las credenciales de Supabase, la app no falla: redirige a `/setup` con las
instrucciones de configuración.

---

## 11. Solución de problemas

| Síntoma | Causa / solución |
| --- | --- |
| Redirige siempre a `/setup` | Faltan `NEXT_PUBLIC_SUPABASE_URL` o la anon key en `.env.local`. |
| «No se pudo crear el usuario» | Falta `SUPABASE_SERVICE_ROLE_KEY` o el correo ya existe. |
| El logo no aparece en PDF | Usa PNG/JPG/WEBP; el bucket `branding` debe existir (`0005_storage.sql`). |
| No llega el correo de recuperación | Configura SMTP/email en Supabase Auth. |
| Error de permisos al cobrar | El cobrador solo puede cobrar préstamos asignados (RLS). |
| Las cuotas no suman el total | Ejecuta las pruebas: el reparto de centavos está cubierto por `npm test`. |

---

© LoanManager Pro · Hecho para gestión de cartera con cuotas semanales.
