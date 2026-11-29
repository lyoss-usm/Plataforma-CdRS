import { z } from 'zod';

export const integerIdSchema = z.number().int().positive();
export const positiveIntegerSchema = z.number().int().positive();
export const nonNegativeIntegerSchema = z.number().int().nonnegative();
export const uuidSchema = z.string().uuid();
export const nonEmptyTextSchema = z.string().trim().min(1);
export const ejemplarIdSchema = nonEmptyTextSchema;
export const nullableTextSchema = z.string().trim().min(1).nullable();
export const nullableUrlSchema = z.string().trim().url().nullable();
export const timestampSchema = z.iso.datetime({ local: true, offset: true });
export const dateSchema = z.iso.date();

export const rutSchema = positiveIntegerSchema;
export const rolSchema = positiveIntegerSchema;
export const telefonoSchema = z
	.number()
	.int()
	.min(10_000_000, 'Ingresa los 8 dígitos posteriores a +56 9')
	.max(99_999_999, 'Ingresa los 8 dígitos posteriores a +56 9');

/**
 * Cuerpo de error de todos los endpoints propios (#54): `error` es el mensaje para el usuario,
 * `codigo` identifica el caso y `campos` lleva el mensaje por campo del formulario. `detalles`
 * (errores de zod por campo) solo lo agrega `leerCuerpo` en los endpoints de admin.
 */
export const respuestaErrorSchema = z.object({
	error: z.string(),
	codigo: z.string().optional(),
	campos: z.record(z.string(), z.string()).optional(),
	detalles: z.record(z.string(), z.array(z.string())).optional()
});
export type RespuestaError = z.infer<typeof respuestaErrorSchema>;
