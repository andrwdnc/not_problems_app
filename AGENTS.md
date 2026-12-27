# AGENTS.md — Instrucciones y Arquitectura para el Agente de Desarrollo AI

Este documento es la guía definitiva de desarrollo para cualquier Agente de Inteligencia Artificial (Codex, Cursor, opencode, Claude Code, etc.) que trabaje en esta base de código. Define la arquitectura, reglas de negocio, estándares de código SOLID, sistema de diseño y convenciones del proyecto.

> **Documentos relacionados:**
> - `docs/spec.md` — Especificación funcional completa: modelo de datos detallado, reglas de negocio y diseño de las 5 pantallas, con mockups en `docs/mockups/`.
> - Este archivo define **CÓMO** trabajar; la spec define **QUÉ** construir. Ante cualquier conflicto, prevalecen las reglas de negocio de la §8 de este archivo.

---

## 1. Visión General del Proyecto

Aplicación web mobile-first **Nest — Tu espacio financiero compartido** (2 usuarios).
- **Objetivo:** Gestionar sueldos, un porcentaje compartido de aportación a una cuenta común, gastos comunes y balance mensual (aportado / gastado / disponible).
- **En evolución:** la app está orientada a compartir gastos entre dos usuarios y evolucionará hacia el **control de gastos individuales**. Mantén el lenguaje de la interfaz y del código **neutral** (consulta `src/literals/`) para no anclar la UI al concepto de "pareja".
- **Filosofía de Código:** Clean Architecture + Principios SOLID, tipado estricto con TypeScript, desacoplamiento de la lógica de negocio respecto a la UI y la base de datos.

---

## 2. Stack Tecnológico y Entorno

| Capa | Tecnología | Función |
|---|---|---|
| **Framework** | Next.js 14+ (App Router) | React Server Components (RSC) + Server Actions |
| **Lenguaje** | TypeScript | Tipado estricto (`noImplicitAny: true`, `strict: true`) |
| **Base de Datos** | Supabase (Postgres) | Persistencia |
| **Autenticación** | Propia (username + bcrypt + cookie) | Login por nombre de usuario + contraseña hasheada, sesión en cookie HTTP-only firmada (HMAC-SHA256) |
| **ORM** | Drizzle ORM | Schema SQL explícito y consultas desacopladas |
| **Validación** | Zod | Validación de entradas en Server Actions y formularios |
| **Estilos** | Tailwind CSS v4 | Utility-first con tokens de diseño personalizados (`@theme`) |
| **Iconos** | Lucide React | Iconografía técnica simple y limpia |
| **Testing** | Vitest | Tests unitarios de las reglas puras del dominio |

---

## 3. Arquitectura del Proyecto (Clean Architecture)

El proyecto sigue una adaptación de **Clean Architecture** para Next.js App Router para garantizar mantenibilidad, testabilidad y separación estricta de responsabilidades.

```text
src/
├── app/                        # Capa de Presentación / Rutas (Next.js App Router)
│   ├── (auth)/                 # Rutas de autenticación (Login, Signup)
│   ├── (app)/[cuenta]/         # ÁRBOL ÚNICO de la app: 9 rutas × 2 áreas. El segmento
│   │   │                       #   dinámico `[cuenta]` ES la variante (conjunta |
│   │   │                       #   individual): /conjunta/inicio, /individual/gastos, …
│   │   ├── layout.tsx          # Valida el segmento, sesión, cabecera y BottomNav
│   │   ├── inicio/             # Cada pantalla existe UNA sola vez
│   │   ├── gastos/             # (+ nuevo, [id], previstos, deudas)
│   │   ├── aportar/
│   │   └── historico/          # (+ [id] detalle de mes)
│   ├── layout.tsx              # Layout principal con navegación inferior móvil
│   └── globals.css             # Estilos globales y tokens Tailwind v4 (@theme)
├── presenters/                 # Presenters de área: contrato `ContextoCuenta` con un
│   │                           #   método-vista por pantalla y DOS implementaciones
│   │                           #   (conjunta.ts / individual.ts) seleccionadas por la
│   │                           #   tabla `ADAPTADORES_CUENTA` (OCP). Las páginas únicas
│   │                           #   piden su contexto aquí; añadir un área = añadir una fila.
├── vistas/                     # Modelos de vista (`Vista*`, contratos de presentación)
│   │                           #   compartidos por pantallas y presenters, y los
│   │                           #   derivadores puros que los construyen
│   │                           #   (derivarDetalleMesVista, mapearGastosAnualesAVista…)
├── components/                 # Componentes UI
│   ├── ui/                     # Componentes atómicos/reutilizables (Button, Card, Input, Badge)
│   ├── features/               # Componentes ligados a casos de uso (p.ej. AnilloProgreso, GastosList)
│   │   └── pantallas/          # `Pantalla*`: el markup de cada pantalla, UNO para las dos áreas
│   └── layout/                 # Layouts específicos y Navegación Inferior
├── domain/                     # Capa del Dominio (Lógica de Negocio Pura)
│   ├── entities/               # Tipos e interfaces del dominio (Mes, Usuario, Gasto, Aportacion)
│   ├── ports/                  # Puertos: interfaces de repositorio (contratos a implementar por infra)
│   ├── rules/                  # Reglas de negocio puras (CalculadoraAportacion, VentanaEdicionGastos, GastosRecurrentes, LimiteIntentosAuth)
│   └── value-objects/          # Objetos de valor (ImporteMoneda, Porcentaje, Categoria)
├── infrastructure/             # Capa de Infraestructura (DB & Servicios Externos)
│   ├── db/                     # Drizzle Schema, conexión lazy (getDb) y migraciones
│   ├── repositories/           # Implementación Drizzle de los puertos del dominio (DIP)
│   ├── audit/                  # Helper de auditoría (auditarMovimiento)
│   ├── config.ts               # Configuración validada con Zod (getConnectionUrl, getAuthSecret, esProduccion)
│   └── errores-postgres.ts     # Traducción de SQLSTATE a conceptos del dominio (esEspacioCompleto)
├── server-actions/             # Casos de Uso / Controladores (Server Actions de Next.js)
│   ├── gastos-actions.ts       # Acciones relativas a gastos (crear, editar, eliminar)
│   ├── aportaciones-actions.ts # Acciones de sueldo y porcentaje
│   ├── auth-actions.ts         # Acciones de login/signup/logout (coste constante + rate limit)
│   ├── limite-intentos.ts      # Rate limiting de auth (Postgres, claves HMAC, degrada a permitir)
│   ├── meses-actions.ts        # Apertura y generación automática de meses
│   ├── queries.ts              # Resumen del mes actual (conjunta)
│   ├── individual-queries.ts   # Resúmenes del área individual (owner-first)
│   ├── historico-queries.ts    # Consultas del histórico de meses
│   ├── revalidacion.ts         # revalidarPantallas(variante, pantallas): cero rutas hardcodeadas
│   └── schemas/                # Esquemas de validación Zod (auth, gasto, aportacion)
├── server/auth/                # Autenticación de servidor (getCurrentUser, getCurrentUserId)
├── literals/                   # Textos centralizados de la interfaz (namespace por área)
├── middleware.ts               # Protección de rutas (Edge runtime, Web Crypto): matcher
│                               #   /conjunta/:path* e /individual/:path*
└── lib/                        # Utilidades y Helper Functions
    ├── session/                # Sesión propia (cookie HTTP-only firmada HMAC-SHA256)
    ├── formatters/             # Formateadores de moneda (EUR), fechas y porcentajes
    ├── cuenta.ts               # FUENTE ÚNICA del esquema de URLs por área (segmentos,
    │                           #   rutas del nav, helpers rutaX(variante), VarianteCuenta)
    └── utils.ts                # Merge de clases Tailwind (cn) y helpers generales
```

> **Un árbol de rutas, dos áreas (NAV-1):** las 9 pantallas de la app existen **una sola vez** bajo `src/app/(app)/[cuenta]/`. El segmento dinámico de la URL es la variante de cuenta (`conjunta` | `individual`); el layout lo valida (404 ante cualquier otro valor) y cada página resuelve sus datos con `adaptadorDeCuenta(segmento)` (`src/presenters/`). **PROHIBIDO** duplicar una pantalla en una carpeta por área, hardcodear rutas fuera de `src/lib/cuenta.ts`, o redefinir `VarianteCuenta` fuera de ese módulo. La paridad entre áreas está garantizada por el contrato `ContextoCuenta` (TypeScript) y por los guards (`arquitectura.test.ts`, `paridad-componentes.test.ts`, `cuenta.test.ts`, `presenters/index.test.ts`).


> **Convención obligatoria de literales:** todo texto visible de la interfaz y los mensajes de validación deben vivir en `src/literals/` (importado como `literalesX`), **nunca** hardcodeado en un componente o server action. Incluye los marcadores de formato neutros (`formatos.vacio`, `formatos.sufijoEuro`, `formatos.importeEjemplo`) y etiquetas de accesibilidad (`app.cargando`). Esto mantiene la UI neutra y lista para la futura evolución individual.

> **Configuración centralizada:** el acceso a variables de entorno pasa siempre por `src/infrastructure/config.ts` (validado con Zod), nunca por `process.env` directo en el cuerpo de funciones.

---

## 4. Aplicación de Principios SOLID

El agente **DEBE** respetar estrictamente los siguientes principios al generar o refactorizar código:

### S — Single Responsibility Principle (SRP)
- **Componentes React (`/components`):** Solo se encargan del renderizado visual y eventos de usuario. No ejecutan lógica SQL ni calculan reglas financieras complejas.
- **Server Actions (`/server-actions`):** Actúan como orquestadores de casos de uso (validador Zod -> invocar regla de dominio -> guardar en repositorio -> registrar auditoría -> revalidar path).
- **Reglas del Dominio (`/domain/rules`):** Funciones puras que reciben datos y devuelven cálculos o booleanos de permiso. No dependen de Next.js ni de Drizzle.

### O — Open/Closed Principle (OCP)
- Las reglas con estados o variantes están declaradas como **tablas de reglas** (datos) en lugar de cadenas `if/else`. Ejemplo: `VentanaEdicionGastos` decide el estado de cada mes mediante una tabla `REGLAS` + `PERMISOS`; añadir un nuevo estado (p. ej. "solo_altas hasta el día 10") significa añadir una entrada en su tabla, sin modificar la función.
- **Áreas de cuenta:** las 9 pantallas existen una sola vez y el contexto de cada área lo resuelve la tabla `ADAPTADORES_CUENTA` (`src/presenters/index.ts`); soportar una variante nueva de cuenta significa añadir una fila a esa tabla que implemente `ContextoCuenta`, no duplicar el árbol de rutas.

### L — Liskov Substitution Principle (LSP)
- Las capas de infraestructura implementan las interfaces declaradas en `src/domain/ports/repositories.ts`. Se debe poder sustituir un repositorio de Drizzle por un mock en tests unitarios sin romper la aplicación.

### I — Interface Segregation Principle (ISP)
- No pasar objetos gigantes a los componentes visuales. Si un componente solo necesita el `importe` y la `categoria` de un gasto, su `props` debe requerir únicamente esos campos.
- El usuario canónico de dominio es público (`{ id, username }`). Las credenciales (`passwordHash`) son internas de la autenticación (`UsuarioConCredenciales`) y **nunca** deben llegar a la capa de presentación.

### D — Dependency Inversion Principle (DIP)
- Los contratos de persistencia se declaran en el dominio (`src/domain/ports/repositories.ts`) y las Server Actions, queries y páginas dependen de esas abstracciones. La infraestructura (`infrastructure/repositories`) **implementa** esos puertos y los re-exporta por conveniencia (DIP).
- Las Server Actions no deben importar directamente librerías o SQL crudo en medio de la función. Deben apoyarse en los repositorios (`infrastructure/repositories`) y en la capa de configuración (`infrastructure/config.ts`) para las variables de entorno (incluido `esProduccion()`, nunca `process.env.NODE_ENV` suelto).
- Todo texto visible de la interfaz y de validación se importa desde `src/literals/`, manteniendo la UI desacoplada de valores hardcodeados.

---

## 5. Reglas de Negocio Inviolables (Domain Constraints)

El Agente de IA debe velar por que estas reglas se cumplan al 100%:

1. **Porcentaje Único y Compartido:**
   - `meses.porcentaje` es un valor **único para todo el mes** que aplica por igual a los dos usuarios.
   - **PROHIBIDO** crear campos de porcentaje por usuario o tarjetas con porcentajes distintos.
   - **Rango acordado [10, 90]:** ninguna de las dos cuentas puede quedarse con menos del 10 % del sueldo del mes (como compartido + individual = 100, el máximo de cualquier lado es el 90 %). Lo fija `validarPorcentaje` (`src/domain/value-objects/Porcentaje.ts`).
   - **Traducción del input individual (punto único):** el formulario `/individual/aportar` pide **el porcentaje propio**, pero la columna almacena el compartido. La inversión `compartido = 100 − individuo` ocurre **una sola vez, en el servidor** (`fijarPorcentajeIndividual`, vía `calcularPorcentajeCompartido`); el cliente manda el valor tal cual. La lectura re-deriva el complemento solo para mostrar. Teclear 45 en la individual → almacena 55 → la individual muestra 45 y la conjunta 55.

2. **Inmutabilidad del Porcentaje; edición de Sueldo y Presupuesto:**
   - Una vez fijado y guardado, el `porcentaje` del mes **no se puede editar ni borrar** (marca visual 🔒).
   - El `sueldo` y el `presupuesto` de gastos **sí se pueden editar**, pero **solo del mes actual** y en **las dos cuentas** (conjunta e individual, con la misma UI y las mismas reglas). Al cambiar el sueldo se recalcula `importe_aportado` y se refleja en toda la app (aportado, ahorro, anillo, histórico). La edición está cubierta por `editarSueldo`/`editarPresupuesto` (conjunta) y `editarSueldoIndividual`/`editarPresupuestoIndividual` (individual), que verifican que el mes sea el actual antes de escribir.

3. **Cálculo Automático de `importe_aportado`:**
   - `importe_aportado = sueldo * (porcentaje / 100)`.
   - Se debe calcular y persistir de forma reactiva en el momento en que **ambos datos estén presentes** en la base de datos (sea cual sea el orden de registro).

4. **Regla de Ventana de Gracia para Gastos:**
   - **Mes actual:** Gastos totalmente editables y eliminables.
   - **Mes anterior (hasta el día 5 inclusive):** Editable, eliminable y admite gastos nuevos.
   - **Mes anterior (a partir del día 6):** Congelado. Solo se permiten **altas nuevas** (olvidos).
   - **Hace 2 meses o más:** Completamente congelado (solo lectura).
   - *Nota:* La fecha del gasto (`fecha_gasto`) determina a qué mes pertenece, no el día de su registro.

5. **Auditoría Obligatoria (`historico_movimientos`):**
   - Toda creación, edición o eliminación de un registro (`meses`, `aportaciones`, `gastos`) debe escribir una entrada de auditoría guardando: `usuario_id`, `entidad`, `entidad_id`, `accion`, `valor_anterior`, `valor_nuevo` y `fecha`.

6. **Generación Automática de Mes:**
   - El día 1 de cada mes se debe inicializar el nuevo registro en `meses` y duplicar automáticamente los gastos marcados como `es_recurrente = true` del mes anterior.

7. **Máximo 2 Usuarios (garantizado en base de datos):**
   - El trigger `usuarios_max_2` (ver `scripts/migrate-auth-seguridad.ts`) es la **garantía**: comprueba y permite el `INSERT` en la misma transacción, serializados con `pg_advisory_xact_lock`.
   - El `count()` de `signup` es solo un *fast-fail* de interfaz. **PROHIBIDO** presentarlo como la garantía o eliminar el trigger pensando que la aplicación ya lo cubre.
   - Al añadir un usuario por otra vía (script, seed, SQL manual), revisa que esa vía **sí** queda sujeta al límite: el trigger solo cubre `INSERT` sobre `public.usuarios`.

8. **Coste Constante en el Login:**
   - `login` **SIEMPRE** ejecuta `bcrypt.compare`. Si el usuario no existe, el hash se sustituye por `HASH_SENUELO` (`src/lib/session/hashSenuelo.ts`).
   - **PROHIBIDO** reintroducir un retorno temprano antes del `compare`: crea un oráculo de temporización que permite enumerar las cuentas registradas. Cubierto por `src/server-actions/auth-actions.test.ts`.

9. **Deudas fuera del balance mensual:**
   - `deudas` no tiene `mes_id` ni relación con `gastos`: **PROHIBIDO** sumarla en aportado/gastado/ahorro, en el anillo o en el histórico.
   - El estado se deriva de `fecha_pago` (`null` = pendiente); no se añade un booleano que pueda contradecirla. `fecha_pago` nunca es anterior a `fecha_deuda` (validación + `CHECK`).
   - El cobro es de un toque con la fecha local del dispositivo; la app solo muestra las pendientes. Las cobradas quedan en base de datos (`fecha_pago`) para consulta, sin apartado en la interfaz. Editar y eliminar siguen disponibles.
   - Dueño: `usuario_id = null` en la conjunta; el de la sesión en la individual (owner-first, esquemas `.strict()`). Se audita en `historico_movimientos` con `entidad = 'deudas'`.

---

## 5.1 Invariantes de Seguridad

Aplican a `login` y a `signup`:

1. **Límite de intentos obligatorio.** Cualquier acción nueva que autentique debe pasar por `estaBloqueadoPorIntentos(accion, username)` (`src/server-actions/limite-intentos.ts`) **antes** de tocar la base de datos o de gastar CPU en bcrypt.
2. **El límite de intentos es una TABLA**, no constantes sueltas en la Server Action: se declara en `src/domain/rules/LimiteIntentosAuth.ts`. Añadir una acción protegida = añadir una fila.
3. **La respuesta al bloquear es indistinguible** del error de credenciales. **PROHIBIDO** introducir un literal tipo "demasiados intentos": confirmaría que la cuenta existe y de cuándo puede volver a probarse.
4. **El estado del contador va en Postgres**, nunca en memoria. El despliegue es serverless y multi-instancia: un `Map` daría un límite real tantas veces como instancias haya.
5. **Las claves del contador son digests HMAC con `AUTH_SECRET`.** **PROHIBIDO** almacenar usernames o IPs en claro.
6. **Degradar a permitir, nunca a bloquear**, si el contador no está disponible. Ver el comentario de `estaBloqueadoPorIntentos`: el modo cerrado convertiría un fallo operativo en una caída total de la app.
7. **Propietario desde la sesión.** En el área individual el `usuarioId` se deriva **siempre** de la sesión; los esquemas Zod son `.strict()` y rechazan un `usuarioId`/`mesId` del cliente. **PROHIBIDO** "simplificar" aceptando el id del cliente.
8. **Ningún SQLSTATE llega a la capa de presentación.** Traducir con `esEspacioCompleto` (`src/infrastructure/errores-postgres.ts`) y devolver el literal de negocio.
9. **Los advisories y la deuda de seguridad aceptada** están en `docs/security.md`. Antes de añadir una dependencia que afecte al runtime, actualizarlo. No retomar decisiones ya documentadas sin revisar ese archivo.

---

## 6. Sistema de Diseño y Frontend Rules

### 6.1 Paleta de Colores (Tokens Tailwind CSS v4)

El proyecto usa **Tailwind CSS v4**: no existe `tailwind.config.ts`; los tokens se definen con `@theme` en `src/app/globals.css`:

```css
@import "tailwindcss";

@theme {
  --color-brand-navy: #0F172A;       /* Cabeceras, tarjetas de total, títulos principales */
  --color-brand-primary: #2563EB;    /* Botones principales, acentos, cifra "Aportado" */
  --color-brand-sky: #60A5FA;        /* Elementos secundarios */
  --color-brand-pale: #EFF6FF;       /* Fondos suaves, chips inactivos */
  --color-brand-bg: #F8FAFC;         /* Fondo general de la app */
  --color-brand-surface: #FFFFFF;    /* Tarjetas / Contenedores */
  --color-brand-ink: #0F172A;        /* Texto principal */
  --color-brand-muted: #56687A;      /* Texto secundario / Etiquetas */
  --color-brand-border: #E2E8F0;     /* Bordes suaves */

  --color-financial-positive: #10B981;    /* Verde: Exclusivo dinero a favor / Ahorro */
  --color-financial-positiveBg: #ECFDF5;  /* Fondo verde suave */
  --color-financial-negative: #EF4444;    /* Coral: Exclusivo dinero gastado / Déficit */
  --color-financial-negativeBg: #FEF2F2;  /* Fondo coral suave */
  --color-financial-amber: #F59E0B;       /* Ámbar: Estado "editable hasta el día 5" */
}
```

Consumo como utilidades: `bg-brand-navy`, `text-financial-negative`, `bg-financial-positiveBg`, etc. Los tokens vigentes viven siempre en `src/app/globals.css` y se documentan en `DESIGN.md`; esta tabla es una copia de referencia y debe actualizarse con ellos.

> **REGLA DE COLOR:** `financial.positive` (verde) y `financial.negative` (coral) están **estrictamente reservados para significado financiero**. Nunca usarlos como decoración general.

### 6.2 Tipografía y Números
- **Texto General:** Inter, Manrope o `sans-serif`.
- **Cifras Monetarias (Sueldos, Gastos, Totales):** **OBLIGATORIO** usar tipografía monoespaciada (`font-mono` / `JetBrains Mono` / `font-numeric: tabular-nums`). Esto garantiza alineación perfecta y claridad auditables.

### 6.3 Pautas de Layout Mobile-First
- Diseñado para móvil (390px - 430px de ancho base).
- Tarjetas con esquinas amplias (`rounded-2xl` o `rounded-3xl`, ~18px–28px).
- Navegación fija en la parte inferior (Bottom Navigation Bar) con 4 ítems: `Inicio`, `Gastos`, `Aportar`, `Histórico`.
- Botón flotante de acción rápida (+) en la pantalla de Gastos, accesible con el pulgar.

---

## 7. Esquema de Base de Datos (Drizzle ORM Guidelines)

Al definir o consultar con Drizzle (schema real en `src/infrastructure/db/schema.ts`):

```typescript
import { sql } from 'drizzle-orm';
import { pgEnum, pgTable, uuid, text, integer, numeric, timestamp, date, boolean, jsonb, uniqueIndex, bigint, index, check } from 'drizzle-orm/pg-core';

export const categoriaEnum = pgEnum('categoria_enum', [
  'Ocio', 'Alimentacion', 'Vivienda', 'Transporte', 'Viajes', 'Salud', 'Otros',
]);

export const usuarios = pgTable('usuarios', {
  id: uuid('id').primaryKey().defaultRandom(),
  username: text('username').notNull(),
  passwordHash: text('password_hash').notNull(),
}, (table) => [
  uniqueIndex('usuarios_username_unique').on(table.username),
]);

export const meses = pgTable('meses', {
  id: uuid('id').primaryKey().defaultRandom(),
  anio: integer('anio').notNull(),
  mes: integer('mes').notNull(),
  porcentaje: numeric('porcentaje', { precision: 5, scale: 2, mode: 'number' }),
  porcentajeFijadoPor: uuid('porcentaje_fijado_por').references(() => usuarios.id),
  porcentajeFechaRegistro: timestamp('porcentaje_fecha_registro', { withTimezone: true }),
  presupuesto: bigint('presupuesto', { mode: 'number' }), // céntimos; único, editable en el mes actual
  presupuestoFijadoPor: uuid('presupuesto_fijado_por').references(() => usuarios.id),
  presupuestoFechaRegistro: timestamp('presupuesto_fecha_registro', { withTimezone: true }),
  fechaApertura: timestamp('fecha_apertura', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  uniqueIndex('meses_anio_mes_unique').on(table.anio, table.mes),
]);

export const aportaciones = pgTable('aportaciones', {
  id: uuid('id').primaryKey().defaultRandom(),
  mesId: uuid('mes_id').references(() => meses.id).notNull(),
  usuarioId: uuid('usuario_id').references(() => usuarios.id).notNull(),
  sueldo: bigint('sueldo', { mode: 'number' }).notNull(), // céntimos
  importeAportado: bigint('importe_aportado', { mode: 'number' }), // céntimos
  fechaRegistro: timestamp('fecha_registro', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  uniqueIndex('aportaciones_mes_usuario_unique').on(table.mesId, table.usuarioId),
]);

export const gastos = pgTable('gastos', {
  id: uuid('id').primaryKey().defaultRandom(),
  mesId: uuid('mes_id').references(() => meses.id).notNull(),
  categoria: categoriaEnum('categoria').notNull(),
  detalle: text('detalle').notNull(),
  importe: bigint('importe', { mode: 'number' }).notNull(), // céntimos
  fechaGasto: date('fecha_gasto', { mode: 'string' }).notNull(),
  esRecurrente: boolean('es_recurrente').default(false).notNull(),
  gastoRecurrenteOrigenId: uuid('gasto_recurrente_origen_id'),
  creadoPor: uuid('creado_por').references(() => usuarios.id).notNull(),
  fechaCreacion: timestamp('fecha_creacion', { withTimezone: true }).defaultNow().notNull(),
});

export const deudas = pgTable('deudas', {
  id: uuid('id').primaryKey().defaultRandom(),
  usuarioId: uuid('usuario_id').references(() => usuarios.id), // null = conjunta
  deudor: text('deudor').notNull(),
  detalle: text('detalle').notNull(),
  importe: bigint('importe', { mode: 'number' }).notNull(), // céntimos
  fechaDeuda: date('fecha_deuda', { mode: 'string' }).notNull(),
  fechaPago: date('fecha_pago', { mode: 'string' }), // null = pendiente
  creadoPor: uuid('creado_por').references(() => usuarios.id).notNull(),
  fechaCreacion: timestamp('fecha_creacion', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  index('deudas_usuario_idx').on(table.usuarioId),
  index('deudas_usuario_fecha_pago_idx').on(table.usuarioId, table.fechaPago),
  check('deudas_importe_positivo', sql`${table.importe} > 0`),
  check(
    'deudas_fecha_pago_posterior',
    sql`${table.fechaPago} IS NULL OR ${table.fechaPago} >= ${table.fechaDeuda}`,
  ),
]);

export const accionEnum = pgEnum('accion_enum', ['crear', 'editar', 'eliminar']);
export const entidadEnum = pgEnum('entidad_enum', ['meses', 'aportaciones', 'gastos', 'pagos_previstos', 'gastos_individuales', 'presupuestos_individuales', 'deudas']);

export const historicoMovimientos = pgTable('historico_movimientos', {
  id: uuid('id').primaryKey().defaultRandom(),
  usuarioId: uuid('usuario_id').references(() => usuarios.id).notNull(),
  entidad: entidadEnum('entidad').notNull(),
  entidadId: uuid('entidad_id').notNull(),
  accion: accionEnum('accion').notNull(),
  valorAnterior: jsonb('valor_anterior'),
  valorNuevo: jsonb('valor_nuevo'),
  fecha: timestamp('fecha', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  index('historico_usuario_idx').on(table.usuarioId),
]);
```

> **Convención monetaria:** todos los importes monetarios (`sueldo`, `importeAportado`, `presupuesto`, `importe`, `deudas.importe`) se guardan como `bigint` en **céntimos enteros** (`mode: 'number'`), nunca como `numeric`/`float`, para evitar errores de coma flotante. El único campo `numeric` es `meses.porcentaje` (%).

> **Deudas fuera de la contabilidad mensual:** `deudas` no tiene `mes_id` ni relación con `gastos`; su estado se deriva de `fecha_pago` (NULL = pendiente). Se muestran como bloque informativo dentro de Gastos y **nunca** suman en aportado/gastado/ahorro ni en el histórico. `usuario_id` es NULL en la conjunta y el dueño de la sesión en la individual (owner-first + `.strict()`).

> **Conexión lazy (serverless):** la DB se accede siempre mediante `getDb()` (`src/infrastructure/db/connection.ts`), que crea un pool singleton cacheado a nivel global y establece la conexión **al primer uso**, no al importar el módulo. Esto evita fugas de sockets en Vercel (serverless) y permite que el build funcione sin la DB. Nunca crear un `Pool` nuevo en el cuerpo de una Server Action.

> **Única base de datos (en pruebas):** mientras la app esté en fase de pruebas, **desarrollo y producción comparten la misma Supabase (Postgres)**. `DATABASE_URL`/`DIRECT_URL` apuntan a la misma instancia en todos los entornos de Vercel. Las operaciones que escriben o borran datos (`db:push`, `db:migrate`) afectan por igual a dev y prod; no hay dataset separado por entorno.

> **Lo que NO está en el schema de Drizzle:** el contador de intentos (`auth_intentos`) sí lo está, pero el trigger `usuarios_max_2` no se puede expresar en Drizzle (una restricción `CHECK` no cuenta filas) y se crea en SQL. Cualquier cosa que deba garantizarse en base de datos y no sea declarativa va en `scripts/migrate-*.ts`, siguiendo el patrón idempotente de los scripts existentes.

---

## 8. Comandos de Desarrollo

| Comando | Función |
|---|---|
| `npm install` | Instalar dependencias |
| `npm run dev` | Servidor de desarrollo en `http://localhost:3000` |
| `npm run build` | Build de producción (debe pasar sin errores antes de pushear) |
| `npm run lint` | ESLint |
| `npm run typecheck` | Verificación de tipos sin emitir (`tsc --noEmit`) |
| `npm run test` | Ejecutar tests unitarios una vez (Vitest) |
| `npm run test:watch` | Vitest en modo watch durante desarrollo |
| `npm run db:generate` | Generar migraciones SQL a partir del schema |
| `npm run db:push` | Aplicar el schema Drizzle a la Supabase (única: dev y prod comparten instancia) |
| `npm run db:migrate` | Aplicar las migraciones SQL generadas (producción) |
| `npm run db:studio` | Abrir Drizzle Studio |
| `npm run db:migrate:pagos-previstos` | Crear la tabla pagos_previstos y eliminar las antiguas de gastos anuales (idempotente) |
| `npm run db:migrate:individual-accounts` | Migrar el esquema de gastos individuales (idempotente) |
| `npm run db:migrate:presupuestos-individuales` | Migrar presupuestos individuales (idempotente) |
| `npm run db:migrate:auth-seguridad` | Contador de intentos + trigger de máximo 2 usuarios (idempotente) |
| `npm run db:migrate:categorias-viajes` | `Suministros` → `Viajes` y recrea `categoria_enum` sin `Suministros` (idempotente) |
| `npm run db:migrate:deudas` | Crea la tabla `deudas` y amplía `entidad_enum` con `deudas` (idempotente) |

> Si algún script aún no existe en `package.json`, créalo en lugar de asumir que funciona.

---

## 9. Testing

- **Framework:** Vitest.
- Las **reglas puras del dominio** (`src/domain/rules/**`) deben tener **tests unitarios obligatorios**: `VentanaEdicionGastos` (ventana de gracia, §5.4), `CalculadoraAportacion` (§5.3, incluyendo los totales agregados), `GastosRecurrentes` (§5.6, duplicación mes a mes) y `Deudas` (§5.9: estado, orden, totales y validación de fechas civiles) son críticas.
- Los **value objects** (`src/domain/value-objects/**`) también llevan tests: `ImporteMoneda`, `Porcentaje` y `Categoria`.
- Los tests viven junto al código testado, con sufijo `.test.ts` (ej. `src/domain/rules/VentanaEdicionGastos.test.ts`).
- Las reglas del dominio son funciones puras: no requieren mocks ni conexión a base de datos.
- Antes de cada commit: `npm run typecheck && npm run lint && npm run test`.

---

## 10. Convenciones de Git

- Mensajes de commit **en inglés**, siguiendo [Conventional Commits](https://www.conventionalcommits.org/):
  - `feat:` nueva funcionalidad · `fix:` corrección · `refactor:` reestructura sin cambio de comportamiento · `test:` tests · `docs:` documentación · `chore:` mantenimiento/configuración
  - Ejemplos: `feat: add monthly summary ring on home screen`, `fix: prevent editing expenses after grace period`
- Commits pequeños y atómicos: una responsabilidad por commit, modo imperativo ("add", no "added").
- Nunca commitear: `.env*`, claves, tokens ni `node_modules`.
- **Flujo de ramas / despliegue:** el desarrollo se hace sobre `develop`; `master` es la rama de producción con despliegue automático a Vercel. Los commits de trabajos intermedios y de documentación quedan en `develop`. Promociona a `master` (con su commit en Conventional Commits) cuando el trabajo esté listo y verificado para producción.
  - **Entornos de Vercel:** `Preview` (limitada a la rama `develop`) y `Production` tienen **variables de entorno independientes**. Reparar `.env.local` no repara Vercel: una credencial válida en local puede seguir rota en el despliegue, y el síntoma es idéntico (`authErrores.errorConexion`). Tras cambiar una variable hay que relanzar el deployment (`npx vercel redeploy <url>`).
  - **Producción:** la rama `master` despliega automáticamente en Vercel (la URL y el nombre del proyecto no se documentan en el repo por ser públicos). Los previews están protegidos por SSO: un `curl` normal recibe un `302` a `vercel.com/sso-api` y no llega a la app; hay que usar `npx vercel curl /ruta --deployment <url>`.
- Antes de confirmar un trabajo: `npm run typecheck && npm run lint && npm run test` (y `npm run build` si es un cambio relevante).

---

## 11. Variables de Entorno y Secretos

Definir en `.env.local` (ya ignorado por Git en proyectos Next.js — verificar antes del primer commit):

```bash
DATABASE_URL=...                  # Conexión Postgres de Supabase (pooler) — servidor
DIRECT_URL=...                    # Conexión directa para migraciones de Drizzle
AUTH_SECRET=...                   # Secreto (>= 32 chars) para firmar la cookie de sesión (HMAC-SHA256)
```

> Apuntan a la **única** Supabase del proyecto, compartida por todos los entornos de Vercel (en pruebas, no hay separación dev/prod).

Reglas:
- **PROHIBIDO** commitear cualquier archivo con secretos reales. Los valores de ejemplo van en `.env.example` (sin valores reales).
- Ninguna variable sin prefijo `NEXT_PUBLIC_` puede llegar al bundle del cliente.
- No loguear secretos ni valores completos de tokens en consola.

### 11.1 Diagnóstico: la app dice "No se pudo conectar con la base de datos"

Si **todas** las pantallas salvo `/login` y `/signup` fallan o redirigen a `/login`, el
error casi nunca es la red: es la **`DATABASE_URL`**. La app no distingue entre los
distintos fallos de conexión y los colapsa todos en el literal
`authErrores.errorConexion`. Antes de tocar código, verifica la credencial con un
`SELECT` aislado y compara el resultado con esta tabla:

| Host / puerto | Error | Lectura |
|---|---|---|
| `aws-0-<region>` | `tenant/user ... not found` | Prefijo DNS equivocado (o proyecto inexistente) |
| `aws-1-<region>:5432` | `password authentication failed` | Host correcto, **puerto equivocado** |
| `aws-1-<region>:6543` | `password authentication failed` | Todo correcto salvo la contraseña |
| `aws-1-<region>:6543` | (conecta) | Configuración válida |

Tres trampas concretas, en orden de probabilidad:

1. **El prefijo `aws-N` es parte del hostname DNS.** `aws-0` y `aws-1` resuelven por
   DNS y ambos existen, pero con el prefijo que no corresponde a la región el
   Supavisor responde `tenant not found` aunque el proyecto esté vivo. Descubrir
   esto probando un solo prefijo lleva a concluir —erróneamente— que la región o el
   proyecto están mal.
2. **El puerto.** `6543` (transaction mode) es el que autentica; `5432` (session
   mode) puede rechazar la contraseña correcta.
3. **Caracteres especiales en la contraseña.** Van percent-encoded (`$` → `%24`).
   Cuidado con el doble encoding: aplicar `encodeURIComponent` a una contraseña ya
   codificada rompe la credencial.

Además, la contraseña **caduca**: si el panel muestra `postgresql://postgres:[YOUR-PASSWORD]@...`,
esa cadena no es una credencial. Si la conexión falla con `password authentication failed`
sobre un host que se sabe correcto, la contraseña se reseteó en el panel y hay que
usar la nueva.

> `db.<ref>.supabase.co` (conexión directa) es **IPv6-only**. En máquinas sin IPv6
> global es inalcanzable (`ENETUNREACH`) y `DIRECT_URL` debe apuntar a la **misma**
> URL que `DATABASE_URL`.

Para confirmar que el proyecto sigue vivo sin tocar la base de datos:
`curl -s -o /dev/null -w '%{http_code}' https://<ref>.supabase.co/rest/v1/` → un
`401` con `sb-project-ref` confirma que el proyecto existe (un proyecto pausado o
inexistente responde distinto).

---

## 12. Guía de Trabajo Incremental para el Agente

Cuando el usuario te pida construir o avanzar en la aplicación, sigue esta secuencia de pasos ordenada. Los pasos 1-4 describen la base ya construida: al ampliar la app (p. ej. hacia el control de gastos individuales), respétales como estándar de referencia en lugar de reimplementarlos.

1. **Paso 1: Setup inicial y Configuración Base**
   - Asegurar que Tailwind tiene los tokens de color e incluye tipografía monoespaciada.
   - Configurar conexión de Supabase y Drizzle ORM (vía `src/infrastructure/config.ts` y `getDb()` lazy).

2. **Paso 2: Capa de Dominio (Domain Layer)**
   - Implementar las interfaces puras de las entidades.
   - Crear el módulo de reglas puras: `VentanaEdicionGastos` (valida día 5, mes actual vs anterior) y `CalculadoraAportacion`.
   - Escribir los tests unitarios de ambas reglas (§9).

3. **Paso 3: Infraestructura y Repositorios**
   - Declarar los **puertos** (`src/domain/ports/repositories.ts`) y que los repositorios Drizzle los implementen (DIP).
   - Implementar las queries de Drizzle desacopladas de las Server Actions.
   - Añadir la función helper de auditoría para que sea trivial llamar `auditarMovimiento(...)` tras cada mutación (incluida la creación de `meses`, §5.5).

4. **Paso 4: Server Actions y Validaciones**
   - Crear Server Actions con esquemas de validación Zod.
   - Implementar el cálculo reactivo de `importe_aportado`.

5. **Paso 5: Componentes UI y Pantallas** (todas bajo el árbol único `[cuenta]`: `/conjunta/...` y `/individual/...`)
   - **Inicio (`/[cuenta]/inicio`):** Anillo visual de porcentaje gastado + 3 tarjetas estadísticas (Aportado / Gastado / Ahorro) + Lista de últimos 3 gastos.
   - **Aportaciones (`/[cuenta]/aportar`):** Formulario de sueldo + porcentaje compartido único (en la individual se pide el porcentaje propio; el servidor almacena el compartido).
   - **Gastos (`/[cuenta]/gastos` y `/[cuenta]/gastos/nuevo`):** Listado filtrable por categoría + Formulario con bloque de importe grande en tipografía mono.
   - **Histórico (`/[cuenta]/historico`):** Tarjetas resumen de meses cerrados con badges de estado ("Editable hasta el 5" / "Cerrado").
   - Replicar layout, espaciado y color desde los mockups de `docs/mockups/`, no solo desde la descripción textual de `docs/spec.md`.

6. **Paso 6: Verificación y Testing Manual**
   - Comprobar que no hay errores de TypeScript (`npm run typecheck`), lint limpio y tests en verde.
   - Verificar que los números se muestran en formato `X.XXX,XX €` con fuentes monoespaciadas.

---

## 13. Mejoras Pendientes (deuda de mejora aceptada)

Plan de revisión de arquitectura (noviembre 2026): los puntos 1–3 se ejecutaron
(docs, deduplicación de `VarianteCuenta`, capas `src/vistas/` y `src/presenters/`).
Quedan pendientes, en orden de impacto, y se aprueban uno a uno con el usuario:

1. **Tests E2E con Playwright:** 3–4 recorridos felices contra la app real
   (login → chooser → inicio/gastos/aportar/histórico en las dos áreas:
   `/conjunta/...` y `/individual/...`). Los 340 tests unitarios no cubren
   flujos extremo a extremo.
2. **Extras que redondean la nota:** auditar a11y de las 9 pantallas; documentar
   en `docs/security.md` las decisiones aceptadas (dominio anémico idiomático en
   TS, versión de Next congelada) como decisiones, no omisiones.

