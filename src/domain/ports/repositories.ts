import type {
  Accion,
  Aportacion,
  Deuda,
  Gasto,
  GastoIndividual,
  Mes,
  MovimientoAuditoria,
  PagoPrevisto,
  PresupuestoIndividual,
  Usuario,
} from '../entities';
import type { Categoria } from '../value-objects/Categoria';

/**
 * Puertos de la capa de dominio (DIP): contratos de persistencia que la capa de
 * infraestructura debe implementar. Las Server Actions, queries y páginas
 * dependen de estas abstracciones, nunca de los repositorios concretos.
 */

export interface CrearMesInput {
  anio: number;
  mes: number;
  porcentaje?: number | null;
}

export interface ResultadoFindOrCreate {
  mes: Mes;
  /** true si este llamador creó el mes; false si ya existía. */
  creado: boolean;
}

export interface MesRepository {
  findById(id: string): Promise<Mes | null>;
  findByAnioAndMes(anio: number, mes: number): Promise<Mes | null>;
  getMesesAnteriores(limit: number): Promise<Mes[]>;
  create(data: CrearMesInput): Promise<Mes>;
  findOrCreate(data: CrearMesInput): Promise<ResultadoFindOrCreate>;
  update(id: string, data: Partial<Mes>): Promise<Mes>;
  /**
   * Fija el porcentaje del mes solo si aún no estaba definido (evita que una
   * carrera concurrente lo sobrescriba). Devuelve null si ya estaba fijado.
   */
  fijarPorcentajeSiNulo(
    id: string,
    porcentaje: number,
    fijadoPor: string,
  ): Promise<Mes | null>;
  /**
   * Fija el presupuesto de gastos del mes solo si aún no estaba definido.
   * Mismo contrato atómico que `fijarPorcentajeSiNulo`.
   */
  fijarPresupuestoSiNulo(
    id: string,
    presupuesto: number,
    fijadoPor: string,
  ): Promise<Mes | null>;
  /**
   * Actualiza el presupuesto de gastos de un mes ya existente (edición del mes
   * actual). Devuelve null si el mes no existe.
   */
  actualizarPresupuesto(
    id: string,
    presupuesto: number,
    fijadoPor: string,
  ): Promise<Mes | null>;
}

export interface AportacionRepository {
  findById(id: string): Promise<Aportacion | null>;
  findByMesAndUsuario(mesId: string, usuarioId: string): Promise<Aportacion | null>;
  findByMes(mesId: string): Promise<Aportacion[]>;
  findByMesIds(mesIds: string[]): Promise<Aportacion[]>;
  /**
   * Aportaciones de un usuario concreto para un conjunto de meses. El filtro
   * por usuario se aplica en SQL (D8): el histórico individual solo consulta
   * las filas del propietario de la sesión.
   */
  findByMesIdsYUsuario(mesIds: string[], usuarioId: string): Promise<Aportacion[]>;
  create(data: Omit<Aportacion, 'id' | 'fechaRegistro'>): Promise<Aportacion>;
  /**
   * Crea la aportación solo si aún no existe el par (mes, usuario). Ante una
   * carrera concurrente reaprovecha la fila ganadora en lugar de lanzar una
   * violación del índice único. Devuelve siempre la fila vigente.
   */
  createSiNoExiste(data: Omit<Aportacion, 'id' | 'fechaRegistro'>): Promise<Aportacion>;
  update(id: string, data: Partial<Aportacion>): Promise<Aportacion>;
  delete(id: string): Promise<void>;
  /**
   * Fija el importe aportado solo si aún no estaba calculado (evita que una
   * carrera concurrente sobrescriba un valor ya fijado). Devuelve null si ya
   * existía un valor (inaplicable).
   */
  fijarImporteAportadoSiNulo(id: string, importeAportado: number): Promise<Aportacion | null>;
}

export interface GastoRepository {
  findById(id: string): Promise<Gasto | null>;
  findByMes(mesId: string): Promise<Gasto[]>;
  findByMesIds(mesIds: string[]): Promise<Gasto[]>;
  create(data: Omit<Gasto, 'id' | 'fechaCreacion'>): Promise<Gasto>;
  update(id: string, data: Partial<Gasto>): Promise<Gasto>;
  delete(id: string): Promise<void>;
  findRecurrentesDeMes(mesId: string): Promise<Gasto[]>;
}

/**
 * Puertos de persistencia de los gastos individuales (IA-1, D5): owner-first.
 *
 * Cada método de lectura/borrado recibe `usuarioId` y la implementación DEBE
 * aplicar el filtro de propiedad en el WHERE (nunca solo en la capa de
 * acciones). Si una fila no existe O no pertenece al usuario, findById/update
 * devuelven null y delete devuelve false: el cruce de privacidad es
 * estructuralmente imposible de saltar.
 */
export interface GastoIndividualRepository {
  findById(usuarioId: string, id: string): Promise<GastoIndividual | null>;
  findByMes(usuarioId: string, mesId: string): Promise<GastoIndividual[]>;
  findByMesIds(usuarioId: string, mesIds: string[]): Promise<GastoIndividual[]>;
  create(data: Omit<GastoIndividual, 'id' | 'fechaCreacion'>): Promise<GastoIndividual>;
  update(
    usuarioId: string,
    id: string,
    data: Partial<GastoIndividual>,
  ): Promise<GastoIndividual | null>;
  delete(usuarioId: string, id: string): Promise<boolean>;
  /** Recurrentes de un mes que pertenecen a un usuario (duplicación por dueño). */
  findRecurrentesDeMesPorUsuario(
    mesId: string,
    usuarioId: string,
  ): Promise<GastoIndividual[]>;
  /**
   * Dueños con gastos recurrentes en un mes. Al abrir el mes N, la duplicación
   * recorre estos propietarios (no solo al usuario que crea el mes) para que
   * cada uno conserve sus recurrentes individuales (IA-3 Recurrent, D7).
   */
  findPropietariosConRecurrentes(mesId: string): Promise<Array<{ usuarioId: string }>>;
}

export interface HistoricoRepository {
  registrar(data: Omit<MovimientoAuditoria, 'id' | 'fecha'>): Promise<MovimientoAuditoria>;
}

export interface CrearPagoPrevistoInput {
  /** Detalle del pago. */
  detalle: string;
  /** Categoría del gasto que se registrará. */
  categoria: Categoria;
  /** Mes del año (1-12). */
  mes: number;
  /** Día del mes (1-31). */
  dia: number;
  /** Importe de referencia en céntimos, o null si es solo recordatorio. */
  importeReferencia: number | null;
  /** Dueño: null en la cuenta conjunta. */
  usuarioId: string | null;
  /** Usuario que crea el recordatorio. */
  creadoPor: string;
}

export interface PagoPrevistoRepository {
  findById(id: string): Promise<PagoPrevisto | null>;
  findAll(): Promise<PagoPrevisto[]>;
  /** Todos los pagos previstos del ciclo del mes indicado (mes del año). */
  findByMes(mes: number): Promise<PagoPrevisto[]>;
  create(data: CrearPagoPrevistoInput): Promise<PagoPrevisto>;
  update(id: string, data: Partial<PagoPrevisto>): Promise<PagoPrevisto>;
  delete(id: string): Promise<void>;
  /** Marca el pago como realizado en el año indicado, enlazándolo al gasto creado. */
  marcarPagado(id: string, anio: number, gastoId: string | null): Promise<PagoPrevisto | null>;
}

export interface CrearDeudaInput {
  deudor: string;
  detalle: string;
  /** Importe en céntimos enteros. */
  importe: number;
  /** Fecha de origen, ISO `YYYY-MM-DD`. */
  fechaDeuda: string;
  /** Dueño: `null` en la cuenta conjunta; id de sesión en la individual. */
  usuarioId: string | null;
  creadoPor: string;
}

/** Campos editables de una deuda: nunca el dueño ni quién la creó. */
export interface ActualizarDeudaInput {
  deudor?: string;
  detalle?: string;
  importe?: number;
  fechaDeuda?: string;
  fechaPago?: string | null;
}

/**
 * Deudas de la CUENTA CONJUNTA. Todas las consultas filtran
 * `usuario_id IS NULL`: las deudas personales del área individual no pueden
 * aparecer ni modificarse desde aquí.
 */
export interface DeudaRepository {
  findById(id: string): Promise<Deuda | null>;
  findAll(): Promise<Deuda[]>;
  create(data: CrearDeudaInput): Promise<Deuda>;
  update(id: string, data: ActualizarDeudaInput): Promise<Deuda | null>;
  delete(id: string): Promise<void>;
  marcarCobrada(id: string, fechaPago: string): Promise<Deuda | null>;
  deshacerCobro(id: string): Promise<Deuda | null>;
}

/**
 * Deudas del ÁREA INDIVIDUAL (owner-first). Todos los métodos reciben el
 * `usuarioId` de la sesión como PRIMER parámetro y lo aplican al WHERE: una
 * fila ajena no se puede leer ni modificar ni conociendo su id.
 */
export interface DeudaIndividualRepository {
  findById(usuarioId: string, id: string): Promise<Deuda | null>;
  findAll(usuarioId: string): Promise<Deuda[]>;
  create(data: CrearDeudaInput): Promise<Deuda>;
  update(
    usuarioId: string,
    id: string,
    data: ActualizarDeudaInput,
  ): Promise<Deuda | null>;
  delete(usuarioId: string, id: string): Promise<void>;
  marcarCobrada(
    usuarioId: string,
    id: string,
    fechaPago: string,
  ): Promise<Deuda | null>;
  deshacerCobro(usuarioId: string, id: string): Promise<Deuda | null>;
}

export interface PresupuestoIndividualRepository {
  findByMes(usuarioId: string, mesId: string): Promise<PresupuestoIndividual | null>;
  findByMesIds(
    usuarioId: string,
    mesIds: string[],
  ): Promise<PresupuestoIndividual[]>;
  /**
   * Fija el presupuesto si el usuario aún no tiene uno para ese mes.
   * Devuelve el registro creado, o `null` si ya existía.
   */
  fijarSiNoExiste(
    usuarioId: string,
    mesId: string,
    presupuesto: number,
  ): Promise<PresupuestoIndividual | null>;
  /**
   * Actualiza el presupuesto del usuario para un mes (edición del mes actual).
   * Owner-first: el WHERE incluye `usuarioId`, así que nunca actualiza una fila
   * ajena. Devuelve null si no existe el presupuesto de ese dueño y mes.
   */
  actualizar(
    usuarioId: string,
    mesId: string,
    presupuesto: number,
  ): Promise<PresupuestoIndividual | null>;
}

/**
 * Pagos previstos del área individual (owner-scoped).
 *
 * Réplica de `PagoPrevistoRepository` con la diferencia esencial: TODOS los
 * métodos reciben `usuarioId` como PRIMER parámetro y lo aplican al WHERE.
 */
export interface PagoPrevistoIndividualRepository {
  findById(usuarioId: string, id: string): Promise<PagoPrevisto | null>;
  findAll(usuarioId: string): Promise<PagoPrevisto[]>;
  findByMes(usuarioId: string, mes: number): Promise<PagoPrevisto[]>;
  create(data: CrearPagoPrevistoInput): Promise<PagoPrevisto>;
  update(usuarioId: string, id: string, data: Partial<PagoPrevisto>): Promise<PagoPrevisto | null>;
  delete(usuarioId: string, id: string): Promise<void>;
  marcarPagado(usuarioId: string, id: string, anio: number, gastoId: string | null): Promise<PagoPrevisto | null>;
}

/** Credenciales internas de autenticación; nunca deben salir del servidor. */
export interface UsuarioConCredenciales extends Usuario {
  passwordHash: string;
}

/** Datos necesarios para dar de alta un usuario. */
export interface NuevoUsuario {
  username: string;
  passwordHash: string;
}

export interface UsuarioRepository {
  /** Devuelve el usuario público (sin credenciales). */
  findById(id: string): Promise<Usuario | null>;
  /** Solo para autenticación: incluye el hash de la contraseña. */
  findByUsername(username: string): Promise<UsuarioConCredenciales | null>;
  findAll(): Promise<Usuario[]>;
  count(): Promise<number>;
  /**
   * Crea un usuario.
   *
   * Puede lanzar si el espacio compartido ya está completo con 2 cuentas: ese
   * límite es una invariante del dominio y la base de datos lo garantiza con un
   * trigger, de modo que dos registros simultáneos no puedan colarse. La Server
   * Action traduce ese error al literal de negocio correspondiente.
   */
  create(data: NuevoUsuario): Promise<Usuario>;
}

/** Estado del cubo de intentos tras contabilizar un intento. */
export interface ContadorIntentos {
  /** Intentos acumulados en la ventana vigente, incluido el recién contado. */
  intentos: number;
  /** Momento en que empezó la ventana vigente. */
  ventanaInicio: Date;
}

/**
 * Contador de intentos de autenticación por clave opaca (usuario o IP).
 *
 * El contrato es "contar y devolver el total", no "consultar": contabilizar y
 * leer deben ser la MISMA operación atómica. Si fueran dos, dos peticiones
 * simultáneas leerían el mismo total y ambas pasarían el umbral.
 *
 * Las claves las recibe ya hasheadas desde la capa de aplicación: el puerto no
 * conoce usernames ni direcciones IP, solo cadenas opacas.
 */
export interface AuthIntentosRepository {
  /**
   * Contabiliza un intento para `clave` dentro de una ventana de `ventanaMs` y
   * devuelve el total acumulado. Si la ventana vigente había expirado, la cuenta
   * empieza de cero.
   */
  contar(clave: string, ventanaMs: number): Promise<ContadorIntentos>;
  /** Elimina las claves cuya ventana venció hace más de `antiguedadMs`. */
  purgar(antiguedadMs: number): Promise<number>;
}

export type { Accion };