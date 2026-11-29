import { catalogPageSchema, type CatalogFilterValues } from '$lib/schemas';
import { pedir } from './cliente';

/** Cliente del catálogo público (`GET /api/catalogo`, wiki § Catálogo, #10). */

function crearParametros(filtros: CatalogFilterValues, offset: number): URLSearchParams {
	const parametros = new URLSearchParams();

	if (filtros.nombre !== '') {
		parametros.set('nombre', filtros.nombre);
	}

	if (filtros.jugadores !== null) {
		parametros.set('jugadores', String(filtros.jugadores));
	}

	if (filtros.duracionMin !== null) {
		parametros.set('duracionMin', String(filtros.duracionMin));
	}

	if (filtros.duracionMax !== null) {
		parametros.set('duracionMax', String(filtros.duracionMax));
	}

	if (filtros.disponible !== null) {
		parametros.set('disponible', String(filtros.disponible));
	}

	if (filtros.calificacionMin !== null) {
		parametros.set('calificacionMin', String(filtros.calificacionMin));
	}

	if (offset > 0) {
		parametros.set('offset', String(offset));
	}

	return parametros;
}

export function consultarCatalogo(filtros: CatalogFilterValues, offset = 0, senal?: AbortSignal) {
	const queryString = crearParametros(filtros, offset).toString();
	const endpoint = queryString === '' ? '/api/catalogo' : `/api/catalogo?${queryString}`;

	return pedir(endpoint, { schema: catalogPageSchema, senal });
}
