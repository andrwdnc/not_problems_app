import { describe, expect, it } from 'vitest';
import {
  deudaSchema,
  editarDeudaSchema,
  cobrarDeudaSchema,
  deshacerCobroDeudaSchema,
  eliminarDeudaSchema,
} from './deuda';
import { deudasValidaciones } from '@/literals';

const payloadValido = {
  deudor: 'Dani',
  detalle: 'Kebab',
  importe: '8,00',
  fechaDeuda: '2026-08-08',
};

describe('deudaSchema', () => {
  it('acepta un alta válida y convierte el importe a céntimos', () => {
    const resultado = deudaSchema.safeParse(payloadValido);
    expect(resultado.success).toBe(true);
    if (resultado.success) {
      expect(resultado.data.importe).toBe(800);
      expect(resultado.data.deudor).toBe('Dani');
      expect(resultado.data.fechaDeuda).toBe('2026-08-08');
    }
  });

  it('recorta espacios del deudor y del detalle', () => {
    const resultado = deudaSchema.safeParse({
      ...payloadValido,
      deudor: '  Dani  ',
      detalle: '  Kebab  ',
    });
    expect(resultado.success).toBe(true);
    if (resultado.success) {
      expect(resultado.data.deudor).toBe('Dani');
      expect(resultado.data.detalle).toBe('Kebab');
    }
  });

  it('exige deudor y detalle', () => {
    const sinDeudor = deudaSchema.safeParse({ ...payloadValido, deudor: '  ' });
    const sinDetalle = deudaSchema.safeParse({ ...payloadValido, detalle: '' });
    expect(sinDeudor.success).toBe(false);
    expect(sinDetalle.success).toBe(false);
  });

  it('rechaza un importe no positivo con el literal de validación', () => {
    const resultado = deudaSchema.safeParse({ ...payloadValido, importe: '0' });
    expect(resultado.success).toBe(false);
    if (!resultado.success) {
      expect(
        resultado.error.issues.some(
          (i) => i.message === deudasValidaciones.importePositivo,
        ),
      ).toBe(true);
    }
  });

  it('rechaza fechas con formato incorrecto o días inexistentes', () => {
    for (const fecha of ['08/08/2026', '2026-2-8', '2026-02-30']) {
      const resultado = deudaSchema.safeParse({
        ...payloadValido,
        fechaDeuda: fecha,
      });
      expect(resultado.success).toBe(false);
      if (!resultado.success) {
        expect(
          resultado.error.issues.some(
            (i) => i.message === deudasValidaciones.fechaInvalida,
          ),
        ).toBe(true);
      }
    }
  });
});

describe('editarDeudaSchema', () => {
  it('requiere el id y acepta el resto de campos', () => {
    const resultado = editarDeudaSchema.safeParse({
      id: '123e4567-e89b-12d3-a456-426614174000',
      ...payloadValido,
    });
    expect(resultado.success).toBe(true);
    if (resultado.success) {
      expect(resultado.data.id).toBe('123e4567-e89b-12d3-a456-426614174000');
      expect(resultado.data.importe).toBe(800);
    }
  });

  it('rechaza un id que no es uuid', () => {
    expect(
      editarDeudaSchema.safeParse({ id: 'no-es-uuid', ...payloadValido }).success,
    ).toBe(false);
  });
});

describe('cobrarDeudaSchema', () => {
  it('acepta solo el id (cobro de un toque) y una fecha opcional', () => {
    const id = '123e4567-e89b-12d3-a456-426614174000';
    expect(cobrarDeudaSchema.safeParse({ id }).success).toBe(true);
    expect(
      cobrarDeudaSchema.safeParse({ id, fechaPago: '2027-01-10' }).success,
    ).toBe(true);
  });

  it('rechaza una fecha de cobro con formato inválido', () => {
    expect(
      cobrarDeudaSchema.safeParse({
        id: '123e4567-e89b-12d3-a456-426614174000',
        fechaPago: '10-01-2027',
      }).success,
    ).toBe(false);
  });
});

describe('deshacerCobroDeudaSchema y eliminarDeudaSchema', () => {
  it('solo aceptan el id', () => {
    const id = '123e4567-e89b-12d3-a456-426614174000';
    expect(deshacerCobroDeudaSchema.safeParse({ id }).success).toBe(true);
    expect(eliminarDeudaSchema.safeParse({ id }).success).toBe(true);
    expect(eliminarDeudaSchema.safeParse({ id: 'no-es-uuid' }).success).toBe(
      false,
    );
  });
});
