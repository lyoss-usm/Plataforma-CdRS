import {
	opcionesSolicitudWebSchema,
	solicitudWebCreadaSchema,
	type DatosFormularioSolicitud
} from '$lib/schemas';
import { pedir, pedirArchivo, type Resultado } from './cliente';

/** Cliente del formulario público de solicitud (wiki § Solicitud web, #4). */

export function obtenerOpciones(idJuego: number, senal?: AbortSignal) {
	return pedir(`/api/solicitudes/opciones?idJuego=${idJuego}`, {
		schema: opcionesSolicitudWebSchema,
		senal
	});
}

/** HTML estático de `static/legal/`; sin caché para ver siempre la última versión. */
export async function obtenerTerminos(senal?: AbortSignal): Promise<Resultado<string>> {
	const r = await pedirArchivo('/legal/terminos-y-condiciones.html', {
		senal,
		init: { cache: 'no-cache' }
	});
	if (!r.ok) return r;

	return { ok: true, dato: (await r.dato.blob.text()).trim() };
}

/** El endpoint lee `FormData` (los mismos nombres de campo del formulario). */
export function crearSolicitud(datos: DatosFormularioSolicitud) {
	const formulario = new FormData();

	for (const [campo, valor] of Object.entries(datos)) {
		if (valor !== undefined) formulario.set(campo, String(valor));
	}

	return pedir('/api/solicitudes', {
		method: 'POST',
		cuerpo: formulario,
		schema: solicitudWebCreadaSchema,
		errorPorDefecto: 'No pudimos registrar la solicitud. Inténtalo nuevamente.'
	});
}
