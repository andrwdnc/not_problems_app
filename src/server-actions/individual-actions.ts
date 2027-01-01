'use server';

import {
  gastoIndividualSchema,
  editarGastoIndividualSchema,
  eliminarGastoIndividualSchema,
} from './schemas/gasto-individual';
import {
  sueldoIndividualSchema,
  porcentajeIndividualSchema,
  presupuestoIndividualSchema,
} from './schemas/aportacion-individual';
import { fijarSueldoCore, fijarPorcentajeCore } from './aportaciones-core';
import {
  gastoIndividualRepository,
  mesRepository,
  pagoPrevistoIndividualRepository,
  presupuestoIndividualRepository,
} from './repositories';
import { auditarMovimiento } from '@/infrastructure/audit/auditarMovimiento';
import { calcularPorcentajeCompartido } from '@/domain/value-objects/Porcentaje';
import { ventanaEdicionGastos } from '@/domain/rules/VentanaEdicionGastos';
import { getCurrentUserId } from '@/server/auth';
import { revalidarPantallas } from './revalidacion';
import { obtenerMesActual } from './queries';
import type {
  Aportacion,
  GastoIndividual,
  Mes,
  PresupuestoIndividual,
} from '@/domain/entities';
import type { ActionResult } from './action-result';
import { handleError } from './action-result';
import { aportacionErrores, authErrores, gastosErrores } from '@/literals';

/**
 * Área individual (IA-1): el dueño de TODOS los datos individuales se deriva
 * exclusivamente de la sesión (getCurrentUserId). Ningún formulario puede
 * enviar usuarioId (los esquemas lo REJECTAN con .strict()). V1: dueño ===
 * actor, ambos = usuario de la sesión.
 */

/**
 * Revalida las rutas que muestran datos individuales o derivados de ellos
 * (el sueldo/% individuales alimentan también importe_aportado conjunto, así
 * que las pantallas de la conjunta que lo enseñan se refrescan también).
 */
function revalidarAmbasAreas(): void {
  revalidarPantallas('individual', ['inicio', 'aportar', 'historico']);
  revalidarPantallas('conjunta', ['inicio', 'aportar', 'historico']);
}

/** Revalida únicamente las rutas individuales (mutaciones de gastos). */
function revalidarIndividual(): void {
  revalidarPantallas('individual', ['inicio', 'gastos', 'historico']);
}

function mesDeFecha(fecha: string): { anio: number; mes: number } {
  const [anio, mes] = fecha.split('-').map(Number);
  return { anio, mes };
}

/**
 * Edita el presupuesto de gastos individual del mes ACTUAL.
 *
 * Paridad con `editarPresupuesto` de la cuenta conjunta: mismo patrón, mismo
 * esquema, misma auditoría y misma restricción (solo el mes actual). El dueño
 * sale SIEMPRE de la sesión y el repositorio filtra por él en el WHERE.
 */
export async function editarPresupuestoIndividual(
  input: unknown,
): Promise<ActionResult<PresupuestoIndividual>> {
  const usuarioId = await getCurrentUserId();
  if (!usuarioId) {
    return { ok: false, error: authErrores.noAutenticado };
  }

  const parsed = presupuestoIndividualSchema.safeParse(input);
  if (!parsed.success) {
    return handleError(parsed.error);
  }

  const { mesId, presupuesto } = parsed.data;

  // Solo se puede editar el presupuesto del mes actual.
  const mesActual = await obtenerMesActual();
  if (!mesActual || mesActual.id !== mesId) {
    return { ok: false, error: aportacionErrores.mesNoEncontrado };
  }

  const existente = await presupuestoIndividualRepository.findByMes(
    usuarioId,
    mesId,
  );
  if (!existente) {
    return { ok: false, error: aportacionErrores.presupuestoNoEncontrado };
  }

  const actualizado = await presupuestoIndividualRepository.actualizar(
    usuarioId,
    mesId,
    presupuesto,
  );
  if (!actualizado) {
    return { ok: false, error: aportacionErrores.presupuestoNoEncontrado };
  }

  await auditarMovimiento({
    usuarioId,
    entidad: 'presupuestos_individuales',
    entidadId: actualizado.id,
    accion: 'editar',
    valorAnterior: existente,
    valorNuevo: actualizado,
  });

  revalidarPantallas('individual', ['inicio', 'aportar', 'historico']);

  return { ok: true, data: actualizado };
}

/**
 * Fija el presupuesto de gastos individual del mes.
 *
 * Paridad con `fijarPresupuesto` de la cuenta conjunta: mismo nombre de acción,
 * mismo esquema, misma auditoría. Lo que cambia es que el tope es POR PERSONA,
 * así que se escribe en `presupuestos_individuales` con el dueño tomado de la
 * sesión. Una vez fijado, se puede editar durante el mes actual con
 * `editarPresupuestoIndividual`.
 *
 * Alta atómica: `fijarSiNoExiste` resuelve el conflicto contra el índice único
 * (mes_id, usuario_id). Si ya había presupuesto devuelve `null`, y eso se
 * traduce a `presupuestoYaFijado`. No hay lectura previa ni carrera posible:
 * dos pestañas simultáneas no pueden dejar dos presupuestos.
 */
export async function fijarPresupuestoIndividual(
  input: unknown,
): Promise<ActionResult<PresupuestoIndividual>> {
  const usuarioId = await getCurrentUserId();
  if (!usuarioId) {
    return { ok: false, error: authErrores.noAutenticado };
  }

  const parsed = presupuestoIndividualSchema.safeParse(input);
  if (!parsed.success) {
    return handleError(parsed.error);
  }

  const { mesId, presupuesto } = parsed.data;

  const mes = await mesRepository.findById(mesId);
  if (!mes) {
    return { ok: false, error: aportacionErrores.mesNoEncontrado };
  }

  const existente = await presupuestoIndividualRepository.findByMes(
    usuarioId,
    mesId,
  );
  if (existente) {
    return { ok: false, error: aportacionErrores.presupuestoYaFijado };
  }

  // El dueño sale de la sesión y se aplica en la escritura owner-first: aunque
  // `mesId` fosse el de otro mes o el payload trajera un `usuarioId` (el esquema
  // lo rechaza), el registro creado es siempre del actor.
  const creado = await presupuestoIndividualRepository.fijarSiNoExiste(
    usuarioId,
    mesId,
    presupuesto,
  );

  if (!creado) {
    // Perdió la carrera contra otra escritura simultánea: el presupuesto ya
    // quedó fijado, así que el resultado correcto es el mismo error.
    return { ok: false, error: aportacionErrores.presupuestoYaFijado };
  }

  await auditarMovimiento({
    usuarioId,
    entidad: 'presupuestos_individuales',
    entidadId: creado.id,
    accion: 'crear',
    valorNuevo: creado,
  });

  revalidarPantallas('individual', ['inicio', 'aportar', 'historico']);

  return { ok: true, data: creado };
}

export async function crearGastoIndividual(
  input: unknown,
): Promise<ActionResult<GastoIndividual>> {
  const usuarioId = await getCurrentUserId();
  if (!usuarioId) {
    return { ok: false, error: authErrores.noAutenticado };
  }

  const parsed = gastoIndividualSchema.safeParse(input);
  if (!parsed.success) {
    return handleError(parsed.error);
  }

  const data = parsed.data;

  // El mes al que afecta viene dado por la fecha del gasto (regla §5.4), igual
  // que en la cuenta conjunta. La ventana se comprueba ANTES de buscar/crear
  // el mes: un rechazo no debe materializar el registro del mes.
  const { anio, mes } = mesDeFecha(data.fechaGasto);
  const ventana = ventanaEdicionGastos({
    hoy: new Date(),
    anioGasto: anio,
    mesGasto: mes,
  });
  if (!ventana.puedeCrear) {
    return { ok: false, error: gastosErrores.mesCongeladoNuevos };
  }

  const { mes: mesDelGasto, creado } = await mesRepository.findOrCreate({ anio, mes });
  const mesId = mesDelGasto.id;

  // Si la creación materializó el registro del mes en la BD, ese alta también
  // se audita (regla de auditoría obligatoria §5.5).
  if (creado) {
    await auditarMovimiento({
      usuarioId,
      entidad: 'meses',
      entidadId: mesId,
      accion: 'crear',
      valorNuevo: { anio, mes },
    });
  }

  const gasto = await gastoIndividualRepository.create({
    mesId,
    usuarioId,
    categoria: data.categoria,
    detalle: data.detalle,
    importe: data.importe,
    fechaGasto: data.fechaGasto,
    esRecurrente: data.esRecurrente,
    gastoRecurrenteOrigenId: null,
    creadoPor: usuarioId,
  });

  await auditarMovimiento({
    usuarioId,
    entidad: 'gastos_individuales',
    entidadId: gasto.id,
    accion: 'crear',
    valorNuevo: gasto,
  });

  if (data.pagoPrevistoId) {
    try {
      await pagoPrevistoIndividualRepository.marcarPagado(
        usuarioId,
        data.pagoPrevistoId,
        anio,
        gasto.id,
      );
    } catch {
      // No crítico.
    }
  }

  revalidarIndividual();

  return { ok: true, data: gasto };
}

export async function editarGastoIndividual(
  input: unknown,
): Promise<ActionResult<GastoIndividual>> {
  const usuarioId = await getCurrentUserId();
  if (!usuarioId) {
    return { ok: false, error: authErrores.noAutenticado };
  }

  const parsed = editarGastoIndividualSchema.safeParse(input);
  if (!parsed.success) {
    return handleError(parsed.error);
  }

  const data = parsed.data;

  // El repositorio es owner-first (D5): si la fila no existe O no pertenece al
  // usuario de la sesión, devuelve null (IA-1: cruce de privacidad imposible).
  const existente = await gastoIndividualRepository.findById(usuarioId, data.id);
  if (!existente) {
    return { ok: false, error: gastosErrores.gastoNoEncontrado };
  }

  const { anio, mes } = mesDeFecha(existente.fechaGasto);
  const ventana = ventanaEdicionGastos({
    hoy: new Date(),
    anioGasto: anio,
    mesGasto: mes,
  });

  if (!ventana.puedeEditar) {
    return { ok: false, error: gastosErrores.gastoNoEditable };
  }

  const actualizado = await gastoIndividualRepository.update(usuarioId, data.id, {
    categoria: data.categoria,
    detalle: data.detalle,
    importe: data.importe,
    fechaGasto: data.fechaGasto,
    esRecurrente: data.esRecurrente,
  });

  if (!actualizado) {
    return { ok: false, error: gastosErrores.gastoNoEncontrado };
  }

  await auditarMovimiento({
    usuarioId,
    entidad: 'gastos_individuales',
    entidadId: existente.id,
    accion: 'editar',
    valorAnterior: existente,
    valorNuevo: actualizado,
  });

  revalidarIndividual();

  return { ok: true, data: actualizado };
}

export async function eliminarGastoIndividual(
  input: unknown,
): Promise<ActionResult<void>> {
  const usuarioId = await getCurrentUserId();
  if (!usuarioId) {
    return { ok: false, error: authErrores.noAutenticado };
  }

  const parsed = eliminarGastoIndividualSchema.safeParse(input);
  if (!parsed.success) {
    return handleError(parsed.error);
  }

  const { id } = parsed.data;
  const existente = await gastoIndividualRepository.findById(usuarioId, id);
  if (!existente) {
    return { ok: false, error: gastosErrores.gastoNoEncontrado };
  }

  const { anio, mes } = mesDeFecha(existente.fechaGasto);
  const ventana = ventanaEdicionGastos({
    hoy: new Date(),
    anioGasto: anio,
    mesGasto: mes,
  });

  if (!ventana.puedeEliminar) {
    return { ok: false, error: gastosErrores.gastoNoEliminable };
  }

  const eliminado = await gastoIndividualRepository.delete(usuarioId, id);
  if (!eliminado) {
    return { ok: false, error: gastosErrores.gastoNoEncontrado };
  }

  await auditarMovimiento({
    usuarioId,
    entidad: 'gastos_individuales',
    entidadId: id,
    accion: 'eliminar',
    valorAnterior: existente,
  });

  revalidarIndividual();

  return { ok: true, data: undefined };
}

/**
 * Fija el sueldo individual del usuario de la sesión. El dueño NO viene del
 * cliente: fijarSueldoCore recibe siempre (sesión, sesión) como objetivo (IA-4).
 */
export async function fijarSueldoIndividual(
  input: unknown,
): Promise<ActionResult<Aportacion>> {
  const usuarioId = await getCurrentUserId();
  if (!usuarioId) {
    return { ok: false, error: authErrores.noAutenticado };
  }

  const parsed = sueldoIndividualSchema.safeParse(input);
  if (!parsed.success) {
    return handleError(parsed.error);
  }

  const { mesId, sueldo } = parsed.data;

  const resultado = await fijarSueldoCore(usuarioId, usuarioId, { mesId, sueldo });

  if (resultado.ok) {
    revalidarAmbasAreas();
  }

  return resultado;
}

/**
 * Edita el sueldo del usuario de la sesión para el mes ACTUAL (individual).
 * Solo se permite editar el sueldo; porcentaje y presupuesto siguen
 * inmutables. Al cambiar el sueldo se recalcula `importe_aportado` si el
 * porcentaje del mes ya está fijado.
 *
 * El mes actual se resuelve desde el servidor; el `mesId` del payload debe
 * coincidir con él, de lo contrario se rechaza.
 */
export async function editarSueldoIndividual(
  input: unknown,
): Promise<ActionResult<Aportacion>> {
  const usuarioId = await getCurrentUserId();
  if (!usuarioId) {
    return { ok: false, error: authErrores.noAutenticado };
  }

  const parsed = sueldoIndividualSchema.safeParse(input);
  if (!parsed.success) {
    return handleError(parsed.error);
  }

  const { mesId, sueldo } = parsed.data;

  // Solo se puede editar el sueldo del mes actual.
  const mesActual = await obtenerMesActual();
  if (!mesActual || mesActual.id !== mesId) {
    return { ok: false, error: aportacionErrores.mesNoEncontrado };
  }

  const resultado = await fijarSueldoCore(
    usuarioId,
    usuarioId,
    { mesId, sueldo },
    true, // permitirEdicion
  );

  if (resultado.ok) {
    revalidarAmbasAreas();
  }

  return resultado;
}

/**
 * Fija el porcentaje del mes DESDE EL ÁREA INDIVIDUAL.
 *
 * ÚNICO PUNTO EN EL QUE EL INPUT INDIVIDUAL SE TRADUCE (MP-1 revisada). Lo que
 * se teclea en `/individual/aportar` es MI porcentaje —el de mi parte del
 * sueldo—, pero `meses.porcentaje` almacena el compartido. La traducción es
 * `compartido = 100 − individuo` y ocurre UNA sola vez, aquí, vía la función
 * pura `calcularPorcentajeCompartido`; el cliente manda el valor tal cual lo
 * escribió y nunca lo invierte él. Tras fijar, la lectura habitual re-deriva el
 * complemento solo para MOSTRAR (la tarjeta individual), con lo que la
 * ida y la vuelta devuelven el número tecleado:
 *
 *   tecleo 45  ->  se almacena 55  ->  la individual muestra 45 (100 − 55)
 *
 * Se escribe a través del MISMO core que la cuenta conjunta, con las mismas
 * consecuencias (inmutabilidad, recálculo reactivo de `importe_aportado` para
 * todas las aportaciones del mes y auditoría).
 */
export async function fijarPorcentajeIndividual(
  input: unknown,
): Promise<ActionResult<Mes>> {
  const usuarioId = await getCurrentUserId();
  if (!usuarioId) {
    return { ok: false, error: authErrores.noAutenticado };
  }

  const parsed = porcentajeIndividualSchema.safeParse(input);
  if (!parsed.success) {
    return handleError(parsed.error);
  }

  const { mesId, porcentaje } = parsed.data;

  // El esquema ya garantizó el rango [10, 90]; el `null` solo puede llegar si
  // ese rango cambiara sin actualizar este punto. Defensa explícita.
  const compartido = calcularPorcentajeCompartido(porcentaje);
  if (compartido == null) {
    return { ok: false, error: aportacionErrores.porcentajeMinimo };
  }

  const resultado = await fijarPorcentajeCore(usuarioId, mesId, compartido);

  if (resultado.ok) {
    revalidarAmbasAreas();
  }

  return resultado;
}