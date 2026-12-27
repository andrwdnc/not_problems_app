# Nest — Tu espacio financiero compartido — Especificación técnica

> Documento de referencia para construir la aplicación. Incluye stack, modelo de datos, reglas de negocio y diseño de pantallas con mockups. Las imágenes están en `./mockups/`.

## 1. Objetivo

Aplicación privada para **dos usuarios** que comparten una cuenta común. Permite:
- Registrar el sueldo íntegro mensual de cada usuario.
- Fijar un porcentaje **único y compartido** que ambos aportan a la cuenta conjunta.
- Registrar gastos conjuntos (recurrentes y puntuales) y ver, a fin de mes, cuánto se ha gastado y cuánto se ha ahorrado.

La app no gestiona gastos personales ni dinero real: todo lo registrado en ella se considera, por definición, gasto de la cuenta compartida. Uso estimado: ~5 visitas al día entre los dos usuarios, casi siempre desde móvil (99% del uso).

> **En evolución:** la app está orientada a compartir gastos entre dos usuarios y evolucionará hacia el **control de gastos individuales**. El lenguaje de la interfaz se mantiene neutral (no anclado a "pareja") en previsión de esa ampliación.

## 2. Stack tecnológico

| Capa | Tecnología | Motivo |
|---|---|---|
| Frontend + backend | Next.js (App Router) | Un único framework para UI y lógica de servidor (Server Actions), sin API separada |
| Despliegue | Vercel (plan gratuito) | Integración nativa con Next.js, despliegue automático por push a Git |
| Base de datos | Supabase (Postgres) | Free tier permanente, persistencia de datos |
| ORM | Drizzle | Capa fina sobre SQL, sin generación de cliente, migraciones en SQL crudo legible |
| Validación | Zod | Validación de entradas en Server Actions y formularios |
| Autenticación | Propia (username + bcrypt + cookie) | Login por usuario + contraseña hasheada; sesión en cookie HTTP-only firmada HMAC-SHA256. No usa Supabase Auth |
| Testing | Vitest | Tests unitarios de las reglas puras del dominio |
| Estilos | Tailwind CSS | Desarrollo rápido sin diseñar un sistema de componentes desde cero |
| Control de versiones | GitHub (repo público, licencia MIT) | Conecta directamente con Vercel para despliegue continuo; CI ejecuta `typecheck`, `lint`, `test` y `build` en cada push |

> **Una única base de datos:** mientras la app esté en pruebas, **desarrollo y producción comparten la misma Supabase (Postgres)**. No hay un dataset separado por entorno: las operaciones que escriben o borran datos (`db:push`, `db:migrate`) afectan a dev y a prod por igual.

### Estado del proyecto

Este documento se escribió como **guía de construcción** y se conserva como
especificación funcional. Los pasos de arranque que siguen son el origen real del
proyecto, no una instrucción vigente; para instalar hoy, ver `README.md`
(§ Getting started) y `CONTRIBUTING.md`.

### Pasos de arranque (histórico)
1. `npx create-next-app@latest` (TypeScript + Tailwind + App Router).
2. Repo en GitHub, importado en Vercel (despliegue automático en cada push; solo `master` para producción).
3. Proyecto en Supabase → Postgres (la autenticación es propia, no usa Supabase Auth).
4. `npx drizzle-kit` para conectar y definir el schema.
5. Variables de entorno (connection string, claves) en Vercel → Settings → Environment Variables, nunca en el código.
6. Primera pantalla funcional: formulario de sueldo/aportación de extremo a extremo antes de construir el resto.

## 3. Modelo de datos

### 3.1 `usuarios`
| Campo | Tipo | Descripción |
|---|---|---|
| id | uuid | Identificador único |
| username | text (único) | Nombre de usuario usado en el login |
| password_hash | text | Contraseña hasheada con bcrypt |

### 3.2 `meses`
Representa cada periodo mensual. Se crea automáticamente el día 1 de cada mes.

| Campo | Tipo | Descripción |
|---|---|---|
| id | uuid | Identificador único |
| anio | int | Año del periodo |
| mes | int | Mes del periodo (1-12) |
| porcentaje | decimal (nullable) | **Porcentaje único de aportación del mes, compartido por los dos usuarios.** Lo puede fijar cualquiera de los dos. Inmutable una vez guardado |
| porcentaje_fijado_por | FK → usuarios (nullable) | Quién fijó el porcentaje |
| porcentaje_fecha_registro | timestamp (nullable) | Cuándo se fijó |
| presupuesto | bigint (céntimos, nullable) | Tope de gasto compartido del mes (céntimos). Único y compartido como el porcentaje; editable durante el mes actual (en las dos cuentas) |
| presupuesto_fijado_por | FK → usuarios (nullable) | Quién fijó el presupuesto |
| presupuesto_fecha_registro | timestamp (nullable) | Cuándo se fijó |
| fecha_apertura | timestamp | Momento en que se creó el mes automáticamente |

> ⚠️ Importante: el porcentaje **no** es un valor por usuario. Es un único dato del mes que se aplica igual a los dos sueldos. No debe existir un campo `porcentaje` en `aportaciones`.

> 💶 El esquema almacena todo importe monetario (`presupuesto`, `sueldo`, `importe_aportado`, `importe`) como **céntimos enteros** (`bigint`), para evitar errores de coma flotante. El único campo decimal es `porcentaje`.

### 3.3 `aportaciones`
Sueldo declarado por cada usuario para un mes. Inmutable una vez guardado.

| Campo | Tipo | Descripción |
|---|---|---|
| id | uuid | Identificador único |
| mes_id | FK → meses | Mes al que pertenece |
| usuario_id | FK → usuarios | Usuario al que corresponde el sueldo |
| sueldo | bigint (céntimos) | Sueldo íntegro declarado, inmutable tras guardar |
| importe_aportado | bigint (céntimos, nullable) | `sueldo × meses.porcentaje`, calculado y guardado en cuanto ambos valores existen (ver regla 4.1) |
| fecha_registro | timestamp | Cuándo se guardó el sueldo |

El total de la cuenta conjunta del mes = suma de `importe_aportado` de ambos usuarios.

### 3.4 `gastos`
| Campo | Tipo | Descripción |
|---|---|---|
| id | uuid | Identificador único |
| mes_id | FK → meses | Mes al que afecta el gasto (según su fecha, no según cuándo se registró) |
| categoria | enum/text | Ocio · Alimentación · Vivienda · Transporte · Viajes · Salud · Otros |
| detalle | text | Campo libre específico (ej. "cerveza Sully") |
| importe | bigint (céntimos) | Importe del gasto |
| fecha_gasto | date | Fecha del gasto; por defecto la actual, editable al crear |
| es_recurrente | boolean | Indica si es un gasto recurrente (alquiler, agua, luz...) |
| gasto_recurrente_origen_id | FK → gastos (nullable) | Si viene de duplicación automática, referencia al gasto del mes anterior del que procede |
| creado_por | FK → usuarios | Usuario que registró el gasto |
| fecha_creacion | timestamp | Cuándo se registró en la app |

### 3.5 `historico_movimientos`
Auditoría completa. Toda acción relevante genera una entrada aquí.

| Campo | Tipo | Descripción |
|---|---|---|
| id | uuid | Identificador único |
| usuario_id | FK → usuarios | Quién hizo la acción |
| entidad | enum | Tabla afectada: `meses`, `aportaciones`, `gastos`, `pagos_previstos`, `gastos_individuales`, `presupuestos_individuales`, `deudas` |
| entidad_id | uuid | Registro afectado |
| accion | enum | `crear` · `editar` · `eliminar` |
| valor_anterior | jsonb (nullable) | Estado antes del cambio (null si es creación) |
| valor_nuevo | jsonb (nullable) | Estado después del cambio (null si es eliminación) |
| fecha | timestamp | Momento exacto del cambio |

### 3.6 `deudas`
Dinero que alguien te debe. Es una tabla **independiente de `meses`**: no tiene
`mes_id`, no entra en el balance mensual y no la afectan las ventanas de edición
de gastos. Se muestra como bloque informativo dentro de la pantalla de Gastos.

| Campo | Tipo | Descripción |
|---|---|---|
| id | uuid | Identificador único |
| usuario_id | FK → usuarios (nullable) | `null` en la cuenta conjunta; dueño de la sesión en el área individual |
| deudor | text | Nombre libre de quien debe el dinero (ej. "Dani") |
| detalle | text | Motivo de la deuda (ej. "Kebab") |
| importe | bigint (céntimos) | Importe pendiente/cobrado, siempre > 0 |
| fecha_deuda | date | Día en que surgió la deuda |
| fecha_pago | date (nullable) | Día en que se cobró. `null` = pendiente |
| creado_por | FK → usuarios | Quien apuntó la deuda |
| fecha_creacion | timestamp | Cuándo se registró en la app |

El estado **no se guarda como booleano**: se deriva de `fecha_pago`, de modo que
no puede existir una deuda "pendiente" con fecha de cobro. `fecha_pago` debe ser
igual o posterior a `fecha_deuda` (restricción `CHECK` en base de datos).

## 4. Reglas de negocio

### 4.1 Sueldos y aportación
- Cada usuario introduce su sueldo íntegro una vez al mes. Inmutable tras guardar.
- El porcentaje de aportación es **único para el mes y compartido por los dos usuarios** — no hay un % distinto por persona. Puede fijarlo cualquiera de los dos. Inmutable tras guardar.
- El reparto está acotado: **ninguna cuenta puede quedarse por debajo del 10 %**. Como compartido + individual = 100, el rango válido del porcentaje es [10, 90].
- En `/conjunta/aportar` se teclea el % de lo común; en `/individual/aportar` se teclea **el % propio de uno (mi parte)** y el servidor almacena su complemento (`100 − v`) en la misma columna. La pantalla individual muestra siempre el complemento de lo almacenado, con lo que lo tecleado en cada pantalla es lo que ve esa pantalla y ambas suman 100.
- `importe_aportado` se calcula y persiste en cuanto están disponibles tanto el sueldo del usuario como el porcentaje del mes — sea cual sea el orden en que se guarden ambos datos (si el sueldo se guarda antes que el porcentaje, el cálculo se dispara al fijar el porcentaje, y viceversa).
- Total de la cuenta conjunta del mes = suma de `importe_aportado` de los dos usuarios. No hay cálculos adicionales.

### 4.2 Cambio de mes
- El día 1 de cada mes se crea automáticamente un nuevo registro en `meses`.
- Los gastos recurrentes del mes que se cierra se duplican automáticamente al mes nuevo, con el importe con el que quedaron (encadenado mes a mes).

### 4.3 Edición de gastos y ventana de gracia
- **Mes actual:** gastos totalmente editables y eliminables.
- **Mes anterior, hasta el día 5 (inclusive) del mes en curso:** editable, eliminable, y se pueden añadir gastos nuevos con fecha de ese mes.
- **A partir del día 6:** el mes anterior queda congelado — solo se pueden añadir gastos nuevos (para olvidos), no editar ni eliminar los existentes.
- **Dos meses atrás o más:** completamente congelado, solo consulta.
- El criterio siempre es el mes de la **fecha del gasto**, no el mes en que se registra en la app.

### 4.4 Auditoría
- Toda acción — fijar un sueldo, fijar el porcentaje del mes, crear/editar/eliminar un gasto, apertura automática de mes — genera una entrada en `historico_movimientos` con quién, cuándo, valor anterior y valor nuevo.

### 4.5 Categorías de gasto
- Ocio, Alimentación, Vivienda, Transporte, Viajes, Salud, Otros.
- `Suministros` fue sustituida por `Viajes`: la migración `db:migrate:categorias-viajes` reasignó los gastos existentes y **eliminó** el valor del enum `categoria_enum` (Postgres no admite borrar valores, así que el tipo se recreó). El histórico de auditoría conserva el valor con el que se registró cada movimiento.
- Cada gasto lleva además un campo de texto libre para el detalle específico dentro de la categoría.

### 4.6 Deudas (dinero que te deben)
- Una deuda se registra con **deudor, detalle, importe y fecha de la deuda**. El importe debe ser mayor que 0.
- **No pertenece a ningún mes**: no afecta a aportado/gastado/ahorro, no aparece en el histórico y no le aplican las ventanas de edición de gastos. Es un recordatorio para no olvidar quién debe dinero.
- Se marca como cobrada con **un toque**, usando la fecha local del dispositivo (hoy). Al cobrarla, la deuda **desaparece de la lista**: el cobro queda guardado en `fecha_pago` y es consultable en base de datos, pero la app no muestra un apartado de cobradas. Las pendientes se pueden editar o eliminar.
- La fecha de cobro no puede ser anterior a la fecha de la deuda.
- **Área conjunta:** las deudas se guardan con `usuario_id = null` y las ven los dos usuarios. **Área individual:** cada usuario ve solo las suyas (`usuario_id` derivado de la sesión; los esquemas `.strict()` rechazan un dueño enviado por el cliente).
- Se auditan como el resto de entidades: crear, editar, cobrar, deshacer y eliminar escriben en `historico_movimientos` con `entidad = 'deudas'`.

## 5. Sistema de diseño

Estilo azul. Mobile-first: una sola columna, navegación inferior fija, tarjetas grandes y táctiles. El protagonista visual constante es el estado del mes: aportado / gastado / ahorro (o déficit).

### 5.1 Color
| Token | Hex | Uso |
|---|---|---|
| Azul marino | `#0B3D66` | Cabeceras, tarjeta de total, textos de mayor peso |
| Azul primario | `#1B6FD1` | Acentos, botones, cifra "aportado" |
| Azul cielo | `#6FB1F0` | Elementos secundarios |
| Azul cielo pálido | `#DCEBFB` | Fondos suaves, chips inactivos con tinte |
| Fondo app | `#EEF4FA` | Fondo general |
| Superficie | `#FFFFFF` | Tarjetas |
| Tinta (texto) | `#12293F` | Texto principal |
| Gris (texto secundario) | `#6B8299` | Texto secundario/etiquetas |
| Borde | `#D7E4F0` | Bordes de tarjetas y campos |
| Verde (disponible/ahorro) | `#1F9E6D` | Exclusivo para dinero a favor |
| Verde fondo | `#E4F5EE` | Fondo de tarjeta "disponible" |
| Coral (gastado/déficit) | `#E2574C` | Exclusivo para dinero gastado o negativo |
| Coral fondo | `#FCEAE8` | Fondo de tarjeta "gastado" |
| Ámbar | `#D98E1B` | Estado "editable hasta el día 5" |

Regla de color: verde y coral están **reservados exclusivamente** para significado económico (a favor / en contra). No se usan como colores decorativos en ningún otro lugar de la interfaz.

### 5.2 Tipografía
- **Interfaz general** (títulos, etiquetas, texto): familia de palo seco (ej. Inter, Manrope o system-ui), pesos regular y bold.
- **Cifras de dinero** (sueldos, aportaciones, importes de gastos, totales): familia **monoespaciada** (ej. JetBrains Mono, IBM Plex Mono) en todas las cantidades, sin excepción. Los dígitos alineados dan lectura rápida y refuerzan que son datos serios/auditables.

### 5.3 Patrones visuales recurrentes
- 🔒 = dato inmutable (sueldo/porcentaje ya guardado, mes cerrado).
- ↻ = gasto recurrente.
- Verde = dinero a favor. Coral = dinero gastado o en contra. Mismo código en toda la app.
- Navegación inferior fija, 4 destinos: Inicio · Gastos · Aportar · Histórico.
- Tarjetas con esquinas muy redondeadas (`radius` grande, ~18–28px), sombra suave, mucho aire entre bloques.

## 6. Pantallas

### 6.1 Inicio (resumen del mes)
![Inicio](./mockups/screen_1_inicio.png)

Pantalla de apertura de la app, la más visitada.
- Selector de mes en cabecera (por defecto el mes en curso).
- Anillo de progreso central: % del presupuesto de gastos ya consumido (o, sin presupuesto, % de lo aportado ya gastado). Elemento con más peso visual de toda la app.
- Bajo el anillo: línea de resumen "Presupuesto: X € · N gastos" (el presupuesto se muestra aquí, no como tarjeta).
- Tres tarjetas de estado: **Aportado** (azul) / **Gastado** (coral) / **Ahorro** (verde; pasa a rojo "Déficit" si se gasta más de lo aportado), cifras en monoespaciada.
- Lista "Últimos gastos" (los 3 más recientes) con acceso a "Ver todos".

### 6.2 Aportación del mes
![Aportación](./mockups/screen_2_aportaciones.png)

- Una tarjeta por usuario con su inicial/avatar.
- Campo de sueldo, editable solo hasta guardar; al guardar, insignia "🔒 Fijo" y el campo pasa a solo lectura.
- El porcentaje es un **único selector compartido para el mes** (no uno por tarjeta de usuario — corregir respecto al mockup, que mostraba un % independiente por persona). Al fijarlo, queda igual de inmutable y visible en ambas tarjetas. El valor tecleado es el % de la cuenta común, con rango [10, 90].
- Cada tarjeta muestra el `importe_aportado` resultante de ese usuario (sueldo × porcentaje del mes).
- Tarjeta inferior de "Total cuenta conjunta" en azul marino, suma de ambos `importe_aportado`.
- Tarjeta de **"Presupuesto de gastos"** del mes: tope compartido fijable por cualquiera de los dos y editable durante el mes actual, igual en la cuenta conjunta que en la individual (misma tarjeta, mismo formulario).
- Aviso fijo al pie: el sueldo y el presupuesto del mes actual se pueden editar; el porcentaje es inamovible una vez guardado.

### 6.3 Gastos
![Gastos](./mockups/screen_3_gastos.png)

- Chips de categoría para filtrar (con scroll horizontal si no caben todas).
- Gastos agrupados por fecha, más recientes primero: icono de categoría, detalle, categoría + quién lo registró, importe en coral, etiqueta "↻ Recurrente" cuando aplica.
- Estado de edición visible por gasto: "editable" (verde) o "🔒 cerrado" (gris), según la regla 4.3.
- Bloque informativo de **deudas ("Me deben")** al principio de la pantalla: quién te debe dinero, cuánto y desde cuándo, con un toque para marcarla cobrada (desaparece de la lista y queda registrada en base de datos). Se muestra **también sin mes abierto**, porque no forma parte de la contabilidad mensual (regla 4.6).
- Botón flotante "+" abajo a la derecha, alcanzable con el pulgar (uso a una mano).

### 6.4 Nuevo / editar gasto
![Nuevo gasto](./mockups/screen_4_nuevo_gasto.png)

- Bloque superior azul marino con el importe en tipografía grande monoespaciada — lo primero que se rellena, lo más visible.
- Selector de categoría por chips (selección única) + campo de texto libre "Detalle".
- Campo de fecha, por defecto la actual, editable para registrar gastos pasados.
- Interruptor "Recurrente".
- Nota fija explicando que la fecha decide a qué mes afecta el gasto, no el día en que se registra.
- Mismo formulario, precargado, para editar un gasto existente cuando el mes lo permite.

### 6.5 Histórico
![Histórico](./mockups/screen_5_historico.png)

- Aviso fijo arriba recordando la ventana de gracia (solo el mes más reciente admite altas hasta el día 5).
- Una tarjeta por mes cerrado, con Aportado / Gastado / Ahorro (o "Déficit" en coral si el gasto superó lo aportado).
- Etiqueta de estado: "Editable hasta el 5" (ámbar) o "Cerrado" (gris).
- "Ver detalle" lleva al listado de gastos de ese mes, en modo lectura (o con alta permitida si sigue en ventana de gracia).

## 7. Navegación

Las pantallas de la app se sirven bajo un segmento dinámico `[cuenta]` que es la
variante de cuenta: `/conjunta/...` para la cuenta común y `/individual/...` para
el control individual. Cada pantalla existe **una sola vez** y el segmento decide
sus datos y rótulos; los destinos del nav son, por área, `/{cuenta}/inicio`,
`/{cuenta}/gastos`, `/{cuenta}/aportar` y `/{cuenta}/historico`.

| Sección | Contenido |
|---|---|
| Inicio | Resumen del mes en curso: aportado, gastado, ahorro, últimos gastos |
| Gastos | Listado completo del mes, filtro por categoría, alta rápida |
| Aportar | Sueldo de cada usuario + porcentaje único del mes |
| Histórico | Meses cerrados, balance y acceso al detalle de cada uno |

## 8. Cómo usar este documento con el agente

1. Copia esta carpeta (`spec.md` + `mockups/`) dentro del repo del proyecto, por ejemplo en `docs/`.
2. Pide al agente que lea `spec.md` completo antes de generar nada, y que abra las imágenes de `mockups/` para replicar layout, espaciado y color con la mayor fidelidad posible — no solo guiarse por la descripción en texto.
3. Sugerencia de orden de construcción: (1) esqueleto Next.js + Tailwind con los tokens de la sección 5, (2) schema de Drizzle a partir de la sección 3, (3) pantalla Inicio primero (sección 6.1), por ser la más visitada y la que fija el lenguaje visual del resto, (4) el resto de pantallas en el orden del punto 6.
4. Si el agente se desvía del estilo (colores, tipografía, radios de borde), señálale directamente la sección 5 y el mockup correspondiente en vez de describir la corrección de palabra — es más preciso partir de la imagen.
