import type { z } from 'zod';
import { respuestaErrorSchema } from '$lib/schemas/common';

/**
 * Cliente API común (capa 3, #54): una sola forma de llamar a los endpoints propios y de leer sus
 * errores. Las funciones por endpoint de `src/lib/api/*` se apoyan en `pedir`; los modelos de
 * pantalla solo reciben un `Resultado` y muestran `error`, nunca hacen `fetch`.
 */

/** Códigos que genera el cliente; el resto viene del endpoint (`{ error, codigo }`). */
export type CodigoCliente = 'sesion_expirada' | 'red' | 'cancelado' | 'respuesta_invalida';

export type Fallo = {
	ok: false;
	status: number;
	error: string;
	codigo?: CodigoCliente | (string & {});
	/** Mensaje por campo del formulario, si el endpoint lo indica. */
	campos?: Record<string, string>;
};

export type Resultado<T = null> = { ok: true; dato: T } | Fallo;

export interface OpcionesPedido<T> {
	method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
	/** Se envía como JSON, o tal cual si es un `FormData`. */
	cuerpo?: unknown;
	/** Valida la respuesta exitosa; sin schema, `dato` es `null`. */
	schema?: z.ZodType<T>;
	/** Mensaje si el endpoint falla sin decir por qué. */
	errorPorDefecto?: string;
	senal?: AbortSignal;
	/** Inyectable para pruebas o para el `fetch` de un `load`. */
	fetch?: typeof fetch;
	/** Opciones de `fetch` que no cubren las anteriores (p. ej. `cache`). */
	init?: Omit<RequestInit, 'method' | 'body' | 'headers' | 'signal'>;
}

export interface Archivo {
	nombre: string | null;
	blob: Blob;
}

const MENSAJES = {
	sesion_expirada: 'Tu sesión expiró. Vuelve a iniciar sesión.',
	red: 'Sin conexión con el servidor. Inténtalo de nuevo.',
	cancelado: 'La consulta se canceló.',
	respuesta_invalida: 'El servidor respondió algo inesperado. Inténtalo de nuevo.'
} satisfies Record<CodigoCliente, string>;

function fallo(status: number, codigo: CodigoCliente): Fallo {
	return { ok: false, status, error: MENSAJES[codigo], codigo };
}

/**
 * Lee el cuerpo de error único de los endpoints (`respuestaErrorSchema`). Si no lo trae (p. ej. un
 * error propio de SvelteKit, en inglés), se usa el mensaje por defecto de la llamada.
 */
function falloDeRespuesta(res: Response, datos: unknown, porDefecto: string): Fallo {
	const cuerpo = respuestaErrorSchema.safeParse(datos);

	if (!cuerpo.success) {
		return { ok: false, status: res.status, error: porDefecto };
	}

	const { error, codigo, campos, detalles } = cuerpo.data;
	const mensaje = error || porDefecto;
	// Los `detalles` de `leerCuerpo` se suman al mensaje (así los muestran el cajero y el inventario).
	const extra = Object.values(detalles ?? {}).flat();

	return {
		ok: false,
		status: res.status,
		error: extra.length > 0 ? `${mensaje}: ${extra.join(', ')}` : mensaje,
		codigo,
		campos
	};
}

/** `fetch` con los errores de red, cancelación y sesión ya traducidos. */
async function solicitar(
	url: string,
	opciones: OpcionesPedido<unknown>
): Promise<Response | Fallo> {
	const { method = 'GET', cuerpo } = opciones;
	const esFormulario = typeof FormData !== 'undefined' && cuerpo instanceof FormData;
	const esJson = cuerpo !== undefined && !esFormulario;

	let res: Response;
	try {
		res = await (opciones.fetch ?? fetch)(url, {
			...opciones.init,
			method,
			headers: esJson ? { 'content-type': 'application/json' } : undefined,
			body: esFormulario ? cuerpo : esJson ? JSON.stringify(cuerpo) : undefined,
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

	return res;
}

export async function pedir<T = null>(
	url: string,
	opciones: OpcionesPedido<T> = {}
): Promise<Resultado<T>> {
	const { method = 'GET', schema, errorPorDefecto = 'Error del servidor' } = opciones;

	const res = await solicitar(url, opciones);
	if (!(res instanceof Response)) return res;

	const datos: unknown = await res.json().catch(() => null);

	if (!res.ok) return falloDeRespuesta(res, datos, errorPorDefecto);

	if (!schema) return { ok: true, dato: null as T };

	const validacion = schema.safeParse(datos);
	if (!validacion.success) {
		console.error(`Respuesta inesperada de ${method} ${url}:`, validacion.error);
		return fallo(res.status, 'respuesta_invalida');
	}

	return { ok: true, dato: validacion.data };
}

/** Descarga un archivo (CSV, ZIP, HTML estático…); `nombre` sale de `Content-Disposition`. */
export async function pedirArchivo(
	url: string,
	opciones: Omit<OpcionesPedido<never>, 'schema'> = {}
): Promise<Resultado<Archivo>> {
	const res = await solicitar(url, opciones);
	if (!(res instanceof Response)) return res;

	if (!res.ok) {
		const datos: unknown = await res.json().catch(() => null);
		return falloDeRespuesta(res, datos, opciones.errorPorDefecto ?? 'Error del servidor');
	}

	try {
		const nombre = res.headers.get('Content-Disposition')?.match(/filename="(.+?)"/)?.[1] ?? null;
		return { ok: true, dato: { nombre, blob: await res.blob() } };
	} catch (e) {
		const cancelado = e instanceof DOMException && e.name === 'AbortError';
		return fallo(0, cancelado ? 'cancelado' : 'red');
	}
}
