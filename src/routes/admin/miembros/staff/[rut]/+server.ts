import { json } from '@sveltejs/kit';
import { editarStaffSchema, rutStaffSchema } from '$lib/schemas';
import {
	autorizarMiembros,
	editarStaff,
	eliminarStaff,
	respuestaGestion,
	validar
} from '$lib/server/miembros';
import type { RequestHandler } from './$types';

function leerRut(param: string): number | null {
	const validacion = rutStaffSchema.safeParse({ rutSansano: Number(param) });
	return validacion.success ? validacion.data.rutSansano : null;
}

// Editar la ficha del staff: nombre, teléfono, correo y cargo (el RUT y el ROL no cambian).
export const PATCH: RequestHandler = async ({ params, request, locals }) => {
	const noAutorizado = autorizarMiembros(locals.staff);
	if (noAutorizado) return noAutorizado;

	const rutSansano = leerRut(params.rut);
	if (rutSansano === null) return json({ error: 'Sansano inválido.' }, { status: 400 });

	const cuerpo = await request.json().catch(() => null);
	const { datos, rechazo } = validar(editarStaffSchema, { ...cuerpo, rutSansano });
	if (rechazo) return respuestaGestion(rechazo);

	return respuestaGestion(await editarStaff(locals.supabase, datos));
};

// Eliminar el registro: solo sin historial (si no, corresponde la baja por cargo).
export const DELETE: RequestHandler = async ({ params, locals }) => {
	const noAutorizado = autorizarMiembros(locals.staff);
	if (noAutorizado) return noAutorizado;

	const rutSansano = leerRut(params.rut);
	if (rutSansano === null) return json({ error: 'Sansano inválido.' }, { status: 400 });

	return respuestaGestion(await eliminarStaff(locals.supabase, rutSansano));
};
