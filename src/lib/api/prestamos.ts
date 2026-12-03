import {
	busquedaEjemplarSchema,
	busquedaSolicitanteSchema,
	prestamoCreadoSchema,
	sansanoCreadoSchema,
	type AltaSansanoDto,
	type DevolucionDto,
	type PrestamoJuntaDto
} from '$lib/schemas';
import { pedir } from './cliente';

/** Cliente de los endpoints del cajero (`/admin/prestamos/*`, wiki § 1). */

export function buscarEjemplar(idEjemplar: string) {
	return pedir(`/admin/prestamos/ejemplares/${encodeURIComponent(idEjemplar)}`, {
		schema: busquedaEjemplarSchema
	});
}

export function buscarSolicitante(rut: number) {
	return pedir(`/admin/prestamos/sansanos/${rut}`, { schema: busquedaSolicitanteSchema });
}

export function crearSansano(alta: AltaSansanoDto) {
	return pedir('/admin/prestamos/sansanos', {
		method: 'POST',
		cuerpo: alta,
		schema: sansanoCreadoSchema
	});
}

export function iniciarPrestamo(prestamo: PrestamoJuntaDto) {
	return pedir('/admin/prestamos', {
		method: 'POST',
		cuerpo: prestamo,
		schema: prestamoCreadoSchema
	});
}

export function devolverPrestamo(devolucion: DevolucionDto) {
	return pedir('/admin/prestamos', { method: 'PATCH', cuerpo: devolucion });
}
