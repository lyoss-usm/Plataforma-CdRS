import { redirect } from '@sveltejs/kit';
import { staffQuerySchema, type StaffFila } from '$lib/schemas';
import { cargarNomina, puedeGestionar } from '$lib/server/miembros';
import type { PageServerLoad } from './$types';

// Solo lectura: las acciones del staff van por los endpoints de /admin/miembros/staff/*.
export const prerender = false;

function numero(valor: string | null): number | undefined {
	const texto = String(valor ?? '').trim();
	if (!texto) return undefined;

	const convertido = Number(texto);

	return Number.isFinite(convertido) ? convertido : undefined;
}

export const load: PageServerLoad = async ({ locals, url }) => {
	const gestiona = puedeGestionar(locals.staff);
	const vacio = {
		staffPage: { filas: [] as StaffFila[], total: 0 },
		cargos: [] as { idCargo: number; nombreCargo: string }[],
		permisosPorCargo: {} as Record<number, string[]>,
		filtros: { busqueda: '', idCargo: null as number | null, pagina: 1 },
		puedeGestionar: gestiona,
		errorCarga: null as string | null
	};

	// La pestaña de moderación tiene su propio panel; no necesita la nómina.
	if (url.searchParams.get('tab') === 'moderacion') return vacio;

	const consulta = staffQuerySchema.safeParse({
		busqueda: url.searchParams.get('q') ?? undefined,
		idCargo: numero(url.searchParams.get('cargo')),
		pagina: numero(url.searchParams.get('pagina'))
	});
	const filtros = consulta.success ? consulta.data : staffQuerySchema.parse({});

	let nomina;
	try {
		nomina = await cargarNomina(locals.supabase, filtros);
	} catch (error) {
		console.error('No se pudo cargar la nómina de staff:', error);

		return { ...vacio, filtros, errorCarga: 'No pudimos cargar la nómina en este momento.' };
	}

	// Quedó fuera de rango (p. ej. se eliminó el último de la última página).
	if (nomina.staffPage.filas.length === 0 && filtros.pagina > 1) {
		const destino = new URL(url);
		destino.searchParams.delete('pagina');
		redirect(303, destino.pathname + destino.search);
	}

	return { ...vacio, ...nomina, filtros };
};
