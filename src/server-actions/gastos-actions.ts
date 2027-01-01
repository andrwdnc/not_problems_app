'use server';

import { gastoSchema, editarGastoSchema, eliminarGastoSchema } from './schemas/gasto';
import { gastoRepository, mesRepository, pagoPrevistoRepository } from './repositories';
import { revalidarPantallas } from './revalidacion';
import { auditarMovimiento } from '@/infrastructure/audit/auditarMovimiento';
import { ventanaEdicionGastos } from '@/domain/rules/VentanaEdicionGastos';
import { getCurrentUserId } from '@/server/auth';
import type { Gasto } from '@/domain/entities';
import type { ActionResult } from './action-result';
import { handleError } from './action-result';
import { authErrores, gastosErrores } from '@/literals';

function mesDeFecha(fecha: string): { anio: number; mes: number } {
  const [anio, mes] = fecha.split('-').map(Number);
  return { anio, mes };
}

export async function crearGasto(
  input: unknown,
): Promise<ActionResult<Gasto>> {
  const usuarioId = await getCurrentUserId();
  if (!usuarioId) {
    return { ok: false, error: authErrores.noAutenticado };
  }

  const parsed = gastoSchema.safeParse(input);
  if (!parsed.success) {
    return handleError(parsed.error);
  }

  const data = parsed.data;

  // El mes al que afecta viene dado por la fecha del gasto (no por el mes
  // abierto en el formulario). La ventana de edición se comprueba ANTES de
  // tocar la BD: un intento en un mes congelado no debe crear el registro del
  // mes como efecto colateral.
  const { anio, mes } = mesDeFecha(data.fechaGasto);
  const ventana = ventanaEdicionGastos({
    hoy: new Date(),
    anioGasto: anio,
    mesGasto: mes,
  });
  if (!ventana.puedeCrear) {
    return { ok: false, error: gastosErrores.mesCongeladoNuevos };
  }

  // Se obtiene (o crea) el mes de forma idempotente: si el registro de ese mes
  // aún no existe —p. ej. un gasto "olvidado" de un mes previo— se crea,
  // evitando asignar el gasto al mes equivocado.
  const { mes: mesDelGasto, creado } = await mesRepository.findOrCreate({ anio, mes });
  const mesId = mesDelGasto.id;

  // Si la creación del gasto "olvidado" materializó el registro del mes en la
  // BD, ese alta también se audita (regla de auditoría obligatoria §5.5).
  if (creado) {
    await auditarMovimiento({
      usuarioId,
      entidad: 'meses',
      entidadId: mesId,
      accion: 'crear',
      valorNuevo: { anio, mes },
    });
  }

  const gasto = await gastoRepository.create({
    mesId,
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
    entidad: 'gastos',
    entidadId: gasto.id,
    accion: 'crear',
    valorNuevo: gasto,
  });

  if (data.pagoPrevistoId) {
    try {
      await pagoPrevistoRepository.marcarPagado(
        data.pagoPrevistoId,
        anio,
        gasto.id,
      );
    } catch {
      // No crítico: el gasto ya se creó; el recordatorio puede marcarse a mano.
    }
  }

  revalidarPantallas('conjunta', ['inicio', 'gastos', 'historico']);

  return { ok: true, data: gasto };
}

export async function editarGasto(
  input: unknown,
): Promise<ActionResult<Gasto>> {
  const usuarioId = await getCurrentUserId();
  if (!usuarioId) {
    return { ok: false, error: authErrores.noAutenticado };
  }

  const parsed = editarGastoSchema.safeParse(input);
  if (!parsed.success) {
    return handleError(parsed.error);
  }

  const data = parsed.data;
  const existente = await gastoRepository.findById(data.id);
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

  const actualizado = await gastoRepository.update(data.id, {
    categoria: data.categoria,
    detalle: data.detalle,
    importe: data.importe,
    fechaGasto: data.fechaGasto,
    esRecurrente: data.esRecurrente,
  });

  await auditarMovimiento({
    usuarioId,
    entidad: 'gastos',
    entidadId: existente.id,
    accion: 'editar',
    valorAnterior: existente,
    valorNuevo: actualizado,
  });

  revalidarPantallas('conjunta', ['inicio', 'gastos', 'historico']);

  return { ok: true, data: actualizado };
}

export async function eliminarGasto(
  input: unknown,
): Promise<ActionResult<void>> {
  const usuarioId = await getCurrentUserId();
  if (!usuarioId) {
    return { ok: false, error: authErrores.noAutenticado };
  }

  const parsed = eliminarGastoSchema.safeParse(input);
  if (!parsed.success) {
    return handleError(parsed.error);
  }

  const { id } = parsed.data;
  const existente = await gastoRepository.findById(id);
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

  await gastoRepository.delete(id);

  await auditarMovimiento({
    usuarioId,
    entidad: 'gastos',
    entidadId: id,
    accion: 'eliminar',
    valorAnterior: existente,
  });

  revalidarPantallas('conjunta', ['inicio', 'gastos', 'historico']);

  return { ok: true, data: undefined };
}