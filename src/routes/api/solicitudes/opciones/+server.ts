import { obtenerOpcionesSolicitud } from '$lib/server/solicitudes';
import { camposDeZod, respuestaError } from '$lib/server/respuestas';
import { json } from '@sveltejs/kit';
import { z } from 'zod';
import type { RequestHandler } from './$types';

const consultaOpcionesSchema = z.object({
	idJuego: z.coerce.number().int().positive()
});

export const GET: RequestHandler = async ({ url, locals }) => {
	const validacion = consultaOpcionesSchema.safeParse({
		idJuego: url.searchParams.get('idJuego')
	});

	if (!validacion.success) {
		return respuestaError(400, 'El identificador del juego no es válido.', {
			codigo: 'datos_invalidos',
			campos: camposDeZod(validacion.error)
		});
	}

	try {
		const opciones = await obtenerOpcionesSolicitud(locals.supabase, validacion.data.idJuego);
		return json(opciones);
	} catch (error) {
		console.error('No se pudieron obtener las opciones de la solicitud:', error);

		return respuestaError(500, 'No se pudieron cargar las opciones de la solicitud.', {
			codigo: 'error_interno'
		});
	}
};
