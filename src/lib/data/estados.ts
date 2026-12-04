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
