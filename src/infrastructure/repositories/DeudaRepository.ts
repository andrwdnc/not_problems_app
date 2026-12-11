import { and, eq, isNull } from 'drizzle-orm';
import { db } from '../db';
import { deudas } from '../db/schema';
import type { Deuda } from '@/domain/entities';
import type {
  ActualizarDeudaInput,
  CrearDeudaInput,
  DeudaRepository,
} from '@/domain/ports/repositories';

/**
 * Repositorio de las DEUDAS de la CUENTA CONJUNTA.
 *
 * El `usuario_id IS NULL` forma parte de TODAS las consultas: una deuda
 * personal del área individual no puede leerse, editarse ni borrarse desde la
 * conjunta aunque se conozca su id.
 */
export class DeudaDrizzleRepository implements DeudaRepository {
  async findById(id: string): Promise<Deuda | null> {
    const result = await db.query.deudas.findFirst({
      where: and(eq(deudas.id, id), isNull(deudas.usuarioId)),
    });
    return (result as Deuda) ?? null;
  }

  async findAll(): Promise<Deuda[]> {
    const result = await db.query.deudas.findMany({
      where: isNull(deudas.usuarioId),
      orderBy: [deudas.fechaDeuda, deudas.fechaCreacion],
    });
    return result as Deuda[];
  }

  async create(data: CrearDeudaInput): Promise<Deuda> {
    const [result] = await db
      .insert(deudas)
      .values({
        usuarioId: null,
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
    id: string,
    data: ActualizarDeudaInput,
  ): Promise<Deuda | null> {
    const [result] = await db
      .update(deudas)
      .set({ ...data })
      .where(and(eq(deudas.id, id), isNull(deudas.usuarioId)))
      .returning();
    return (result as Deuda) ?? null;
  }

  async delete(id: string): Promise<void> {
    await db
      .delete(deudas)
      .where(and(eq(deudas.id, id), isNull(deudas.usuarioId)));
  }

  async marcarCobrada(id: string, fechaPago: string): Promise<Deuda | null> {
    return this.update(id, { fechaPago });
  }

  async deshacerCobro(id: string): Promise<Deuda | null> {
    return this.update(id, { fechaPago: null });
  }
}
