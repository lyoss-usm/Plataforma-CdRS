import type { EstadoEjemplar } from '$lib/schemas';

export type TonoEstado = 'neutral' | 'info' | 'success' | 'warning' | 'error';

/** Color de la insignia de cada estado de ejemplar (cajero e inventario). */
export const tonoEstadoEjemplar: Record<EstadoEjemplar, TonoEstado> = {
	'En bodega': 'success',
	Prestado: 'info',
	Perdido: 'error',
	'Para revisar': 'warning',
	'Con su dueño': 'neutral'
};

/**
 * Comentario de un ejemplar al marcarlo Incompleto: suma lo que falta sin borrar lo que ya había
 * (en los externos ahí va el dueño, p. ej. «Dueño: …»).
 */
export function comentarioConFaltantes(previo: string | null, faltantes: string): string {
	const anterior = previo?.trim();
	return anterior ? `${anterior} · Faltan: ${faltantes}` : faltantes;
}
