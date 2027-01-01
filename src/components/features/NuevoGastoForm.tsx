'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Chip } from '@/components/ui/Chip';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card } from '@/components/ui/Card';
import { CATEGORIAS, type Categoria } from '@/domain/value-objects/Categoria';
import { crearGasto } from '@/server-actions/gastos-actions';
import { crearGastoIndividual } from '@/server-actions/individual-actions';
import { gastoForm, formatos } from '@/literals';
import {
  camposGastoConMes,
  rutaGastos,
  type VarianteCuenta,
} from '@/lib/cuenta';

interface GastoFormProps {
  mesId: string;
  /** Variante de cuenta: conjunta (por defecto) o individual (IA-1). */
  variante?: VarianteCuenta;
  /** Valores precargados (p. ej. desde un pago previsto). */
  prefill?: {
    detalle: string;
    categoria: string;
    importe: string;
    fechaGasto: string;
    pagoPrevistoId: string;
  } | null;
  /** Fecha inicial del alta (`null` = hoy). */
  fechaInicial?: string | null;
  /** Límites del input de fecha cuando el alta apunta a un mes concreto. */
  fechaMin?: string | null;
  fechaMax?: string | null;
  /** Ruta de vuelta tras guardar; por defecto, la lista de gastos. */
  hrefExito?: string | null;
}

export function NuevoGastoForm({
  mesId,
  variante = 'conjunta',
  prefill = null,
  fechaInicial = null,
  fechaMin = null,
  fechaMax = null,
  hrefExito = null,
}: GastoFormProps) {
  const router = useRouter();
  const [importe, setImporte] = useState(prefill?.importe ?? '');
  const [categoria, setCategoria] = useState<Categoria>(
    (prefill?.categoria as Categoria) ?? 'Vivienda',
  );
  const [detalle, setDetalle] = useState(prefill?.detalle ?? '');
  const [fecha, setFecha] = useState(
    prefill?.fechaGasto ?? fechaInicial ?? new Date().toISOString().slice(0, 10),
  );
  const [recurrente, setRecurrente] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  // Freno síncrono: el estado `enviando` se actualiza en el siguiente render y
  // dos envíos en el mismo tick podrían colarse antes de que el botón se
  // deshabilite. El ref bloquea el segundo envío al instante.
  const enviandoRef = useRef(false);
  const pagoPrevistoId = prefill?.pagoPrevistoId;

  // POR QUÉ `onSubmit` Y NO `action={guardar}`.
  //
  // React ejecuta la función de `action` dentro de una transition ("Action"), y
  // los `setState` que ocurren dentro de una transition NO se confirman hasta
  // que esta termina. Con `action={guardar}`, el `setEnviando(true)` que pinta
  // el spinner solo se pintaba al volver de la Server Action —cuando ya se había
  // puesto a `false`—, así que el botón parecía no responder. Un manejador de
  // evento normal confirma la actualización de inmediato, y el spinner se ve
  // durante toda la llamada.
  function handleSubmit(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    void guardar(new FormData(evento.currentTarget));
  }

  async function guardar(formData: FormData) {
    // Sin este freno, un segundo clic (o Enter) mientras la petición está en
    // vuelo mandaría el gasto dos veces: el botón se deshabilita en el render
    // siguiente, pero este guard cubre la ventana anterior.
    if (enviandoRef.current) return;
    enviandoRef.current = true;
    setEnviando(true);
    setError(null);
    try {
      const campos = {
        categoria,
        detalle,
        importe: formData.get('importe') as string,
        fechaGasto: fecha,
        esRecurrente: recurrente,
        ...(pagoPrevistoId ? { pagoPrevistoId } : {}),
      };
      // En variante individual el payload NO lleva mesId (el esquema .strict()
      // lo rechazaría y el mes se deriva de fechaGasto); en conjunta se conserva.
      const accion = variante === 'individual' ? crearGastoIndividual : crearGasto;
      const resultado = await accion(camposGastoConMes(variante, campos, mesId));

      if (!resultado.ok) {
        setError(resultado.error);
        return;
      }
      router.push(hrefExito ?? rutaGastos(variante));
      router.refresh();
    } finally {
      enviandoRef.current = false;
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="rounded-3xl bg-brand-navy p-6 text-center">
        <p className="text-sm text-brand-sky">{gastoForm.importe}</p>
        <input
          name="importe"
          type="text"
          inputMode="decimal"
          autoComplete="off"
          pattern="[0-9]*[.,]?[0-9]*"
          value={importe}
          onChange={(e) => setImporte(e.target.value)}
          placeholder="0,00"
          required
          className="mt-1 w-full bg-transparent text-center font-mono text-5xl font-bold text-white outline-none placeholder:text-white/30"
        />
        <p className="mt-1 font-mono text-sm text-brand-sky">{formatos.sufijoEuro}</p>
      </div>

      <Card className="space-y-4">
        <div>
          <p className="mb-2 text-sm font-medium text-brand-muted">{gastoForm.categoria}</p>
          <div className="flex flex-wrap gap-2">
            {CATEGORIAS.map((c) => (
              <Chip
                key={c}
                active={categoria === c}
                onClick={() => setCategoria(c)}
              >
                {c}
              </Chip>
            ))}
          </div>
        </div>

        <Input
          id="nuevo-gasto-detalle"
          label={gastoForm.detalle}
          name="detalle"
          value={detalle}
          onChange={(e) => setDetalle(e.target.value)}
          placeholder={gastoForm.placeholderDetalle}
          required
        />

        <Input
          id="nuevo-gasto-fecha"
          label={gastoForm.fechaGasto}
          name="fecha"
          type="date"
          value={fecha}
          onChange={(e) => setFecha(e.target.value)}
          min={fechaMin ?? undefined}
          max={fechaMax ?? undefined}
          required
        />

        <label className="flex items-center justify-between">
          <span className="text-sm font-medium text-brand-ink">{gastoForm.recurrente}</span>
          <input
            type="checkbox"
            checked={recurrente}
            onChange={(e) => setRecurrente(e.target.checked)}
            className="h-5 w-5 accent-brand-primary"
          />
        </label>
      </Card>

      <p className="text-center text-xs text-brand-muted">
        {gastoForm.notaMesGasto}
      </p>

      {error && (
        <p className="rounded-xl bg-financial-negativeBg p-3 text-center text-sm text-financial-negative">
          {error}
        </p>
      )}

      <Button type="submit" fullWidth loading={enviando} disabled={enviando}>
        {enviando ? gastoForm.guardando : gastoForm.guardar}
      </Button>
    </form>
  );
}