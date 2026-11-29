import { json } from '@sveltejs/kit';
import { rutStaffSchema } from '$lib/schemas';
import { autorizarMiembros, darDeBajaStaff, respuestaGestion } from '$lib/server/miembros';
import type { RequestHandler } from './$types';

// Baja por cargo: quita el cargo y conserva el historial.
export const DELETE: RequestHandler = async ({ params, locals }) => {
	const noAutorizado = autorizarMiembros(locals.staff);
	if (noAutorizado) return noAutorizado;

	const validacion = rutStaffSchema.safeParse({ rutSansano: Number(params.rut) });
	if (!validacion.success) return json({ error: 'Sansano inválido.' }, { status: 400 });

	return respuestaGestion(await darDeBajaStaff(locals.supabase, validacion.data.rutSansano));
};
