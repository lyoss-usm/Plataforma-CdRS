import { fail, redirect } from '@sveltejs/kit';
import {
	editarStaffSchema,
	invitarStaffSchema,
	parsearRol,
	rutStaffSchema,
	staffQuerySchema,
	type StaffFila
} from '$lib/schemas';
import {
	SIN_PERMISO,
	cargarNomina,
	darDeBajaStaff,
	editarStaff,
	eliminarStaff,
	invitarStaff,
	puedeGestionar,
	validar,
	type ResultadoGestion
} from '$lib/server/miembros';
import type { Actions, PageServerLoad } from './$types';

export const prerender = false;

type Accion = 'invitar' | 'editar' | 'baja' | 'eliminar';

function numero(valor: FormDataEntryValue | null): number | undefined {
	const texto = String(valor ?? '').trim();
	if (!texto) return undefined;

	const convertido = Number(texto);

	return Number.isFinite(convertido) ? convertido : undefined;
}

function texto(valor: FormDataEntryValue | null): string {
	return String(valor ?? '').trim();
}

/** Resultado de `$lib/server/miembros` → respuesta de la form action. */
function respuesta(accion: Accion, resultado: ResultadoGestion) {
	if (resultado.ok) {
		return { accion, ok: true as const, mensaje: resultado.mensaje, errores: {} };
	}

	return fail(resultado.status, {
		accion,
		ok: false as const,
		mensaje: resultado.mensaje,
		errores: resultado.campos
	});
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

export const actions: Actions = {
	invitar: async ({ request, locals, url }) => {
		if (!puedeGestionar(locals.staff)) {
			return respuesta('invitar', { ok: false, status: 403, mensaje: SIN_PERMISO, campos: {} });
		}

		const f = await request.formData();
		const rut = numero(f.get('rutSansano'));
		const rolTexto = texto(f.get('rolSansano'));
		const quiereAlta = [rut, rolTexto, texto(f.get('nombreSansano'))].some(
			(v) => v !== undefined && v !== ''
		);
		const { datos, rechazo } = validar(invitarStaffSchema, {
			correoInstitucional: texto(f.get('correoInstitucional')),
			idCargo: numero(f.get('idCargo')),
			datos: quiereAlta
				? {
						rutSansano: rut,
						digitoVerificador: numero(f.get('digitoVerificador')),
						rolSansano: parsearRol(rolTexto) ?? undefined,
						nombreSansano: texto(f.get('nombreSansano')),
						telefono: numero(f.get('telefono'))
					}
				: undefined
		});
		if (rechazo) return respuesta('invitar', rechazo);

		return respuesta(
			'invitar',
			await invitarStaff(locals.supabase, datos, `${url.origin}/auth/confirmar`)
		);
	},

	editar: async ({ request, locals }) => {
		if (!puedeGestionar(locals.staff)) {
			return respuesta('editar', { ok: false, status: 403, mensaje: SIN_PERMISO, campos: {} });
		}

		const f = await request.formData();
		const { datos, rechazo } = validar(editarStaffSchema, {
			rutSansano: numero(f.get('rutSansano')),
			nombreSansano: texto(f.get('nombreSansano')),
			telefono: numero(f.get('telefono')),
			correoInstitucional: texto(f.get('correoInstitucional')),
			idCargo: numero(f.get('idCargo'))
		});
		if (rechazo) return respuesta('editar', rechazo);

		return respuesta('editar', await editarStaff(locals.supabase, datos));
	},

	baja: async ({ request, locals }) => {
		if (!puedeGestionar(locals.staff)) {
			return respuesta('baja', { ok: false, status: 403, mensaje: SIN_PERMISO, campos: {} });
		}

		const validacion = rutStaffSchema.safeParse({
			rutSansano: numero((await request.formData()).get('rutSansano'))
		});
		if (!validacion.success) {
			return respuesta('baja', {
				ok: false,
				status: 400,
				mensaje: 'Sansano inválido.',
				campos: {}
			});
		}

		return respuesta('baja', await darDeBajaStaff(locals.supabase, validacion.data.rutSansano));
	},

	eliminar: async ({ request, locals }) => {
		if (!puedeGestionar(locals.staff)) {
			return respuesta('eliminar', { ok: false, status: 403, mensaje: SIN_PERMISO, campos: {} });
		}

		const validacion = rutStaffSchema.safeParse({
			rutSansano: numero((await request.formData()).get('rutSansano'))
		});
		if (!validacion.success) {
			return respuesta('eliminar', {
				ok: false,
				status: 400,
				mensaje: 'Sansano inválido.',
				campos: {}
			});
		}

		return respuesta('eliminar', await eliminarStaff(locals.supabase, validacion.data.rutSansano));
	}
};
