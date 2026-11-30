import { aportacionRepository, mesRepository } from './repositories';
import { auditarMovimiento } from '@/infrastructure/audit/auditarMovimiento';
import { calcularImporteAportado } from '@/domain/rules/CalculadoraAportacion';
import type { Aportacion, Mes } from '@/domain/entities';
import type { ActionResult } from './action-result';
import { aportacionErrores } from '@/literals';

/**
 * Núcleo de persistencia compartido de sueldos y porcentaje (D4). Contiene el
 * flujo completo: buscar → fijar/guardar (si nulo) → recálculo reactivo de
 * `importe_aportado` → auditoría. Sin 'use server' y sin revalidación: eso es
 * responsabilidad de los wrappers de las Server Actions.
 *
 * Las acciones conjuntas (`aportaciones-actions.ts`) lo llaman con los datos ya
 * validados por sus esquemas (que hoy aceptan `usuarioId` del cliente para el
 * sueldo conjunto); las individuales (`individual-actions.ts`) derivan el
 * dueño de la sesión. El recálculo es SIEMPRE este mismo camino (MP-1): el
 * sueldo individual y el porcentaje conjunto comparten el cálculo de
 * `importe_aportado`.
 */

/**
 * Guarda (o fija) el sueldo de `usuarioObjetivo` para un mes.
 *
 * Si `permitirEdicion` es false (comportamiento por defecto, §5.2), el sueldo
 * es inmutable una vez guardado. Si es true, se permite actualizar el sueldo
 * existente y se recalcula `importe_aportado` cuando el porcentaje del mes ya
 * está fijado. `actorId` es quien realiza la operación (auditoría).
 */
export async function fijarSueldoCore(
  actorId: string,
  usuarioObjetivo: string,
  data: { mesId: string; sueldo: number },
  permitirEdicion = false,
): Promise<ActionResult<Aportacion>> {
  const existente = await aportacionRepository.findByMesAndUsuario(
    data.mesId,
    usuarioObjetivo,
  );

  let aportacion: Aportacion;
  const esEdicion = existente != null && existente.sueldo != null;

  // Inmutabilidad del sueldo (§5.2): si no se permite editar y ya hay sueldo,
  // se rechaza.
  if (esEdicion && !permitirEdicion) {
    return { ok: false, error: aportacionErrores.sueldoYaFijado };
  }

  if (esEdicion) {
    aportacion = await aportacionRepository.update(existente.id, {
      sueldo: data.sueldo,
    });
  } else if (existente) {
    // La fila existe pero sin sueldo (por ejemplo, creada por generación
    // automática de mes): se rellena el sueldo.
    aportacion = await aportacionRepository.update(existente.id, {
      sueldo: data.sueldo,
    });
  } else {
    // Upsert idempotente: si otro llamado creó la fila entre medias (carrera),
    // se reutiliza la ganadora en lugar de violar el índice único.
    aportacion = await aportacionRepository.createSiNoExiste({
      mesId: data.mesId,
      usuarioId: usuarioObjetivo,
      sueldo: data.sueldo,
      importeAportado: null,
    });
  }

  // Cálculo reactivo: si el porcentaje del mes ya existe, calcular importe.
  const mes = await mesRepository.findById(data.mesId);
  if (mes?.porcentaje != null) {
    const importe = calcularImporteAportado(data.sueldo, mes.porcentaje);
    if (importe != null) {
      if (esEdicion && permitirEdicion) {
        // Al editar, siempre sobrescribir: el importe anterior quedó con el
        // sueldo viejo y hay que recalcularlo con el nuevo.
        aportacion = await aportacionRepository.update(aportacion.id, {
          importeAportado: importe,
        });
      } else {
        // Alta o relleno inicial: solo fijar si aún no tiene importe, para no
        // sobrescribir ante carreras concurrentes.
        const fijado = await aportacionRepository.fijarImporteAportadoSiNulo(
          aportacion.id,
          importe,
        );
        if (fijado) {
          aportacion = fijado;
        }
      }
    }
  }

  await auditarMovimiento({
    usuarioId: actorId,
    entidad: 'aportaciones',
    entidadId: aportacion.id,
    accion: esEdicion ? 'editar' : 'crear',
    valorAnterior: existente ?? null,
    valorNuevo: aportacion,
  });

  return { ok: true, data: aportacion };
}

/**
 * Fija el porcentaje único y compartido del mes. Inmutable una vez guardado.
 * Dispara el cálculo reactivo del importe_aportado de TODAS las aportaciones
 * del mes. `actorId` es quien fija (porcentajeFijadoPor + auditoría).
 */
export async function fijarPorcentajeCore(
  actorId: string,
  mesId: string,
  porcentajeConjunto: number,
): Promise<ActionResult<Mes>> {
  const mes = await mesRepository.findById(mesId);
  if (!mes) {
    return { ok: false, error: aportacionErrores.mesNoEncontrado };
  }

  // Fijación atómica: solo el primer llamador que encuentre el porcentaje aún
  // nulo podrá fijarlo; los concurrentes reciben null y no duplican auditoría.
  const actualizado = await mesRepository.fijarPorcentajeSiNulo(
    mesId,
    porcentajeConjunto,
    actorId,
  );

  if (!actualizado) {
    return { ok: false, error: aportacionErrores.porcentajeYaFijado };
  }

  // Recalcular importe_aportado de todas las aportaciones del mes. Cada una se
  // fija atómicamente (solo si aún no tenía importe) para mantener la
  // inmutabilidad ante carreras concurrentes.
  const aportaciones = await aportacionRepository.findByMes(mesId);
  for (const aportacion of aportaciones) {
    const importe = calcularImporteAportado(aportacion.sueldo, porcentajeConjunto);
    if (importe != null) {
      await aportacionRepository.fijarImporteAportadoSiNulo(
        aportacion.id,
        importe,
      );
    }
  }

  await auditarMovimiento({
    usuarioId: actorId,
    entidad: 'meses',
    entidadId: mesId,
    accion: 'editar',
    valorAnterior: mes,
    valorNuevo: actualizado,
  });

  return { ok: true, data: actualizado };
}