import { adaptadorDeCuenta } from '@/presenters';
import { GestionDeudas } from '@/components/features/GestionDeudas';

export const dynamic = 'force-dynamic';

export default async function DeudasPage({
  params,
}: {
  params: { cuenta: string };
}) {
  const contexto = adaptadorDeCuenta(params.cuenta);
  const vista = await contexto.vistaGestionDeudas();
  return <GestionDeudas variante={vista.variante} deudas={vista.deudas} />;
}
