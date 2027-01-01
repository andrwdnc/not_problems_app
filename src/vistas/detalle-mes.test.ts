import { describe, expect, it } from 'vitest';
import {
  cifrasDeResumenIndividual,
  cifrasDeResumenMes,
} from './cifras-mes';
import {
  derivarCartasDetalle,
  derivarDetalleMesVista,
  type RotulosDetalleMes,
} from './detalle-mes';

/**
 * EL NÚMERO QUE ACABA PINTADO, no solo el que pasa por el mapa.
 *
 * `cifras-mes.test.ts` vigila el adaptador. Este archivo vigila la última
 * frontera: que la carta que el usuario ve en la pantalla lleve la cifra con el
 * porcentaje aplicado en las DOS áreas. Es el test que habría detectado la
 * regresión desde el lado del usuario ("en conjunta sale el aportado con el
 * porcentaje, en individual sale el sueldo íntegro"), sin necesidad de abrir un
 * navegador.
 *
 * Al ser derivación pura, se testea sin renderizar.
 */
/** Una persona con sueldo de 3.000,00 € que aporta el 50 %. Céntimos enteros. */
const SUELDO = 300_000;
const CUOTA = 150_000;
const GASTADO = 42_000;
const PRESUPUESTO = 200_000;

const ROTULOS: RotulosDetalleMes = {
  aportacion: 'Aportado',
  gastado: 'Gastado',
  presupuesto: 'Presupuesto',
  saldo: 'Ahorro',
  deficit: 'Déficit',
};

/** En el área individual la primera cifra es la cuota propia, no lo aportado. */
const ROTULOS_INDIVIDUAL: RotulosDetalleMes = {
  ...ROTULOS,
  aportacion: 'Cuota',
};

describe('la carta de aportación muestra la cuota en las dos áreas', () => {
  it('el área individual no muestra el sueldo íntegro', () => {
    const cifras = cifrasDeResumenIndividual({
      cuota: CUOTA,
      disponible: CUOTA - GASTADO,
      presupuesto: PRESUPUESTO,
      gastado: GASTADO,
      numeroGastos: 3,
    });

    const cartas = derivarCartasDetalle(cifras, ROTULOS_INDIVIDUAL);
    const aportacion = cartas[0];

    expect(aportacion.etiqueta).toBe(ROTULOS_INDIVIDUAL.aportacion);
    expect(aportacion.valor).toBe(CUOTA);
    expect(aportacion.valor).not.toBe(SUELDO);
  });

  it('las dos áreas pintan la misma cifra con la misma realidad', () => {
    const conjunta = derivarCartasDetalle(
      cifrasDeResumenMes({
        aportado: CUOTA,
        presupuesto: PRESUPUESTO,
          ahorro: 98_000,
        gastado: GASTADO,
        numeroGastos: 3,
      }),
      ROTULOS,
    );
    const individual = derivarCartasDetalle(
      cifrasDeResumenIndividual({
        cuota: CUOTA,
        disponible: CUOTA - GASTADO,
        presupuesto: PRESUPUESTO,
          gastado: GASTADO,
        numeroGastos: 3,
      }),
      ROTULOS_INDIVIDUAL,
    );

    // La estructura y la cifra son las mismas, pero el rótulo NO: en la
    // conjunta "Aportado" es lo que va al bote común y en la individual "Cuota"
    // es el complemento que queda para gasto personal. Llamarlas igual haría
    // que la misma palabra apuntara a lados opuestos del reparto.
    expect(individual[0].valor).toBe(conjunta[0].valor);
    expect(individual[0].tono).toBe(conjunta[0].tono);
    expect(individual[0].etiqueta).toBe(ROTULOS_INDIVIDUAL.aportacion);
    expect(individual[0].etiqueta).not.toBe(conjunta[0].etiqueta);
  });
});

describe('estructura de las cartas', () => {
  const cifras = cifrasDeResumenIndividual({
    cuota: CUOTA,
    disponible: CUOTA - GASTADO,
    presupuesto: PRESUPUESTO,
    gastado: GASTADO,
    numeroGastos: 3,
  });

  it('el orden es parte del contrato: aportación, gastado, presupuesto, saldo', () => {
    const cartas = derivarCartasDetalle(cifras, ROTULOS);

    expect(cartas.map((c) => c.etiqueta)).toEqual([
      ROTULOS.aportacion,
      ROTULOS.gastado,
      ROTULOS.presupuesto,
      ROTULOS.saldo,
    ]);
  });


  it('un saldo negativo se rotula como déficit y se pinta en positivo', () => {
    // El signo lo cuentan el rótulo y el color, no la cifra: repetir el "-" dentro
    // del número leería "−120,00 €" bajo un rótulo que ya dice "Déficit".
    const enDeficit = derivarCartasDetalle(
      { ...cifras, saldo: -12_000 },
      ROTULOS,
    );
    const cartaSaldo = enDeficit[3];

    expect(cartaSaldo.etiqueta).toBe('Déficit');
    expect(cartaSaldo.valor).toBe(-12_000);
    expect(cartaSaldo.absoluto).toBe(true);
  });

  it('solo la carta de saldo se pinta en absoluto', () => {
    const cartas = derivarCartasDetalle(cifras, ROTULOS);

    expect(cartas.filter((c) => c.absoluto)).toHaveLength(1);
  });

  it('una cifra sin fijar se conserva como null, no como 0', () => {
    // `null` = "todavía no lo has rellenado"; `0` = "has decidido que es cero".
    const cartas = derivarCartasDetalle(
      { ...cifras, presupuesto: null },
      ROTULOS,
    );

    expect(cartas[2].valor).toBeNull();
  });
});

describe('derivarDetalleMesVista: alta de gasto desde el detalle', () => {
  const base = {
    cifras: cifrasDeResumenMes({
      aportado: CUOTA,
      presupuesto: PRESUPUESTO,
      ahorro: 98_000,
      gastado: GASTADO,
      numeroGastos: 0,
    }),
    rotulos: ROTULOS,
    hrefVolver: '/conjunta/historico',
    titulo: 'Diciembre 2026',
    gastos: [],
    formatearFecha: (f: string) => f,
    sinGastos: 'Sin gastos en este mes.',
    recurrente: 'Recurrente',
    variante: 'conjunta' as const,
    puedeEditar: false,
    puedeEliminar: false,
  };

  it('propaga el enlace de alta cuando el mes admite gastos nuevos', () => {
    const vista = derivarDetalleMesVista({
      ...base,
      hrefAnadirGasto: '/conjunta/gastos/nuevo?mes=m1',
    });

    expect(vista.hrefAnadirGasto).toBe('/conjunta/gastos/nuevo?mes=m1');
  });

  it('deja el enlace en null cuando el mes está congelado', () => {
    const vista = derivarDetalleMesVista({
      ...base,
      puedeEditar: true,
      puedeEliminar: true,
      hrefAnadirGasto: null,
    });

    expect(vista.hrefAnadirGasto).toBeNull();
  });
});
