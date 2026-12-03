import {
	gestionStaffRespuestaSchema,
	type EditarStaffDto,
	type InvitarStaffDto
} from '$lib/schemas';
import { pedir } from './cliente';

/** Cliente de la gestión del staff (`/admin/miembros/staff/*`, #20). Responden `{ mensaje }`. */

const urlStaff = (rutSansano: number) => `/admin/miembros/staff/${rutSansano}`;

export function invitarStaff(invitacion: InvitarStaffDto) {
	return pedir('/admin/miembros/staff', {
		method: 'POST',
		cuerpo: invitacion,
		schema: gestionStaffRespuestaSchema
	});
}

export function editarStaff({ rutSansano, ...cambios }: EditarStaffDto) {
	return pedir(urlStaff(rutSansano), {
		method: 'PATCH',
		cuerpo: cambios,
		schema: gestionStaffRespuestaSchema
	});
}

/** Baja por cargo: quita el cargo y conserva el historial. */
export function darDeBajaStaff(rutSansano: number) {
	return pedir(`${urlStaff(rutSansano)}/cargo`, {
		method: 'DELETE',
		schema: gestionStaffRespuestaSchema
	});
}

export function eliminarStaff(rutSansano: number) {
	return pedir(urlStaff(rutSansano), { method: 'DELETE', schema: gestionStaffRespuestaSchema });
}
