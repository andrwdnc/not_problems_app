/**
 * Repositorio único de literales (textos) de la aplicación.
 *
 * Todos los textos visibles para el usuario (UI, validaciones, mensajes de
 * error) viven aquí y se importan desde los componentes, páginas y server
 * actions. Así se centraliza el copywriting en un solo lugar y es trivial
 * ajustar, traducir o revisar cualquier literal.
 */

export const app = {
  nombre: 'Nest',
  descripcion: 'Tu espacio financiero compartido',
  cargando: 'Cargando',
};

/** Textos de formato neutros (sin anclar la UI a un idioma concreto). */
export const formatos = {
  /** Marcador de valor vacío/pendiente en cifras. */
  vacio: '—',
  /** Ejemplo de importe para inputs de dinero. */
  importeEjemplo: '0,00 €',
  /** Sufijo de unidad monetaria. */
  sufijoEuro: '€',
};

export const auth = {
  tituloLogin: 'Nest',
  subtituloLogin: 'Tu espacio financiero compartido',
  tituloSignup: 'Crear cuenta',
  subtituloSignup: 'Únete a un espacio financiero compartido',
  iniciaSesion: 'Inicia sesión',
  registrate: 'Regístrate',
  noTienesCuenta: '¿No tienes cuenta?',
  yaTienesCuenta: '¿Ya tienes cuenta?',
  labelUsuario: 'Nombre de usuario',
  placeholderUsuarioLogin: 'ej. Paco',
  placeholderUsuarioSignup: 'Tu nombre de usuario',
  labelContrasena: 'Contraseña',
  iniciarSesion: 'Iniciar sesión',
  entrando: 'Entrando…',
  crearCuenta: 'Crear cuenta',
  creando: 'Creando…',
  espacioCompleto:
    'El espacio compartido ya está completo con 2 usuarios.',
};

export const authErrores = {
  usuarioObligatorio: 'El nombre de usuario es obligatorio',
  contrasenaCorta: 'La contraseña debe tener al menos 6 caracteres',
  usuarioFormatoInvalido:
    'El nombre solo puede tener letras, números, puntos, guiones y guion bajo',
  /**
   * Se usa también como respuesta al agotar el límite de intentos de login o
   * de registro: es INDISTINGUIBLE a propósito. Un texto propio de "demasiados
   * intentos" confirmaría que la cuenta existe y de cuándo puede volver a
   * probarse.
   */
  credencialesIncorrectas: 'Nombre de usuario o contraseña incorrectos.',
  usuarioEnUso: (username: string) =>
    `El nombre de usuario "${username}" ya está en uso.`,
  maximoUsuariosAlcanzado:
    'El espacio compartido ya está completo (2 usuarios). No se pueden registrar más cuentas.',
  noAutenticado: 'No autenticado',
  errorInesperado: 'Error inesperado',
  errorConexion:
    'No se pudo conectar con la base de datos. Revisa la configuración del servidor e inténtalo de nuevo.',
};

export const nav = {
  inicio: 'Inicio',
  gastos: 'Gastos',
  aportar: 'Aportes',
  historico: 'Histórico',
  salir: 'Salir',
  cerrarSesion: 'Cerrar sesión',
};

export const gastoForm = {
  importe: 'Importe',
  categoria: 'Categoría',
  detalle: 'Detalle',
  placeholderDetalle: 'ej. Cerveza Sully',
  fechaGasto: 'Fecha del gasto',
  recurrente: 'Recurrente',
  notaMesGasto:
    'La fecha del gasto decide a qué mes afecta, no el día en que se registra.',
  guardar: 'Guardar gasto',
  guardarCambios: 'Guardar cambios',
  guardando: 'Guardando…',
  eliminar: 'Eliminar gasto',
  confirmarEliminar: '¿Eliminar este gasto?',
  nuevoGasto: 'Nuevo gasto',
  editarGasto: 'Editar gasto',
  sinMesAbierto: 'No hay un mes abierto.',
  gastoCongelado: 'Este gasto está congelado y es de solo lectura.',
};

export const gastoValidaciones = {
  detalleObligatorio: 'El detalle es obligatorio',
  importePositivo: 'El importe debe ser mayor que 0',
  fechaInvalida: 'Fecha inválida',
};

export const gastos = {
  todos: 'Todos',
  sinGastosCategoria: 'No hay gastos en esta categoría.',
  recurrente: 'Recurrente',
  editar: 'Editar',
  eliminar: 'Eliminar',
  eliminando: 'Eliminando…',
  nuevoGasto: 'Nuevo gasto',
};

/**
 * Textos de los diálogos de confirmación (`components/ui/ConfirmDialog`).
 *
 * Son genéricos a propósito: el diálogo no sabe qué se va a afectar, solo
 * ofrece confirmar o cancelar, y recibe el título y la descripción desde el
 * componente que lo abre.
 */
export const dialogo = {
  cancelar: 'Cancelar',
  eliminar: 'Eliminar',
};

export const gastosErrores = {
  mesCongeladoNuevos:
    'Este mes está congelado y no admite nuevos gastos.',
  gastoNoEncontrado: 'Gasto no encontrado.',
  gastoNoEditable: 'Este gasto ya no es editable.',
  gastoNoEliminable: 'Este gasto ya no se puede eliminar.',
  /**
   * Fallo sin mensaje de dominio (red caída, servidor inaccesible): la acción
   * devuelve `ok:false` con un texto o lanza, y en el segundo caso quien
   * confirma el borrado necesita saber que NO se ha borrado.
   */
  errorEliminar: 'No se pudo eliminar el gasto. Inténtalo de nuevo.',
};

export const pagosPrevistosValidaciones = {
  detalleObligatorio: 'El detalle es obligatorio',
  importePositivo: 'El importe debe ser mayor que 0',
  mesInvalido: 'El mes debe estar entre 1 y 12',
  diaInvalido: 'El día debe estar entre 1 y 31',
};

export const pagosPrevistosErrores = {
  noEncontrado: 'Pago previsto no encontrado.',
  errorEliminar: 'No se pudo eliminar el pago previsto. Inténtalo de nuevo.',
  errorGuardar: 'No se pudo guardar el pago previsto. Inténtalo de nuevo.',
};

export const pagosPrevistos = {
  titulo: 'Pagos previstos',
  gestionar: 'Gestionar',
  nuevo: 'Nuevo pago previsto',
  editar: 'Editar pago previsto',
  guardar: 'Guardar pago previsto',
  guardando: 'Guardando…',
  eliminar: 'Eliminar',
  placeholderDetalle: 'ej. Seguro del coche',
  mes: 'Mes de pago',
  dia: 'Día',
  importeReferencia: 'Importe de referencia (opcional)',
  importeReferenciaAyuda:
    'Sugerencia para precargar el formulario. Puedes cambiarlo al registrar.',
  sinPagosMes: 'No hay pagos previstos este mes.',
  sinPagos: 'Aún no hay pagos previstos registrados.',
  nota:
    'Los pagos previstos no descuentan del mes: solo están a la vista cuando llega su mes, para que registres el gasto real con el importe de ese año.',
  pagado: 'Pagado',
  registrarGasto: 'Registrar gasto',
  cadaAnio: (mes: string, dia: number) => `Cada año el ${dia} de ${mes}`,
  confirmarEliminar: '¿Eliminar este pago previsto?',
};

export const deudasValidaciones = {
  deudorObligatorio: 'El nombre de quien te debe es obligatorio',
  deudorLargo: 'El nombre no puede superar los 80 caracteres',
  detalleObligatorio: 'El detalle es obligatorio',
  detalleLargo: 'El detalle no puede superar los 200 caracteres',
  importePositivo: 'El importe debe ser mayor que 0',
  fechaInvalida: 'Fecha inválida',
  fechaPagoAnterior: 'La fecha de cobro no puede ser anterior a la deuda',
};

export const deudasErrores = {
  noEncontrada: 'Deuda no encontrada.',
  yaCobrada: 'Esta deuda ya está cobrada.',
  noCobrada: 'Esta deuda no está cobrada.',
  errorGuardar: 'No se pudo guardar la deuda. Inténtalo de nuevo.',
  errorEliminar: 'No se pudo eliminar la deuda. Inténtalo de nuevo.',
  errorCobrar: 'No se pudo marcar la deuda como cobrada. Inténtalo de nuevo.',
  errorDeshacer: 'No se pudo deshacer el cobro. Inténtalo de nuevo.',
};

/**
 * Bloque compacto de DEUDAS dentro de la pantalla de Gastos.
 *
 * No habla de meses a propósito: una deuda de agosto puede cobrarse en enero y
 * no debe confundirse con un gasto del mes. Es un recordatorio informativo.
 */
export const deudas = {
  titulo: 'Me deben',
  nota:
    'Solo es un recordatorio de quién te debe dinero: no afecta al balance mensual.',
  nueva: 'Apuntar deuda',
  editar: 'Editar deuda',
  deudor: 'Quién te debe',
  placeholderDeudor: 'ej. Dani',
  detalle: 'Detalle',
  placeholderDetalle: 'ej. Kebab',
  importe: 'Importe',
  fechaDeuda: 'Fecha de la deuda',
  totalPendiente: 'Pendiente de cobro',
  pendientes: (n: number) => `${n} ${n === 1 ? 'pendiente' : 'pendientes'}`,
  cobradas: (n: number) => `Cobradas (${n})`,
  sinPendientes: 'Nadie te debe nada ahora mismo.',
  debeDesde: (fecha: string) => `Debe desde ${fecha}`,
  cobradaEl: (fecha: string) => `Cobrada el ${fecha}`,
  cobrar: 'Cobrar',
  cobrando: 'Cobrando…',
  deshacer: 'Deshacer cobro',
  deshaciendo: 'Deshaciendo…',
  verCobradas: 'Ver cobradas',
  ocultarCobradas: 'Ocultar cobradas',
  eliminar: 'Eliminar',
  confirmarEliminar: '¿Eliminar esta deuda?',
  guardar: 'Guardar deuda',
  guardando: 'Guardando…',
  cancelar: 'Cancelar',
};

export const aportar = {
  titulo: 'Aportes y presupuesto',
  sueldoIntegro: 'Sueldo íntegro',
  guardarSueldo: 'Guardar sueldo',
  actualizarSueldo: 'Actualizar sueldo',
  errorGuardarSueldo: 'Error al guardar el sueldo. Inténtalo de nuevo.',
  importeAportado: 'Importe aportado',
  pendientePorcentaje: '— pendiente de porcentaje',
  fijo: 'Fijo',
  pendiente: 'Pendiente',
  editables: 'Editable',
  /** La conjunta teclea el % que va a la cuenta común. */
  porcentajeCompartido: 'Porcentaje compartido',
  /** La individual teclea su propia parte; el servidor guarda el complemento. */
  porcentajePropio: 'Porcentaje propio',
  /**
   * Aviso en vivo del formulario de `/individual/aportar`: mientras se escribe
   * se muestra qué porcentaje efectivo quedará para la cuenta común.
   */
  porcentajeCompartidoPreview: (porcentaje: string) =>
    `La cuenta conjunta quedará en ${porcentaje}%`,
  /** Etiqueta de la cuota personal en el área individual. */
  cuota: 'Cuota',
  fijarPorcentaje: 'Fijar porcentaje',
  errorFijarPorcentaje: 'Error al fijar el porcentaje. Inténtalo de nuevo.',
  presupuestoGastos: 'Presupuesto de gastos',
  presupuestoUnicoMes: 'Presupuesto de gastos del mes',
  fijarPresupuesto: 'Fijar presupuesto',
  errorFijarPresupuesto:
    'Error al fijar el presupuesto. Inténtalo de nuevo.',
  fijadoPor: (username: string, fecha: string) => `Fijado por ${username} el ${fecha}`,
  totalCuentaConjunta: 'Total cuenta conjunta',
  notaInamovible:
    'El sueldo del mes actual se puede editar cuando quieras: cámbialo y el importe aportado, el ahorro y el resto de la app se recalculan solos. El porcentaje y el presupuesto de gastos siguen inamovibles una vez guardados.',
  sinMesAbierto: 'No hay un mes abierto todavía.',
};

/**
 * Errores de validación comunes a los esquemas `.strict()` de las dos áreas:
 * rechazan cualquier campo foráneo (usuarioId, mesId) que no venga de la sesión.
 */
export const validacionesComunes = {
  campoNoPermitido: 'Campos no permitidos en esta operación',
};

/**
 * Pantalla de elección de cuenta "/" (NAV-1 Chooser). Lenguaje neutro: la UI
 * no se ancla al concepto de "pareja" (la app evolucionará hacia el control de
 * gastos individuales).
 */
export const chooser = {
  titulo: '¿Qué cuenta quieres ver?',
  subtitulo: 'Elige un área para empezar.',
  individual: 'Cuenta individual',
  individualDescripcion: 'Gastos, sueldo y presupuesto individuales',
  conjunta: 'Cuenta conjunta',
  conjuntaDescripcion: 'Gastos, aportaciones y presupuesto compartidos',
  volver: 'Cambiar de cuenta',
};

export const aportacionErrores = {
  sueldoPositivo: 'El sueldo debe ser mayor que 0',
  /** Límite acordado: ninguna de las dos cuentas baja del 10 %. */
  porcentajeMinimo: 'El porcentaje de cada cuenta debe ser al menos el 10',
  porcentajeMaximo: 'El porcentaje de cada cuenta no puede superar el 90',
  presupuestoPositivo: 'El presupuesto debe ser mayor que 0',
  sueldoYaFijado: 'El sueldo ya está fijado y no se puede modificar.',
  porcentajeYaFijado:
    'El porcentaje ya está fijado y no se puede modificar.',
  presupuestoYaFijado:
    'El presupuesto ya está fijado y no se puede modificar.',
  mesNoEncontrado: 'Mes no encontrado.',
};

export const inicio = {
  sinMesAbierto: 'Sin mes abierto',
  contadorGastos: (n: number) => `${n} gastos`,
  ultimosGastos: 'Últimos gastos',
  verTodos: 'Ver todos',
  sinGastosMes: 'Aún no hay gastos registrados este mes.',
  sinDatos:
    'Todavía no hay datos para este mes. Aporta tu sueldo o registra un gasto para empezar.',
  teHasPasadoPresupuesto: (monto: string) =>
    `Te has pasado ${monto} del presupuesto del mes.`,
};

export const resumen = {
  aportado: 'Aportado',
  /** En el área individual la cifra aportada del resumen es la cuota propia. */
  cuota: 'Cuota',
  gastado: 'Gastado',
  presupuesto: 'Presupuesto',
  ahorro: 'Ahorro',
  deficit: 'Déficit',
  gastadoRing: 'gastado',
  presupuestoRing: 'del presupuesto',
  superado: 'presupuesto superado',
};

export const historico = {
  titulo: 'Histórico',
  nota:
    'Solo el mes más reciente admite altas nuevas hasta el día 5. Los meses anteriores quedan congelados.',
  sinMeses: 'Aún no hay meses cerrados.',
  enCurso: 'En curso',
  editableHastaEl5: 'Editable hasta el 5',
  /**
   * Mes anterior a partir del día 6: ya no se edita ni se borra, pero ADMITEN
   * altas nuevas (olvidos) hasta que termine el mes (§5.4). Antes se rotulaba
   * "Cerrado", que es justo lo contrario de lo que permite.
   */
  soloAltas: 'Solo nuevas altas',
  cerrado: 'Cerrado',
  verDetalle: 'Ver detalle',
};

export const historicoDetalle = {
  sinGastos: 'Sin gastos en este mes.',
};

export const errores = {
  noEncontradoTitulo: 'Página no encontrada',
  noEncontradoDescripcion:
    'La página que buscas no existe o ha cambiado de dirección.',
  errorTitulo: 'Algo ha ido mal',
  errorDescripcion:
    'Ocurrió un error inesperado. Inténtalo de nuevo en unos segundos.',
  reintentar: 'Reintentar',
  volverInicio: 'Volver al inicio',
};
