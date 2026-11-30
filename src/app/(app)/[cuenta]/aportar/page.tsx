import { adaptadorDeCuenta } from '@/presenters';
import { PantallaAportar } from '@/components/features/pantallas/PantallaAportar';
import { aportar } from '@/literals';

export const dynamic = 'force-dynamic';

/**
 * RUTA ÚNICA de APORTAR para las dos cuentas.
 *
 * Sueldo, porcentaje y presupuesto del mes. El título es el mismo en las dos
 * áreas; solo cambia de dónde salen los números, que lo resuelve el adaptador.
 */
export default function AportarPage({
  params,
}: {
  params: { cuenta: string };
}) {
  const contexto = adaptadorDeCuenta(params.cuenta);
  return (
    <PantallaAportar
      titulo={aportar.titulo}
      vista={contexto.vistaAportar()}
    />
  );
}
