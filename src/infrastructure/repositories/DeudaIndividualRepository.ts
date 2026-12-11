import { and, eq } from 'drizzle-orm';
import { db } from '../db';
import { deudas } from '../db/schema';
import type { Deuda } from '@/domain/entities';
import type {
  ActualizarDeudaInput,
  CrearDeudaInput,
  DeudaIndividualRepository,
} from '@/domain/ports/repositories';

/**
 * Repositorio OWNER-FIRST de las deudas del ÁREA INDIVIDUAL.
 *
 * El primer parámetro es siempre el usuario de la sesión y entra en el WHERE de
 * todas las operaciones. Una fila de otra persona no existe para este
 * repositorio, aunque se conozca el id.
 */
export class DeudaIndividualDrizzleRepository
  implements DeudaIndividualRepository
{
  async findById(usuarioId: string, id: string): Promise<Deuda | null> {
    const result = await db.query.deudas.findFirst({
      where: and(eq(deudas.id, id), eq(deudas.usuarioId, usuarioId)),
    });
    return (result as Deuda) ?? null;
  }

  async findAll(usuarioId: string): Promise<Deuda[]> {
    const result = await db.query.deudas.findMany({
      where: eq(deudas.usuarioId, usuarioId),
      orderBy: [deudas.fechaDeuda, deudas.fechaCreacion],
    });
    return result as Deuda[];
  }

  async create(data: CrearDeudaInput): Promise<Deuda> {
    const [result] = await db
      .insert(deudas)
      .values({
        usuarioId: data.usuarioId,
        deudor: data.deudor,
        detalle: data.detalle,
        importe: data.importe,
        fechaDeuda: data.fechaDeuda,
        fechaPago: null,
        creadoPor: data.creadoPor,
      })
      .returning();
    return result as Deuda;
  }

  async update(
    usuarioId: string,
    id: string,
    data: ActualizarDeudaInput,
  ): Promise<Deuda | null> {
    const [result] = await db
      .update(deudas)
      .set({ ...data })
      .where(and(eq(deudas.id, id), eq(deudas.usuarioId, usuarioId)))
      .returning();
    return (result as Deuda) ?? null;
  }

  async delete(usuarioId: string, id: string): Promise<void> {
    await db
      .delete(deudas)
      .where(and(eq(deudas.id, id), eq(deudas.usuarioId, usuarioId)));
  }

  async marcarCobrada(
    usuarioId: string,
    id: string,
    fechaPago: string,
  ): Promise<Deuda | null> {
    return this.update(usuarioId, id, { fechaPago });
  }

  async deshacerCobro(
    usuarioId: string,
    id: string,
  ): Promise<Deuda | null> {
    return this.update(usuarioId, id, { fechaPago: null });
  }
}
