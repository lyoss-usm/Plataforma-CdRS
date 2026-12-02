import { json } from '@sveltejs/kit';
import { altaEjemplarSchema } from '$lib/schemas';
import { leerCuerpo } from '$lib/server/respuestas';
import {
	autorizarInventario,
	crearEjemplar,
	respuestaErrorInventario
} from '$lib/server/inventario';
import type { RequestHandler } from './$types';

// Alta de Ejemplar con idEjemplar generado por el sistema (wiki §2.1).
export const POST: RequestHandler = async ({ request, locals }) => {
	const noAutorizado = autorizarInventario(locals.staff, 'inventario:editar');
	if (noAutorizado) return noAutorizado;

	const { datos, error: invalido } = await leerCuerpo(request, altaEjemplarSchema);
	if (invalido) return invalido;

	try {
		const { dato: ejemplar, error } = await crearEjemplar(locals.supabase, datos);
		if (error) return respuestaErrorInventario(error, 'No se pudo crear el ejemplar');

		return json({ ejemplar }, { status: 201 });
	} catch (error) {
		console.error('No se pudo crear el ejemplar:', error);
		return json({ error: 'Error interno del servidor' }, { status: 500 });
	}
};
