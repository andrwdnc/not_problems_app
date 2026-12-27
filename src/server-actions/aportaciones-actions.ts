'use server';

import { sueldoSchema, porcentajeSchema, presupuestoSchema } from './schemas/aportacion';
import { fijarSueldoCore, fijarPorcentajeCore } from './aportaciones-core';
import { aportacionRepository, mesRepository } from './repositories';
import { revalidarPantallas } from './revalidacion';
import { auditarMovimiento } from '@/infrastructure/audit/auditarMovimiento';
import { getCurrentUserId } from '@/server/auth';
import { obtenerMesActual } from './queries';
import type { Aportacion, Mes } from '@/domain/entities';
import type { ActionResult } from './action-result';
import { handleError } from './action-result';
import { aportacionErrores, authErrores } from '@/literals';

/**
 * Guarda (o fija) el sueldo de un usuario para un mes. Inmutable una vez guardado.
 * Wrapper delgado: sesión + validación Zod + revalidación; la persistencia, el
 * recálculo reactivo y la auditoría viven en `fijarSueldoCore` (D4).
 */
export async function fijarSueldo(
  input: unknown,
): Promise<ActionResult<Aportacion>> {
  const usuarioId = await getCurrentUserId();
  if (!usuarioId) {
    return { ok: false, error: authErrores.noAutenticado };
  }

  const parsed = sueldoSchema.safeParse(input);
  if (!parsed.success) {
    return handleError(parsed.error);
  }

  const { usuarioId: usuarioObjetivo, ...datos } = parsed.data;

  const resultado = await fijarSueldoCore(usuarioId, usuarioObjetivo, datos);

  if (resultado.ok) {
    revalidarPantallas('conjunta', ['inicio', 'aportar', 'historico']);
  }

  return resultado;
}

/**
 * Edita el sueldo de un usuario para el mes ACTUAL. Solo se permite editar el
 * sueldo (no el porcentaje ni el presupuesto, que siguen inmutables). Al
 * cambiar el sueldo se recalcula `importe_aportado` si el porcentaje del mes
 * ya está fijado.
 *
 * El mes actual se resuelve desde el servidor; el cliente no puede elegir qué
 * mes editar. Si el `mesId` del payload no coincide con el mes actual, se
 * rechaza.
 */
export async function editarSueldo(
  input: unknown,
): Promise<ActionResult<Aportacion>> {
  const usuarioId = await getCurrentUserId();
  if (!usuarioId) {
    return { ok: false, error: authErrores.noAutenticado };
  }

  const parsed = sueldoSchema.safeParse(input);
  if (!parsed.success) {
    return handleError(parsed.error);
  }

  const { usuarioId: usuarioObjetivo, ...datos } = parsed.data;

  // Solo se puede editar el sueldo del mes actual.
  const mesActual = await obtenerMesActual();
  if (!mesActual || mesActual.id !== datos.mesId) {
    return { ok: false, error: aportacionErrores.mesNoEncontrado };
  }

  const resultado = await fijarSueldoCore(
    usuarioId,
    usuarioObjetivo,
    datos,
    true, // permitirEdicion
  );

  if (resultado.ok) {
    revalidarPantallas('conjunta', ['inicio', 'aportar', 'historico']);
  }

  return resultado;
}

/**
 * Fija el porcentaje único y compartido del mes. Inmutable una vez guardado.
 * Wrapper delgado: sesión + validación Zod + revalidación; la persistencia, el
 * recálculo reactivo y la auditoría viven en `fijarPorcentajeCore` (D4).
 */
export async function fijarPorcentaje(
  input: unknown,
): Promise<ActionResult<Mes>> {
  const usuarioId = await getCurrentUserId();
  if (!usuarioId) {
    return { ok: false, error: authErrores.noAutenticado };
  }

  const parsed = porcentajeSchema.safeParse(input);
  if (!parsed.success) {
    return handleError(parsed.error);
  }

  const { mesId, porcentaje } = parsed.data;

  const resultado = await fijarPorcentajeCore(usuarioId, mesId, porcentaje);

  if (resultado.ok) {
    revalidarPantallas('conjunta', ['inicio', 'aportar', 'historico']);
  }

  return resultado;
}

/**
 * Edita el presupuesto de gastos del mes ACTUAL (conjunta). Mismo patrón que
 * `editarSueldo`: el mes actual se resuelve en el servidor y el `mesId` del
 * payload debe coincidir con él; los meses anteriores quedan inmutables.
 */
export async function editarPresupuesto(
  input: unknown,
): Promise<ActionResult<Mes>> {
  const usuarioId = await getCurrentUserId();
  if (!usuarioId) {
    return { ok: false, error: authErrores.noAutenticado };
  }

  const parsed = presupuestoSchema.safeParse(input);
  if (!parsed.success) {
    return handleError(parsed.error);
  }

  const { mesId, presupuesto } = parsed.data;

  // Solo se puede editar el presupuesto del mes actual.
  const mesActual = await obtenerMesActual();
  if (!mesActual || mesActual.id !== mesId) {
    return { ok: false, error: aportacionErrores.mesNoEncontrado };
  }

  const actualizado = await mesRepository.actualizarPresupuesto(
    mesId,
    presupuesto,
    usuarioId,
  );
  if (!actualizado) {
    return { ok: false, error: aportacionErrores.mesNoEncontrado };
  }

  await auditarMovimiento({
    usuarioId,
    entidad: 'meses',
    entidadId: mesId,
    accion: 'editar',
    valorAnterior: mesActual,
    valorNuevo: actualizado,
  });

  revalidarPantallas('conjunta', ['inicio', 'aportar', 'historico']);

  return { ok: true, data: actualizado };
}

/**
 * Fija el presupuesto de gastos único y compartido del mes. Fijable por
 * cualquiera de los dos usuarios (como el porcentaje) y editable durante el
 * mes actual mediante `editarPresupuesto`. No afecta a los importes aportados:
 * solo marca el tope de gasto del mes.
 */
export async function fijarPresupuesto(
  input: unknown,
): Promise<ActionResult<Mes>> {
  const usuarioId = await getCurrentUserId();
  if (!usuarioId) {
    return { ok: false, error: authErrores.noAutenticado };
  }

  const parsed = presupuestoSchema.safeParse(input);
  if (!parsed.success) {
    return handleError(parsed.error);
  }

  const { mesId, presupuesto } = parsed.data;

  const mes = await mesRepository.findById(mesId);
  if (!mes) {
    return { ok: false, error: aportacionErrores.mesNoEncontrado };
  }

  // Fijación atómica: solo el primer llamador que encuentre el presupuesto aún
  // nulo podrá fijarlo; los concurrentes reciben null y no duplican auditoría.
  const actualizado = await mesRepository.fijarPresupuestoSiNulo(
    mesId,
    presupuesto,
    usuarioId,
  );

  if (!actualizado) {
    return { ok: false, error: aportacionErrores.presupuestoYaFijado };
  }

  await auditarMovimiento({
    usuarioId,
    entidad: 'meses',
    entidadId: mesId,
    accion: 'editar',
    valorAnterior: mes,
    valorNuevo: actualizado,
  });

  revalidarPantallas('conjunta', ['inicio', 'aportar', 'historico']);

  return { ok: true, data: actualizado };
}