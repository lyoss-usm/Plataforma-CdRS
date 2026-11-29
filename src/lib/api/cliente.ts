import type { z } from 'zod';

/**
 * Cliente API común (capa 3, #54): una sola forma de llamar a los endpoints propios y de leer sus
 * errores. Las funciones por endpoint de `src/lib/api/*` se apoyan en `pedir`; los modelos de
 * pantalla solo reciben un `Resultado` y muestran `error`, nunca hacen `fetch`.
 */

/** Códigos que genera el cliente; el resto viene del endpoint (`{ error, codigo }`). */
export type CodigoCliente = 'sesion_expirada' | 'red' | 'cancelado' | 'respuesta_invalida';

export type Resultado<T = null> =
	| { ok: true; dato: T }
	| { ok: false; status: number; error: string; codigo?: CodigoCliente | (string & {}) };

export interface OpcionesPedido<T> {
	method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
	/** Se envía como JSON. */
	cuerpo?: unknown;
	/** Valida la respuesta exitosa; sin schema, `dato` es `null`. */
	schema?: z.ZodType<T>;
	/** Mensaje si el endpoint falla sin decir por qué. */
	errorPorDefecto?: string;
	senal?: AbortSignal;
	/** Inyectable para pruebas o para el `fetch` de un `load`. */
	fetch?: typeof fetch;
}

const MENSAJES = {
	sesion_expirada: 'Tu sesión expiró. Vuelve a iniciar sesión.',
	red: 'Sin conexión con el servidor. Inténtalo de nuevo.',
	cancelado: 'La consulta se canceló.',
	respuesta_invalida: 'El servidor respondió algo inesperado. Inténtalo de nuevo.'
} satisfies Record<CodigoCliente, string>;

function fallo(status: number, codigo: CodigoCliente): Resultado<never> {
	return { ok: false, status, error: MENSAJES[codigo], codigo };
}

/** Une `error` con los `detalles` por campo que devuelve `leerCuerpo` al fallar zod. */
function mensajeDeError(cuerpo: unknown, porDefecto: string): string {
	if (!cuerpo || typeof cuerpo !== 'object') return porDefecto;

	const { error, detalles } = cuerpo as { error?: unknown; detalles?: unknown };
	const mensaje = typeof error === 'string' && error ? error : porDefecto;
	const campos =
		detalles && typeof detalles === 'object'
			? Object.values(detalles)
					.flat()
					.filter((d) => typeof d === 'string')
			: [];

	return campos.length > 0 ? `${mensaje}: ${campos.join(', ')}` : mensaje;
}

export async function pedir<T = null>(
	url: string,
	opciones: OpcionesPedido<T> = {}
): Promise<Resultado<T>> {
	const { method = 'GET', cuerpo, schema, errorPorDefecto = 'Error del servidor' } = opciones;
	const conCuerpo = cuerpo !== undefined;

	let res: Response;
	try {
		res = await (opciones.fetch ?? fetch)(url, {
			method,
			headers: conCuerpo ? { 'content-type': 'application/json' } : undefined,
			body: conCuerpo ? JSON.stringify(cuerpo) : undefined,
			signal: opciones.senal
		});
	} catch (e) {
		const cancelado = e instanceof DOMException && e.name === 'AbortError';
		return fallo(0, cancelado ? 'cancelado' : 'red');
	}

	// Sin sesión, el guard de /admin redirige a /login (HTML) y fetch sigue la redirección.
	if (res.redirected && new URL(res.url).pathname === '/login') {
		return fallo(401, 'sesion_expirada');
	}

	const datos: unknown = await res.json().catch(() => null);

	if (!res.ok) {
		const codigo = (datos as { codigo?: unknown } | null)?.codigo;
		return {
			ok: false,
			status: res.status,
			error: mensajeDeError(datos, errorPorDefecto),
			codigo: typeof codigo === 'string' ? codigo : undefined
		};
	}

	if (!schema) return { ok: true, dato: null as T };

	const validacion = schema.safeParse(datos);
	if (!validacion.success) {
		console.error(`Respuesta inesperada de ${method} ${url}:`, validacion.error);
		return fallo(res.status, 'respuesta_invalida');
	}

	return { ok: true, dato: validacion.data };
}
