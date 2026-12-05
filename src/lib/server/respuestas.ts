import { json } from '@sveltejs/kit';
import { z } from 'zod';
import type { PostgrestError } from '@supabase/supabase-js';
import type { RespuestaError } from '$lib/schemas/common';

/**
 * Formato único de error de los endpoints (#54): `{ error, codigo?, campos? }` (`respuestaErrorSchema`).
 * El endpoint traduce aquí el error de Postgres; el cliente API lo devuelve como `Resultado` y el
 * modelo de pantalla solo lo muestra.
 */

export function respuestaError(
	status: number,
	error: string,
	extra: Omit<RespuestaError, 'error'> = {}
): Response {
	return json({ error, ...extra } satisfies RespuestaError, { status });
}

/** Primer mensaje por campo (`path[0]`) de un error de zod. */
export function camposDeZod(error: z.ZodError): Record<string, string> {
	const campos: Record<string, string> = {};

	for (const issue of error.issues) {
		const campo = issue.path[0];
		if (typeof campo === 'string') campos[campo] ??= issue.message;
	}

	return campos;
}

/** Valida el cuerpo JSON; si falla devuelve la respuesta 400 con los errores por campo. */
export async function leerCuerpo<T extends z.ZodType>(
	request: Request,
	schema: T
): Promise<{ datos: z.infer<T>; error: null } | { datos: null; error: Response }> {
	const cuerpo = await request.json().catch(() => undefined);
	const validacion = schema.safeParse(cuerpo);

	if (!validacion.success) {
		return {
			datos: null,
			error: respuestaError(400, 'Datos inválidos', {
				codigo: 'datos_invalidos',
				campos: camposDeZod(validacion.error),
				detalles: z.flattenError(validacion.error).fieldErrors as Record<string, string[]>
			})
		};
	}

	return { datos: validacion.data, error: null };
}

/** Mensajes de un módulo para los errores de Postgres que puede provocar. */
export interface MensajesPostgres {
	/**
	 * Por nombre de restricción (UNIQUE, FK). Se busca en `message`: con RLS, Postgres omite el
	 * `details` de los duplicados («Key (…)=(…) already exists»), pero siempre nombra la restricción.
	 */
	restricciones?: Record<string, string>;
	/** Campo del formulario de cada restricción: el mensaje va también en `campos` para marcarlo. */
	camposRestricciones?: Record<string, string>;
	/** 42501. Sin definir, el mensaje de la RPC (que ya viene en español). */
	sinPermiso?: string;
	/** 23514 (CHECK o trigger que valida la fila). */
	invalido?: string;
}

const CODIGOS: Record<string, { status: number; codigo: string }> = {
	'42501': { status: 403, codigo: 'sin_permiso' },
	'23505': { status: 409, codigo: 'duplicado' },
	'23503': { status: 409, codigo: 'en_uso' },
	'23514': { status: 409, codigo: 'invalido' }
};

/**
 * Traduce un error de Postgres o de una RPC a la respuesta del endpoint. Las RPC de negocio lanzan
 * `P0001` con el mensaje para el usuario y un `hint` que identifica el caso (`*_inexistente` = 404).
 */
export function respuestaErrorPostgres(
	error: PostgrestError,
	contexto: string,
	mensajes: MensajesPostgres = {}
): Response {
	if (error.code === 'P0001') {
		const status = error.hint?.endsWith('_inexistente') ? 404 : 409;
		return respuestaError(status, error.message, { codigo: error.hint || 'regla_de_negocio' });
	}

	const conocido = CODIGOS[error.code];

	if (conocido) {
		const restriccion = Object.entries(mensajes.restricciones ?? {}).find(([nombre]) =>
			error.message.includes(`"${nombre}"`)
		);
		const mensaje =
			restriccion?.[1] ??
			{
				'42501': mensajes.sinPermiso ?? error.message,
				'23505': 'El registro ya existe.',
				'23503': 'El registro está en uso y no se puede eliminar.',
				'23514': mensajes.invalido ?? 'Los datos no cumplen las reglas del registro.'
			}[error.code]!;

		const campo = restriccion && mensajes.camposRestricciones?.[restriccion[0]];

		return respuestaError(conocido.status, mensaje, {
			codigo: conocido.codigo,
			...(campo ? { campos: { [campo]: mensaje } } : {})
		});
	}

	console.error(`${contexto}:`, error);
	return respuestaError(500, 'Error interno del servidor', { codigo: 'error_interno' });
}
