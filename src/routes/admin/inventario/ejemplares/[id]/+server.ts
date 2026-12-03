import { json } from '@sveltejs/kit';
import { edicionEjemplarSchema } from '$lib/schemas';
import { ejemplarIdSchema } from '$lib/schemas/common';
import { leerCuerpo } from '$lib/server/respuestas';
import {
	actualizarEjemplar,
	autorizarInventario,
	respuestaErrorInventario
} from '$lib/server/inventario';
import type { RequestHandler } from './$types';

export const PATCH: RequestHandler = async ({ params, request, locals }) => {
	const noAutorizado = autorizarInventario(locals.staff, 'inventario:editar');
	if (noAutorizado) return noAutorizado;

	const id = ejemplarIdSchema.safeParse(params.id);
	if (!id.success) return json({ error: 'Código de ejemplar inválido' }, { status: 400 });

	const { datos, error: invalido } = await leerCuerpo(request, edicionEjemplarSchema);
	if (invalido) return invalido;

	const { dato: ejemplar, error } = await actualizarEjemplar(locals.supabase, id.data, datos);
	if (error) return respuestaErrorInventario(error, 'No se pudo actualizar el ejemplar');

	return json({ ejemplar });
};

// Borrado físico solo sin historial (FK RESTRICT desde Solicitud): la DB lo rechaza y se traduce.
export const DELETE: RequestHandler = async ({ params, locals }) => {
	const noAutorizado = autorizarInventario(locals.staff, 'inventario:eliminar');
	if (noAutorizado) return noAutorizado;

	const id = ejemplarIdSchema.safeParse(params.id);
	if (!id.success) return json({ error: 'Código de ejemplar inválido' }, { status: 400 });

	const { data, error } = await locals.supabase
		.from('Ejemplar')
		.delete()
		.eq('idEjemplar', id.data)
		.select('idEjemplar')
		.maybeSingle();

	if (error) return respuestaErrorInventario(error, 'No se pudo eliminar el ejemplar');
	if (!data) return json({ error: 'El ejemplar no existe' }, { status: 404 });

	return json({ success: true });
};
