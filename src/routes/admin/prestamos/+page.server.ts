import { error } from '@sveltejs/kit';
import { cargarInventario } from '$lib/server/inventario';
import type { PageServerLoad } from './$types';

export const prerender = false;

// Maqueta UX: el cajero busca por nombre filtrando en memoria (`Cajero.coincidencias`) mientras no
// exista un endpoint de búsqueda. La RLS (`ejemplar_select_staff`) deja leerlo a todo el staff.
export const load: PageServerLoad = async ({ locals }) => {
	try {
		return { inventario: await cargarInventario(locals.supabase) };
	} catch (e) {
		console.error('No se pudo cargar el inventario del cajero:', e);
		error(500, 'No se pudo cargar el inventario.');
	}
};
