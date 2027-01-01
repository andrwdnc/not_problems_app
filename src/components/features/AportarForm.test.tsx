import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { formatCurrency } from '@/lib/formatters/currency';
import { formatShortDate } from '@/lib/formatters/date';
import { aportar as aportarLiterales } from '@/literals';
import { textoExacto } from '@/test/texto';
import type {
  Aportacion,
  Mes,
  PresupuestoIndividual,
  Usuario,
} from '@/domain/entities';

// Las Server Actions se mockean para poder comprobar que el componente
// compartido NO las invoca por su cuenta y para que ningún test toque la BD.
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));

vi.mock('@/server-actions/aportaciones-actions', () => ({
  fijarSueldo: vi.fn(),
  editarSueldo: vi.fn(),
  fijarPorcentaje: vi.fn(),
  fijarPresupuesto: vi.fn(),
  editarPresupuesto: vi.fn(),
}));

vi.mock('@/server-actions/individual-actions', () => ({
  fijarSueldoIndividual: vi.fn(),
  editarSueldoIndividual: vi.fn(),
  fijarPorcentajeIndividual: vi.fn(),
  fijarPresupuestoIndividual: vi.fn(),
  editarPresupuestoIndividual: vi.fn(),
}));

import { AportarForm } from '@/components/features/AportarForm';
import {
  fijarPresupuesto,
  editarPresupuesto,
} from '@/server-actions/aportaciones-actions';
import {
  fijarPresupuestoIndividual,
  editarPresupuestoIndividual,
} from '@/server-actions/individual-actions';

const MES = (porcentaje: number | null, presupuesto: number | null = null) =>
  ({
    id: 'm1',
    anio: 2026,
    mes: 9,
    porcentaje,
    porcentajeFijadoPor: null,
    porcentajeFechaRegistro: null,
    presupuesto,
    presupuestoFijadoPor: null,
    presupuestoFechaRegistro: null,
    fechaApertura: new Date(),
  }) as Mes;

const USUARIOS = [
  { id: 'u1', username: 'ana' },
  { id: 'u2', username: 'beto' },
] as Usuario[];

const APORTACION = (
  id: string,
  usuarioId: string,
  sueldo: number,
  importeAportado: number | null,
): Aportacion => ({
  id,
  mesId: 'm1',
  usuarioId,
  sueldo,
  importeAportado,
  fechaRegistro: new Date(),
});

/** Fecha fija para las aserciones de trazabilidad del presupuesto. */
const FECHA = new Date('2026-09-01T10:00:00.000Z');

const PRESUPUESTO_INDIVIDUAL = (
  presupuesto: number,
): PresupuestoIndividual => ({
  id: 'p1',
  mesId: 'm1',
  usuarioId: 'u1',
  presupuesto,
  fijadoPor: 'u1',
  fechaRegistro: FECHA,
});

/**
 * `AportarForm` es el MISMO componente para las dos áreas de cuenta. El
 * contrato que fijan estos tests: en la conjunta se teclea el % de lo común y
 * en la individual el porcentaje propio (el servidor lo traduce con el
 * complemento), y todo lo demás —inmutabilidad, marcadores, campos de
 * formulario, presupuesto— se comporta igual sin duplicar código.
 *
 * COBERTURA LIMITADA (deliberada): aquí se afirma lo observable (estructura,
 * campos, estados, inmutabilidad) y NO la invocación de las Server Actions: esa
 * lógica se comprueba en `server-actions/*.test.ts`, que es donde vive.
 *
 * Los formularios usan `onSubmit` (no `action={fn}`, ver el comentario del
 * componente): React ejecuta las Actions de formulario dentro de una transition,
 * y los `setState` de dentro —como el que enciende el spinner— no se confirman
 * hasta que esta termina, así que el indicador de carga no se llegaba a ver.
 */
describe('AportarForm', () => {
  describe('área conjunta: 2 sueldos', () => {
    it('pinta una tarjeta por cada usuario', () => {
      render(
        <AportarForm
          mes={MES(null)}
          usuarios={USUARIOS}
          aportaciones={[APORTACION('a1', 'u1', 200000, null)]}
        />,
      );

      expect(screen.getByText('ana')).toBeInTheDocument();
      expect(screen.getByText('beto')).toBeInTheDocument();
      // Solo ana tiene sueldo: beto sigue en estado pendiente.
      expect(screen.getAllByText(aportarLiterales.pendiente)).toHaveLength(1);
    });

    it('muestra sueldo e importe aportado cuando ya están fijados', () => {
      render(
        <AportarForm
          mes={MES(30)}
          usuarios={USUARIOS}
          aportaciones={[APORTACION('a1', 'u1', 200000, 60000)]}
        />,
      );

      // El sueldo fijado se muestra como valor del input (editable), no como
      // texto plano. Se busca el input por su etiqueta y se comprueba su valor.
      const inputsSueldo = screen.getAllByLabelText(
        aportarLiterales.sueldoIntegro,
      ) as HTMLInputElement[];
      // ana es el primer usuario y tiene sueldo 200000 céntimos = "2000,00".
      expect(inputsSueldo[0].value).toBe('2000,00');
      expect(
        screen.getAllByText(textoExacto(formatCurrency(60000))).length,
      ).toBeGreaterThan(0);
      expect(screen.getAllByText(aportarLiterales.importeAportado)).toHaveLength(2);
    });

    it('renderiza un formulario de sueldo por usuario pendiente', () => {
      render(
        <AportarForm
          mes={MES(null)}
          usuarios={USUARIOS}
          aportaciones={[APORTACION('a1', 'u1', 200000, null)]}
        />,
      );

      // Ambos usuarios tienen formulario de sueldo (el de ana ya tiene valor,
      // el de beto está vacío): cada uno puede editar/guardar su sueldo.
      expect(
        screen.getAllByRole('textbox', { name: aportarLiterales.sueldoIntegro }),
      ).toHaveLength(2);
    });

    it('incluye la tarjeta de presupuesto', () => {
      render(
        <AportarForm mes={MES(30, 400000)} usuarios={USUARIOS} aportaciones={[]} />,
      );

      expect(
        screen.getByText(aportarLiterales.presupuestoGastos),
      ).toBeInTheDocument();
      expect(
        screen.getAllByText(textoExacto(formatCurrency(400000))).length,
      ).toBeGreaterThan(0);
    });

    it('muestra el campo de presupuesto precargado para editarlo aunque ya exista', () => {
      render(
        <AportarForm mes={MES(30, 400000)} usuarios={USUARIOS} aportaciones={[]} />,
      );

      const input = screen.getByLabelText(
        aportarLiterales.presupuestoUnicoMes,
      ) as HTMLInputElement;
      expect(input.value).toBe('4000,00');
      expect(
        screen.getByRole('button', { name: aportarLiterales.actualizarPresupuesto }),
      ).toBeInTheDocument();
    });

    it('muestra el total de la cuenta conjunta sumando las aportaciones', () => {
      render(
        <AportarForm
          mes={MES(30)}
          usuarios={USUARIOS}
          aportaciones={[
            APORTACION('a1', 'u1', 200000, 60000),
            APORTACION('a2', 'u2', 100000, 30000),
          ]}
        />,
      );

      expect(
        screen.getByText(aportarLiterales.totalCuentaConjunta),
      ).toBeInTheDocument();
      expect(
        screen.getByText(textoExacto(formatCurrency(90000))),
      ).toBeInTheDocument();
    });
  });

  describe('área individual: 1 sueldo', () => {
    it('pinta una única tarjeta de sueldo', () => {
      render(
        <AportarForm
          mes={MES(30)}
          usuarios={[USUARIOS[0]]}
          aportaciones={[APORTACION('a1', 'u1', 200000, 60000)]}
          variante="individual"
        />,
      );

      expect(screen.getByText('ana')).toBeInTheDocument();
      expect(screen.queryByText('beto')).not.toBeInTheDocument();
      // MI cuota: 200.000 × 70 % (complemento del 30 % compartido).
      expect(
        screen.getByText(textoExacto(formatCurrency(140000))),
      ).toBeInTheDocument();
    });

    it('pinta el importe con MI porcentaje y no con el compartido', () => {
      // Regresión: la tarjeta pintaba `aportacion.importeAportado`, que es
      // sueldo × % COMPARTIDO (lo que se va a la cuenta común). Toda el área
      // individual se mide contra MI cuota (sueldo × complemento) y la tarjeta
      // de porcentaje de abajo enseña el complemento, así que con la cifra
      // guardada la pantalla se contradecía a sí misma: 70 % arriba, importe del
      // 30 % abajo.
      render(
        <AportarForm
          mes={MES(30)}
          usuarios={[USUARIOS[0]]}
          aportaciones={[APORTACION('a1', 'u1', 200000, 60000)]}
          variante="individual"
        />,
      );

      // 200.000 céntimos × 70 % = 140.000, no los 60.000 de lo común.
      expect(
        screen.getByText(textoExacto(formatCurrency(140000))),
      ).toBeInTheDocument();
      expect(
        screen.queryByText(textoExacto(formatCurrency(60000))),
      ).not.toBeInTheDocument();
      // Las dos tarjetas de la pantalla hablan del mismo reparto.
      expect(screen.getByText('70%')).toBeInTheDocument();
      // La cifra es la cuota propia, no lo aportado a la cuenta común: el
      // rótulo lo dice para no llamar "Aportado" a lados opuestos del reparto.
      expect(screen.getByText(aportarLiterales.cuota)).toBeInTheDocument();
      expect(
        screen.queryByText(aportarLiterales.importeAportado),
      ).not.toBeInTheDocument();
    });

    it('no expone ningún campo de usuario en el formulario de sueldo', () => {
      const { container } = render(
        <AportarForm
          mes={MES(null)}
          usuarios={[USUARIOS[0]]}
          aportaciones={[]}
          variante="individual"
        />,
      );

      // Frontera de privacidad comprobable sin enviar nada: el formulario solo
      // declara `name="sueldo"`. No hay `usuarioId` que el cliente pudiera
      // Falsear, ni siquiera por accidente. En la conjunta ocurre igual (el
      // `usuarioId` se añade en el payload, no en el DOM).
      expect(
        container.querySelector('input[name="usuarioId"]'),
      ).toBeNull();
      expect(
        container.querySelector('form input[name="sueldo"]'),
      ).not.toBeNull();
    });

    it('incluye la tarjeta de presupuesto (paridad: también en el área individual)', () => {
      // El presupuesto es la misma funcionalidad en las dos áreas. Lo único que
      // cambia es de dónde se lee: en la conjunta viene dentro de `mes`, en la
      // individual llega como `presupuestoIndividual` porque es un tope POR
      // persona y no cabe en `Mes`.
      render(
        <AportarForm
          mes={MES(30)}
          usuarios={[USUARIOS[0]]}
          aportaciones={[]}
          variante="individual"
        />,
      );

      // Sin presupuesto fijado, la tarjeta aparece con su formulario: la
      // funcionalidad existe y se puede fijar.
      expect(
        screen.getByText(aportarLiterales.presupuestoGastos),
      ).toBeInTheDocument();
      expect(
        screen.getByLabelText(aportarLiterales.presupuestoUnicoMes),
      ).toBeInTheDocument();
    });

    it('pinta el presupuesto individual y lo deja editable precargado', () => {
      render(
        <AportarForm
          mes={MES(30)}
          usuarios={[USUARIOS[0]]}
          aportaciones={[]}
          variante="individual"
          presupuestoIndividual={PRESUPUESTO_INDIVIDUAL(250000)}
        />,
      );

      expect(
        screen.getByText(textoExacto(formatCurrency(250000))),
      ).toBeInTheDocument();
      // Paridad con la conjunta: editable durante el mes actual, igual que el
      // sueldo, con el importe vigente precargado.
      const input = screen.getByLabelText(
        aportarLiterales.presupuestoUnicoMes,
      ) as HTMLInputElement;
      expect(input.value).toBe('2500,00');
      expect(
        screen.getByRole('button', { name: aportarLiterales.actualizarPresupuesto }),
      ).toBeInTheDocument();
      // Trazabilidad: "Fijado por ana el ...". El `usuarios` del área individual
      // contiene al propio usuario, así que el mismo bloque de la tarjeta sirve.
      expect(
        screen.getByText(
          aportarLiterales.fijadoPor('ana', formatShortDate(FECHA)),
        ),
      ).toBeInTheDocument();
    });

    it('ignora el presupuesto del mes cuando el área es la individual', () => {
      // `mes.presupuesto` es el tope ÚNICO de la cuenta conjunta. Si el área
      // individual lo pintara, mostraría un presupuesto que no es suyo: una fila
      // de otra área filtrándose en esta pantalla.
      render(
        <AportarForm
          mes={MES(30, 400000)}
          usuarios={[USUARIOS[0]]}
          aportaciones={[]}
          variante="individual"
        />,
      );

      expect(
        screen.queryByText(textoExacto(formatCurrency(400000))),
      ).not.toBeInTheDocument();
      expect(
        screen.getByLabelText(aportarLiterales.presupuestoUnicoMes),
      ).toBeInTheDocument();
    });

    it('rotula el porcentaje como propio, no como compartido', () => {
      render(
        <AportarForm
          mes={MES(null)}
          usuarios={[USUARIOS[0]]}
          aportaciones={[]}
          variante="individual"
        />,
      );

      // El mismo campo de formulario guarda cosas distintas en cada área
      // (aquí el porcentaje propio; el servidor lo traduce al compartido), así
      // que el rótulo lo dice explícitamente.
      expect(
        screen.getByRole('heading', {
          name: aportarLiterales.porcentajePropio,
        }),
      ).toBeInTheDocument();
      expect(
        screen.getByLabelText(aportarLiterales.porcentajePropio),
      ).toBeInTheDocument();
      expect(
        screen.queryByLabelText(aportarLiterales.porcentajeCompartido),
      ).not.toBeInTheDocument();
    });

    it('declara el mismo campo de porcentaje que la conjunta', () => {
      render(
        <AportarForm
          mes={MES(null)}
          usuarios={[USUARIOS[0]]}
          aportaciones={[]}
          variante="individual"
        />,
      );

      // Mismo campo de formulario: se manda "porcentaje" sin usuarioId y el
      // servidor decide qué almacena.
      const campo = screen.getByLabelText(aportarLiterales.porcentajePropio);
      expect(campo).toHaveAttribute('name', 'porcentaje');
      expect(campo).toHaveAttribute('required');
      expect(campo).toHaveAttribute('inputmode', 'decimal');
    });

    it('previsualiza en vivo el porcentaje que quedará para la cuenta común', () => {
      render(
        <AportarForm
          mes={MES(null)}
          usuarios={[USUARIOS[0]]}
          aportaciones={[]}
          variante="individual"
        />,
      );

      const campo = screen.getByLabelText(aportarLiterales.porcentajePropio);
      // Al escribir 45 (el porcentaje propio), lo común queda en el complemento: 55.
      fireEvent.change(campo, { target: { value: '45' } });

      expect(
        screen.getByText(aportarLiterales.porcentajeCompartidoPreview('55')),
      ).toBeInTheDocument();

      // Una cifra invalida del reparto no previsualiza nada: no se adelanta un
      // complemento de un valor que el servidor va a rechazar.
      fireEvent.change(campo, { target: { value: '4' } });
      expect(
        screen.queryByText(aportarLiterales.porcentajeCompartidoPreview('96')),
      ).not.toBeInTheDocument();
      // Con un reparto acordado válido el aviso reaparece.
      fireEvent.change(campo, { target: { value: '9,5' } });
      expect(
        screen.queryByText(aportarLiterales.porcentajeCompartidoPreview('90,5')),
      ).not.toBeInTheDocument();
      fireEvent.change(campo, { target: { value: '12,5' } });
      expect(
        screen.getByText(aportarLiterales.porcentajeCompartidoPreview('87,5')),
      ).toBeInTheDocument();
    });
  });

  describe('paridad de comportamiento entre las dos áreas', () => {
    it('bloquea el porcentaje una vez fijado, con el candado en ambas', () => {
      const { unmount } = render(
        <AportarForm mes={MES(30)} usuarios={USUARIOS} aportaciones={[]} />,
      );
      expect(screen.getByText('30%')).toBeInTheDocument();
      expect(
        screen.queryByLabelText(aportarLiterales.porcentajeCompartido),
      ).not.toBeInTheDocument();
      unmount();

      render(
        <AportarForm
          mes={MES(30)}
          usuarios={[USUARIOS[0]]}
          aportaciones={[]}
          variante="individual"
        />,
      );
      expect(screen.getByText('70%')).toBeInTheDocument();
      expect(
        screen.queryByLabelText(aportarLiterales.porcentajePropio),
      ).not.toBeInTheDocument();
    });

    it('deja el importe aportado en "pendiente" hasta que hay porcentaje', () => {
      // El estado inicial de una aportación con sueldo pero sin %: la UI no
      // inventa la cifra, muestra el aviso para que se vea que falta el dato.
      const { rerender } = render(
        <AportarForm
          mes={MES(null)}
          usuarios={USUARIOS}
          aportaciones={[APORTACION('a1', 'u1', 200000, null)]}
        />,
      );
      // Dos usuarios = dos avisos de "pendiente de porcentaje".
      expect(
        screen.getAllByText(aportarLiterales.pendientePorcentaje),
      ).toHaveLength(2);

      // Con el mismo sueldo y porcentaje ya fijado para ambos usuarios, la
      // Server Action devuelve las aportaciones recalculadas y el componente las
      // pinta sin tocar nada más.
      rerender(
        <AportarForm
          mes={MES(30)}
          usuarios={USUARIOS}
          aportaciones={[
            APORTACION('a1', 'u1', 200000, 60000),
            APORTACION('a2', 'u2', 100000, 30000),
          ]}
        />,
      );
      expect(
        screen.queryByText(aportarLiterales.pendientePorcentaje),
      ).not.toBeInTheDocument();
      expect(
        screen.getAllByText(textoExacto(formatCurrency(60000))).length,
      ).toBeGreaterThan(0);
    });

    it('muestra el aviso de pendiente del importe si el % aún no está fijado', () => {
      render(
        <AportarForm
          mes={MES(null)}
          usuarios={USUARIOS}
          aportaciones={[APORTACION('a1', 'u1', 200000, null)]}
        />,
      );

      // Dos usuarios = dos avisos de "pendiente de porcentaje".
      expect(
        screen.getAllByText(aportarLiterales.pendientePorcentaje),
      ).toHaveLength(2);
    });

    it('muestra la misma nota de inmutabilidad en las dos áreas', () => {
      const { unmount } = render(
        <AportarForm mes={MES(null)} usuarios={USUARIOS} aportaciones={[]} />,
      );
      expect(screen.getByText(aportarLiterales.notaInamovible)).toBeInTheDocument();
      unmount();

      render(
        <AportarForm
          mes={MES(null)}
          usuarios={[USUARIOS[0]]}
          aportaciones={[]}
          variante="individual"
        />,
      );
      expect(screen.getByText(aportarLiterales.notaInamovible)).toBeInTheDocument();
    });

    it('arranca sin mensaje de error', () => {
      const { container } = render(
        <AportarForm
          mes={MES(null)}
          usuarios={[USUARIOS[0]]}
          aportaciones={[]}
          variante="individual"
        />,
      );

      // El banner de error solo existe después de una mutación fallida; en el
      // estado inicial no debe estar en el DOM.
      expect(container.querySelector('.bg-financial-negativeBg')).toBeNull();
    });
  });

  describe('alta inicial del presupuesto (regresión del sombreado de variable)', () => {
    it('en la conjunta sin presupuesto llama a fijarPresupuesto, no a editarPresupuesto', async () => {
      vi.clearAllMocks();
      vi.mocked(fijarPresupuesto).mockResolvedValue({
        ok: true,
        data: {
          ...MES(30, 50000),
          presupuestoFijadoPor: 'u1',
          presupuestoFechaRegistro: FECHA,
        },
      } as never);

      render(
        <AportarForm mes={MES(30)} usuarios={USUARIOS} aportaciones={[]} />,
      );

      fireEvent.change(screen.getByLabelText(aportarLiterales.presupuestoUnicoMes), {
        target: { value: '500' },
      });
      fireEvent.submit(
        screen.getByRole('button', { name: aportarLiterales.fijarPresupuesto }).closest('form')!,
      );

      await waitFor(() => {
        expect(fijarPresupuesto).toHaveBeenCalledWith({
          mesId: 'm1',
          presupuesto: '500',
        });
      });
      expect(editarPresupuesto).not.toHaveBeenCalled();
    });

    it('en la individual sin presupuesto llama a fijarPresupuestoIndividual, no a editar', async () => {
      vi.clearAllMocks();
      vi.mocked(fijarPresupuestoIndividual).mockResolvedValue({
        ok: true,
        data: PRESUPUESTO_INDIVIDUAL(50000),
      } as never);

      render(
        <AportarForm
          mes={MES(30)}
          usuarios={[USUARIOS[0]]}
          aportaciones={[]}
          variante="individual"
        />,
      );

      fireEvent.change(screen.getByLabelText(aportarLiterales.presupuestoUnicoMes), {
        target: { value: '500' },
      });
      fireEvent.submit(
        screen.getByRole('button', { name: aportarLiterales.fijarPresupuesto }).closest('form')!,
      );

      await waitFor(() => {
        expect(fijarPresupuestoIndividual).toHaveBeenCalledWith({
          mesId: 'm1',
          presupuesto: '500',
        });
      });
      expect(editarPresupuestoIndividual).not.toHaveBeenCalled();
    });
  });
});