import { invitarStaffSchema } from '$lib/schemas';
import { autorizarMiembros, invitarStaff, respuestaGestion, validar } from '$lib/server/miembros';
import type { RequestHandler } from './$types';

// Invitar staff (wiki § 3.2): asigna el cargo y, si hace falta, envía el correo de acceso.
export const POST: RequestHandler = async ({ request, locals, url }) => {
	const noAutorizado = autorizarMiembros(locals.staff);
	if (noAutorizado) return noAutorizado;

	const { datos, rechazo } = validar(invitarStaffSchema, await request.json().catch(() => null));
	if (rechazo) return respuestaGestion(rechazo);

	return respuestaGestion(
		await invitarStaff(locals.supabase, datos, `${url.origin}/auth/confirmar`)
	);
};
