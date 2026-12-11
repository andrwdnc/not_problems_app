import { Suspense } from 'react';
import { DeudasPendientes } from '@/components/features/DeudasPendientes';
import { GastosList } from '@/components/features/GastosList';
import { PagosPrevistosMes } from '@/components/features/PagosPrevistosMes';
import { GastosSectionSkeleton } from '@/components/features/skeletons';
import type { VistaPantallaGastos } from '@/vistas/pantallas';

async function SeccionGastos({ vista }: { vista: Promise<VistaPantallaGastos> }) {
  const v = await vista;

  return (
    <div className="space-y-6">
      {/* Las deudas no dependen del mes: se muestran siempre, también sin mes. */}
      <DeudasPendientes deudas={v.deudas} variante={v.variante} />

      {v.sinMes !== null ? (
        <p className="text-sm text-brand-muted">{v.sinMes}</p>
      ) : (
        <>
          <PagosPrevistosMes
            pagos={v.pagosPrevistosMes}
            variante={v.variante}
          />
          <GastosList
            gastos={v.gastos as never}
            usuarios={v.usuarios}
            variante={v.variante}
          />
        </>
      )}
    </div>
  );
}

export function PantallaGastos({
  titulo,
  vista,
}: {
  titulo: string;
  vista: Promise<VistaPantallaGastos>;
}) {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold tracking-tight text-brand-navy">{titulo}</h1>
      <Suspense fallback={<GastosSectionSkeleton />}>
        <SeccionGastos vista={vista} />
      </Suspense>
    </div>
  );
}
