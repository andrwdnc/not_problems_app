'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, ChevronLeft, Pencil, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Input } from '@/components/ui/Input';
import { formatCurrency } from '@/lib/formatters/currency';
import { hoyISO } from '@/lib/formatters/date';
import { dialogo, deudas as L, deudasErrores } from '@/literals';
import { rutaGastos, type VarianteCuenta } from '@/lib/cuenta';
import type { DeudaVista, DeudasVista } from '@/vistas/deudas';
import {
  cobrarDeuda,
  cobrarDeudaIndividual,
  crearDeuda,
  crearDeudaIndividual,
  editarDeuda,
  editarDeudaIndividual,
  eliminarDeuda,
  eliminarDeudaIndividual,
} from '@/server-actions/deudas-actions';

interface Props {
  deudas: DeudasVista;
  variante: VarianteCuenta;
}

/**
 * PANTALLA DE GESTIÓN de DEUDAS ("Me deben").
 *
 * El resumen compacto de la pantalla de Gastos solo enseña cuántas quedan
 * pendientes y enlaza aquí: el detalle, el alta, la edición y el cobro viven en
 * esta página, siguiendo el mismo patrón que `GestionPagosPrevistos`.
 *
 * Es informativo: no suma ni resta del balance del mes y por eso se pinta
 * también cuando no hay mes abierto. Al cobrar, la deuda desaparece de la lista:
 * el cobro queda guardado en base de datos (`fecha_pago`) pero la app no muestra
 * las cobradas.
 */
export function GestionDeudas({ deudas, variante }: Props) {
  const router = useRouter();
  const esIndividual = variante === 'individual';

  const [formAbierto, setFormAbierto] = useState(false);
  const [editando, setEditando] = useState<DeudaVista | null>(null);
  const [deudor, setDeudor] = useState('');
  const [detalle, setDetalle] = useState('');
  const [importe, setImporte] = useState('');
  const [fechaDeuda, setFechaDeuda] = useState(hoyISO());
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const [cobrandoId, setCobrandoId] = useState<string | null>(null);
  const [errorAccion, setErrorAccion] = useState<string | null>(null);

  const [aEliminar, setAEliminar] = useState<DeudaVista | null>(null);
  const [eliminando, setEliminando] = useState(false);
  const [errorEliminar, setErrorEliminar] = useState<string | null>(null);

  function abrirNueva() {
    setEditando(null);
    setDeudor('');
    setDetalle('');
    setImporte('');
    setFechaDeuda(hoyISO());
    setError(null);
    setFormAbierto(true);
  }

  function abrirEditar(deuda: DeudaVista) {
    setEditando(deuda);
    setDeudor(deuda.deudor);
    setDetalle(deuda.detalle);
    setImporte((deuda.importe / 100).toString().replace('.', ','));
    setFechaDeuda(deuda.fechaDeuda);
    setError(null);
    setFormAbierto(true);
  }

  function cerrarForm() {
    setFormAbierto(false);
    setEditando(null);
  }

  async function guardar() {
    if (enviando) return;
    setEnviando(true);
    setError(null);

    const campos = { deudor, detalle, importe, fechaDeuda };
    try {
      const resultado =
        editando === null
          ? esIndividual
            ? await crearDeudaIndividual(campos)
            : await crearDeuda(campos)
          : esIndividual
            ? await editarDeudaIndividual({ id: editando.id, ...campos })
            : await editarDeuda({ id: editando.id, ...campos });

      if (!resultado.ok) {
        setError(resultado.error);
        return;
      }
      cerrarForm();
      router.refresh();
    } catch {
      setError(deudasErrores.errorGuardar);
    } finally {
      setEnviando(false);
    }
  }

  async function cobrar(deuda: DeudaVista) {
    if (cobrandoId) return;
    setCobrandoId(deuda.id);
    setErrorAccion(null);
    try {
      const entrada = { id: deuda.id, fechaPago: hoyISO() };
      const resultado = esIndividual
        ? await cobrarDeudaIndividual(entrada)
        : await cobrarDeuda(entrada);

      if (!resultado.ok) {
        setErrorAccion(resultado.error);
        return;
      }
      router.refresh();
    } catch {
      setErrorAccion(deudasErrores.errorCobrar);
    } finally {
      setCobrandoId(null);
    }
  }

  async function confirmarEliminar() {
    const deuda = aEliminar;
    if (!deuda || eliminando) return;
    setEliminando(true);
    setErrorEliminar(null);
    try {
      const resultado = esIndividual
        ? await eliminarDeudaIndividual({ id: deuda.id })
        : await eliminarDeuda({ id: deuda.id });

      if (!resultado.ok) {
        setErrorEliminar(resultado.error);
        return;
      }
      setAEliminar(null);
      router.refresh();
    } catch {
      setErrorEliminar(deudasErrores.errorEliminar);
    } finally {
      setEliminando(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Link
          href={rutaGastos(variante)}
          className="text-brand-muted"
          aria-label={L.volver}
        >
          <ChevronLeft />
        </Link>
        <h1 className="min-w-0 flex-1 text-xl font-bold text-brand-navy">
          {L.titulo}
        </h1>
        <button
          onClick={abrirNueva}
          className="flex items-center gap-1 text-sm font-medium text-brand-primary"
        >
          <Plus size={14} />
          {L.nueva}
        </button>
      </div>

      <p className="text-xs text-brand-muted">{L.nota}</p>

      {deudas.numeroPendientes > 0 && (
        <p className="font-mono text-sm tabular-nums text-brand-navy">
          {formatCurrency(deudas.totalPendiente)}
          <span className="ml-2 font-sans text-xs text-brand-muted">
            {L.pendientes(deudas.numeroPendientes)}
          </span>
        </p>
      )}

      {deudas.pendientes.length === 0 && !formAbierto && (
        <Card className="p-4">
          <p className="text-sm text-brand-muted">{L.sinPendientes}</p>
        </Card>
      )}

      {deudas.pendientes.length > 0 && (
        <div className="space-y-2">
          {deudas.pendientes.map((deuda) => (
            <Card key={deuda.id} className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-brand-ink">
                    {deuda.deudor} · {deuda.detalle}
                  </p>
                  <p className="text-xs text-brand-muted">
                    {L.debeDesde(deuda.fechaDeudaTexto)}
                  </p>
                </div>
                <p className="shrink-0 font-mono text-sm font-medium tabular-nums text-brand-navy">
                  {formatCurrency(deuda.importe)}
                </p>
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-end gap-1">
                <button
                  onClick={() => cobrar(deuda)}
                  disabled={cobrandoId === deuda.id}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-xl bg-financial-positiveBg px-3 text-xs font-medium text-financial-positive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-financial-positive disabled:opacity-60"
                >
                  <Check size={14} />
                  {cobrandoId === deuda.id ? L.cobrando : L.cobrar}
                </button>
                <button
                  onClick={() => abrirEditar(deuda)}
                  className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-brand-muted hover:text-brand-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
                  aria-label={L.editar}
                >
                  <Pencil size={15} />
                </button>
                <button
                  onClick={() => {
                    setErrorEliminar(null);
                    setAEliminar(deuda);
                  }}
                  className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-brand-muted hover:text-financial-negative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-financial-negative"
                  aria-label={L.eliminar}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {errorAccion && (
        <p className="rounded-xl bg-financial-negativeBg p-3 text-center text-sm text-financial-negative">
          {errorAccion}
        </p>
      )}

      {formAbierto && (
        <Card className="space-y-3 p-4">
          <h3 className="text-sm font-semibold text-brand-navy">
            {editando ? L.editar : L.nueva}
          </h3>
          <Input
            value={deudor}
            onChange={(e) => setDeudor(e.target.value)}
            placeholder={L.placeholderDeudor}
            aria-label={L.deudor}
          />
          <Input
            value={detalle}
            onChange={(e) => setDetalle(e.target.value)}
            placeholder={L.placeholderDetalle}
            aria-label={L.detalle}
          />
          <div className="grid grid-cols-2 gap-2">
            <Input
              value={importe}
              onChange={(e) => setImporte(e.target.value)}
              inputMode="decimal"
              placeholder="0,00"
              aria-label={L.importe}
              className="font-mono tabular-nums"
            />
            <Input
              type="date"
              value={fechaDeuda}
              onChange={(e) => setFechaDeuda(e.target.value)}
              aria-label={L.fechaDeuda}
            />
          </div>
          {error && (
            <p className="rounded-xl bg-financial-negativeBg p-3 text-center text-sm text-financial-negative">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <Button variant="ghost" onClick={cerrarForm} disabled={enviando}>
              {dialogo.cancelar}
            </Button>
            <Button onClick={guardar} disabled={enviando}>
              {enviando ? L.guardando : L.guardar}
            </Button>
          </div>
        </Card>
      )}

      <ConfirmDialog
        abierto={aEliminar !== null}
        titulo={L.confirmarEliminar}
        descripcion={
          aEliminar ? `${aEliminar.deudor} · ${aEliminar.detalle}` : undefined
        }
        textoCancelar={dialogo.cancelar}
        textoConfirmar={L.eliminar}
        cargando={eliminando}
        error={errorEliminar}
        onConfirmar={confirmarEliminar}
        onCancelar={() => setAEliminar(null)}
      />
    </div>
  );
}
