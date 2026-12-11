'use server';

import {
  deudaSchema,
  editarDeudaSchema,
  eliminarDeudaSchema,
  cobrarDeudaSchema,
  deshacerCobroDeudaSchema,
} from './schemas/deuda';
import {
  deudaIndividualSchema,
  editarDeudaIndividualSchema,
  eliminarDeudaIndividualSchema,
  cobrarDeudaIndividualSchema,
  deshacerCobroDeudaIndividualSchema,
} from './schemas/deuda-individual';
import { deudaRepository, deudaIndividualRepository } from './repositories';
import { revalidarPantallas } from './revalidacion';
import { auditarMovimiento } from '@/infrastructure/audit/auditarMovimiento';
import { getCurrentUserId } from '@/server/auth';
import { hoyISO } from '@/lib/formatters/date';
import type { Deuda } from '@/domain/entities';
import type { ActionResult } from './action-result';
import { handleError } from './action-result';
import { authErrores, deudasErrores, deudasValidaciones } from '@/literals';

/**
 * DEUDAS: dinero que te deben. No tocan la contabilidad mensual, pero sí se
 * auditan como el resto de entidades (crear / editar / eliminar en
 * `historico_movimientos`): cobrar y deshacer un cobro son ediciones.
 *
 * Las acciones conjuntas filtran `usuario_id IS NULL` en el repositorio; las
 * individuales reciben el dueño de la sesión como primer argumento. En ningún
 * caso el `usuarioId` llega desde el cliente.
 */

function fechaPagoValida(fechaDeuda: string, fechaPago: string): boolean {
  // ISO `YYYY-MM-DD`: la comparación lexicográfica equivale a la cronológica.
  return fechaPago >= fechaDeuda;
}

// ---------- Conjunta ----------

export async function crearDeuda(
  input: unknown,
): Promise<ActionResult<Deuda>> {
  const usuarioId = await getCurrentUserId();
  if (!usuarioId) return { ok: false, error: authErrores.noAutenticado };

  const parsed = deudaSchema.safeParse(input);
  if (!parsed.success) return handleError(parsed.error);

  const data = parsed.data;
  const creada = await deudaRepository.create({
    deudor: data.deudor,
    detalle: data.detalle,
    importe: data.importe,
    fechaDeuda: data.fechaDeuda,
    usuarioId: null,
    creadoPor: usuarioId,
  });

  await auditarMovimiento({
    usuarioId,
    entidad: 'deudas',
    entidadId: creada.id,
    accion: 'crear',
    valorNuevo: creada,
  });

  revalidarPantallas('conjunta', ['gastos']);
  return { ok: true, data: creada };
}

export async function editarDeuda(
  input: unknown,
): Promise<ActionResult<Deuda>> {
  const usuarioId = await getCurrentUserId();
  if (!usuarioId) return { ok: false, error: authErrores.noAutenticado };

  const parsed = editarDeudaSchema.safeParse(input);
  if (!parsed.success) return handleError(parsed.error);

  const { id, ...resto } = parsed.data;
  const existente = await deudaRepository.findById(id);
  if (!existente) return { ok: false, error: deudasErrores.noEncontrada };

  if (
    existente.fechaPago !== null &&
    !fechaPagoValida(resto.fechaDeuda, existente.fechaPago)
  ) {
    return { ok: false, error: deudasValidaciones.fechaPagoAnterior };
  }

  const actualizada = await deudaRepository.update(id, resto);
  if (!actualizada) return { ok: false, error: deudasErrores.noEncontrada };

  await auditarMovimiento({
    usuarioId,
    entidad: 'deudas',
    entidadId: id,
    accion: 'editar',
    valorAnterior: existente,
    valorNuevo: actualizada,
  });

  revalidarPantallas('conjunta', ['gastos']);
  return { ok: true, data: actualizada };
}

export async function cobrarDeuda(
  input: unknown,
): Promise<ActionResult<Deuda>> {
  const usuarioId = await getCurrentUserId();
  if (!usuarioId) return { ok: false, error: authErrores.noAutenticado };

  const parsed = cobrarDeudaSchema.safeParse(input);
  if (!parsed.success) return handleError(parsed.error);

  const existente = await deudaRepository.findById(parsed.data.id);
  if (!existente) return { ok: false, error: deudasErrores.noEncontrada };
  if (existente.fechaPago !== null) {
    return { ok: false, error: deudasErrores.yaCobrada };
  }

  const fechaPago = parsed.data.fechaPago ?? hoyISO();
  if (!fechaPagoValida(existente.fechaDeuda, fechaPago)) {
    return { ok: false, error: deudasValidaciones.fechaPagoAnterior };
  }

  const actualizada = await deudaRepository.marcarCobrada(
    parsed.data.id,
    fechaPago,
  );
  if (!actualizada) return { ok: false, error: deudasErrores.noEncontrada };

  await auditarMovimiento({
    usuarioId,
    entidad: 'deudas',
    entidadId: parsed.data.id,
    accion: 'editar',
    valorAnterior: existente,
    valorNuevo: actualizada,
  });

  revalidarPantallas('conjunta', ['gastos']);
  return { ok: true, data: actualizada };
}

export async function deshacerCobroDeuda(
  input: unknown,
): Promise<ActionResult<Deuda>> {
  const usuarioId = await getCurrentUserId();
  if (!usuarioId) return { ok: false, error: authErrores.noAutenticado };

  const parsed = deshacerCobroDeudaSchema.safeParse(input);
  if (!parsed.success) return handleError(parsed.error);

  const existente = await deudaRepository.findById(parsed.data.id);
  if (!existente) return { ok: false, error: deudasErrores.noEncontrada };
  if (existente.fechaPago === null) {
    return { ok: false, error: deudasErrores.noCobrada };
  }

  const actualizada = await deudaRepository.deshacerCobro(parsed.data.id);
  if (!actualizada) return { ok: false, error: deudasErrores.noEncontrada };

  await auditarMovimiento({
    usuarioId,
    entidad: 'deudas',
    entidadId: parsed.data.id,
    accion: 'editar',
    valorAnterior: existente,
    valorNuevo: actualizada,
  });

  revalidarPantallas('conjunta', ['gastos']);
  return { ok: true, data: actualizada };
}

export async function eliminarDeuda(
  input: unknown,
): Promise<ActionResult<null>> {
  const usuarioId = await getCurrentUserId();
  if (!usuarioId) return { ok: false, error: authErrores.noAutenticado };

  const parsed = eliminarDeudaSchema.safeParse(input);
  if (!parsed.success) return handleError(parsed.error);

  const existente = await deudaRepository.findById(parsed.data.id);
  if (!existente) return { ok: false, error: deudasErrores.noEncontrada };

  await deudaRepository.delete(parsed.data.id);
  await auditarMovimiento({
    usuarioId,
    entidad: 'deudas',
    entidadId: parsed.data.id,
    accion: 'eliminar',
    valorAnterior: existente,
  });

  revalidarPantallas('conjunta', ['gastos']);
  return { ok: true, data: null };
}

// ---------- Individual ----------

export async function crearDeudaIndividual(
  input: unknown,
): Promise<ActionResult<Deuda>> {
  const usuarioId = await getCurrentUserId();
  if (!usuarioId) return { ok: false, error: authErrores.noAutenticado };

  const parsed = deudaIndividualSchema.safeParse(input);
  if (!parsed.success) return handleError(parsed.error);

  const data = parsed.data;
  const creada = await deudaIndividualRepository.create({
    deudor: data.deudor,
    detalle: data.detalle,
    importe: data.importe,
    fechaDeuda: data.fechaDeuda,
    usuarioId,
    creadoPor: usuarioId,
  });

  await auditarMovimiento({
    usuarioId,
    entidad: 'deudas',
    entidadId: creada.id,
    accion: 'crear',
    valorNuevo: creada,
  });

  revalidarPantallas('individual', ['gastos']);
  return { ok: true, data: creada };
}

export async function editarDeudaIndividual(
  input: unknown,
): Promise<ActionResult<Deuda>> {
  const usuarioId = await getCurrentUserId();
  if (!usuarioId) return { ok: false, error: authErrores.noAutenticado };

  const parsed = editarDeudaIndividualSchema.safeParse(input);
  if (!parsed.success) return handleError(parsed.error);

  const { id, ...resto } = parsed.data;
  const existente = await deudaIndividualRepository.findById(usuarioId, id);
  if (!existente) return { ok: false, error: deudasErrores.noEncontrada };

  if (
    existente.fechaPago !== null &&
    !fechaPagoValida(resto.fechaDeuda, existente.fechaPago)
  ) {
    return { ok: false, error: deudasValidaciones.fechaPagoAnterior };
  }

  const actualizada = await deudaIndividualRepository.update(
    usuarioId,
    id,
    resto,
  );
  if (!actualizada) return { ok: false, error: deudasErrores.noEncontrada };

  await auditarMovimiento({
    usuarioId,
    entidad: 'deudas',
    entidadId: id,
    accion: 'editar',
    valorAnterior: existente,
    valorNuevo: actualizada,
  });

  revalidarPantallas('individual', ['gastos']);
  return { ok: true, data: actualizada };
}

export async function cobrarDeudaIndividual(
  input: unknown,
): Promise<ActionResult<Deuda>> {
  const usuarioId = await getCurrentUserId();
  if (!usuarioId) return { ok: false, error: authErrores.noAutenticado };

  const parsed = cobrarDeudaIndividualSchema.safeParse(input);
  if (!parsed.success) return handleError(parsed.error);

  const existente = await deudaIndividualRepository.findById(
    usuarioId,
    parsed.data.id,
  );
  if (!existente) return { ok: false, error: deudasErrores.noEncontrada };
  if (existente.fechaPago !== null) {
    return { ok: false, error: deudasErrores.yaCobrada };
  }

  const fechaPago = parsed.data.fechaPago ?? hoyISO();
  if (!fechaPagoValida(existente.fechaDeuda, fechaPago)) {
    return { ok: false, error: deudasValidaciones.fechaPagoAnterior };
  }

  const actualizada = await deudaIndividualRepository.marcarCobrada(
    usuarioId,
    parsed.data.id,
    fechaPago,
  );
  if (!actualizada) return { ok: false, error: deudasErrores.noEncontrada };

  await auditarMovimiento({
    usuarioId,
    entidad: 'deudas',
    entidadId: parsed.data.id,
    accion: 'editar',
    valorAnterior: existente,
    valorNuevo: actualizada,
  });

  revalidarPantallas('individual', ['gastos']);
  return { ok: true, data: actualizada };
}

export async function deshacerCobroDeudaIndividual(
  input: unknown,
): Promise<ActionResult<Deuda>> {
  const usuarioId = await getCurrentUserId();
  if (!usuarioId) return { ok: false, error: authErrores.noAutenticado };

  const parsed = deshacerCobroDeudaIndividualSchema.safeParse(input);
  if (!parsed.success) return handleError(parsed.error);

  const existente = await deudaIndividualRepository.findById(
    usuarioId,
    parsed.data.id,
  );
  if (!existente) return { ok: false, error: deudasErrores.noEncontrada };
  if (existente.fechaPago === null) {
    return { ok: false, error: deudasErrores.noCobrada };
  }

  const actualizada = await deudaIndividualRepository.deshacerCobro(
    usuarioId,
    parsed.data.id,
  );
  if (!actualizada) return { ok: false, error: deudasErrores.noEncontrada };

  await auditarMovimiento({
    usuarioId,
    entidad: 'deudas',
    entidadId: parsed.data.id,
    accion: 'editar',
    valorAnterior: existente,
    valorNuevo: actualizada,
  });

  revalidarPantallas('individual', ['gastos']);
  return { ok: true, data: actualizada };
}

export async function eliminarDeudaIndividual(
  input: unknown,
): Promise<ActionResult<null>> {
  const usuarioId = await getCurrentUserId();
  if (!usuarioId) return { ok: false, error: authErrores.noAutenticado };

  const parsed = eliminarDeudaIndividualSchema.safeParse(input);
  if (!parsed.success) return handleError(parsed.error);

  const existente = await deudaIndividualRepository.findById(
    usuarioId,
    parsed.data.id,
  );
  if (!existente) return { ok: false, error: deudasErrores.noEncontrada };

  await deudaIndividualRepository.delete(usuarioId, parsed.data.id);
  await auditarMovimiento({
    usuarioId,
    entidad: 'deudas',
    entidadId: parsed.data.id,
    accion: 'eliminar',
    valorAnterior: existente,
  });

  revalidarPantallas('individual', ['gastos']);
  return { ok: true, data: null };
}
