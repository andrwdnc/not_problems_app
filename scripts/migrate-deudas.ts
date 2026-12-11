import { Client } from 'pg';
import { config } from 'dotenv';

config({ path: '.env.local' });

const url = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
if (!url) {
  console.error('Falta DIRECT_URL/DATABASE_URL en .env.local');
  process.exit(1);
}

/**
 * Migración ADITIVA de las DEUDAS (dinero que te deben).
 *
 * No toca ninguna tabla existente: crea `deudas` y añade el valor `deudas` al
 * enum de auditoría. Es idempotente: se puede ejecutar varias veces sin efecto
 * (el despliegue comparte una única Supabase entre dev y producción).
 */
async function main() {
  const client = new Client({ connectionString: url });
  await client.connect();

  try {
    await client.query('BEGIN');

    // 1. Enum de auditoría: la tabla nueva se audita como las demás.
    const enumInfo = await client.query(`
      SELECT e.enumlabel
      FROM pg_type t
      JOIN pg_enum e ON e.enumtypid = t.oid
      WHERE t.typname = 'entidad_enum'
    `);
    if (!enumInfo.rows.some((r) => r.enumlabel === 'deudas')) {
      await client.query(
        `ALTER TYPE entidad_enum ADD VALUE IF NOT EXISTS 'deudas'`,
      );
      console.log('Enum entidad_enum ampliado: + deudas');
    } else {
      console.log('Enum entidad_enum: sin cambios (deudas ya presente)');
    }

    // 2. Tabla. Sin `mes_id`: las deudas no forman parte de la contabilidad
    //    mensual. `fecha_pago` NULL = pendiente.
    await client.query(`
      CREATE TABLE IF NOT EXISTS public.deudas (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        usuario_id uuid REFERENCES public.usuarios(id),
        deudor text NOT NULL,
        detalle text NOT NULL,
        importe bigint NOT NULL,
        fecha_deuda date NOT NULL,
        fecha_pago date,
        creado_por uuid NOT NULL REFERENCES public.usuarios(id),
        fecha_creacion timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT deudas_importe_positivo CHECK (importe > 0),
        CONSTRAINT deudas_fecha_pago_posterior CHECK (
          fecha_pago IS NULL OR fecha_pago >= fecha_deuda
        )
      )
    `);

    // 3. Índices: la lectura siempre filtra por dueño y, en el bloque, por
    //    estado de cobro.
    await client.query(
      `CREATE INDEX IF NOT EXISTS deudas_usuario_idx ON public.deudas(usuario_id)`,
    );
    await client.query(
      `CREATE INDEX IF NOT EXISTS deudas_usuario_fecha_pago_idx ON public.deudas(usuario_id, fecha_pago)`,
    );

    await client.query('COMMIT');
    console.log('Migración de deudas completada.');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error('Error al migrar:', err);
  process.exit(1);
});
