import Link from 'next/link';
import { Card } from '@/components/ui/Card';
import { deudas as L } from '@/literals';
import { rutaDeudas, type VarianteCuenta } from '@/lib/cuenta';
import type { DeudasVista } from '@/vistas/deudas';

interface Props {
  deudas: DeudasVista;
  variante: VarianteCuenta;
}

/**
 * Resumen compacto de DEUDAS en la pantalla de Gastos.
 *
 * Solo enseña cuántas quedan pendientes y enlaza a la página de gestión: el
 * detalle, el alta, la edición y el cobro viven allí (`GestionDeudas`), igual
 * que los pagos previstos. Las deudas no dependen del mes abierto, así que este
 * bloque se pinta también cuando no hay mes.
 */
export function DeudasResumen({ deudas, variante }: Props) {
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold text-brand-navy">
          {L.titulo}
        </h2>
        <Link
          href={rutaDeudas(variante)}
          className="text-sm font-medium text-brand-primary"
        >
          {L.gestionar}
        </Link>
      </div>

      <Card>
        {deudas.numeroPendientes === 0 ? (
          <p className="text-sm text-brand-muted">{L.sinPendientes}</p>
        ) : (
          <p className="text-sm font-medium text-brand-ink">
            {L.pendientes(deudas.numeroPendientes)}
          </p>
        )}
      </Card>
    </section>
  );
}
