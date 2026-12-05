import { json } from '@sveltejs/kit';
import type { PostgrestError } from '@supabase/supabase-js';
import {
	busquedaSolicitanteSchema,
	fichaEjemplarSchema,
	prestamoEnCursoSchema,
	sansanoSchema,
	suspensionSchema,
	type AltaSansanoDto,
	type BusquedaEjemplar,
	type BusquedaSolicitante,
	type FichaEjemplar,
	type PrestamoEnCurso,
	type Sansano
} from '$lib/schemas';
import type { StaffSesion } from './auth';
import type { MensajesPostgres } from './respuestas';
import type { ClienteSupabase } from './supabase';

/**
 * El guard de `/admin` (layout) no protege los `+server.ts`: cada handler del cajero valida sesión y
 * `prestamos:junta`. La autoridad sigue siendo la DB (RPC y RLS validan cada operación).
 */
export function autorizarCajero(staff: StaffSesion | null): Response | null {
	if (!staff) {
		return json({ error: 'No autorizado' }, { status: 401 });
	}

	if (!staff.permisos.includes('prestamos:junta')) {
		return json({ error: 'Tu cargo no puede registrar préstamos de junta' }, { status: 403 });
	}

	return null;
}

/** Errores de Postgres del cajero: RPC de préstamos y alta de sansano (restricciones de Sansano). */
export const mensajesCajero: MensajesPostgres = {
	restricciones: {
		Sansano_pkey: 'Este RUT ya está registrado en el club.',
		Sansano_rolSansano_key: 'Este rol ya lo tiene otro sansano. Revisa que esté bien escrito.',
		Sansano_telefono_key: 'Este teléfono ya lo tiene otro sansano. Revisa que esté bien escrito.',
		Sansano_correoInstitucional_key:
			'Este correo ya lo tiene otro sansano. Revisa que esté bien escrito.'
	},
	camposRestricciones: {
		Sansano_pkey: 'rut',
		Sansano_rolSansano_key: 'rol',
		Sansano_telefono_key: 'telefono',
		Sansano_correoInstitucional_key: 'correo'
	}
};

function fallar(error: PostgrestError, contexto: string): never {
	throw new Error(`${contexto}: ${error.message}`, { cause: error });
}

async function fichaDe(
	supabase: ClienteSupabase,
	idEjemplar: string
): Promise<FichaEjemplar | null> {
	const { data: ejemplar, error } = await supabase
		.from('Ejemplar')
		.select('*')
		.eq('idEjemplar', idEjemplar)
		.maybeSingle();

	if (error) fallar(error, 'No se pudo leer el ejemplar');
	if (!ejemplar) return null;

	const { data: juego, error: errorJuego } = await supabase
		.from('Juego')
		.select('*')
		.eq('idJuego', ejemplar.idJuego)
		.single();

	if (errorJuego) fallar(errorJuego, 'No se pudo leer el juego');

	return fichaEjemplarSchema.parse({ ejemplar, juego });
}

async function sansanoDe(supabase: ClienteSupabase, rut: number): Promise<Sansano | null> {
	const { data, error } = await supabase
		.from('Sansano')
		.select('*')
		.eq('rutSansano', rut)
		.maybeSingle();

	if (error) fallar(error, 'No se pudo leer el sansano');

	return data ? sansanoSchema.parse(data) : null;
}

/** Préstamo 'Activo' del ejemplar o del sansano, con su contexto para la ficha del mesón. */
async function prestamoActivo(
	supabase: ClienteSupabase,
	filtro: { idEjemplar: string } | { rutSansano: number }
): Promise<PrestamoEnCurso | null> {
	const [columna, valor] = Object.entries(filtro)[0];

	const { data, error } = await supabase
		.from('Prestamo')
		.select('*, Solicitud!inner(*)')
		.eq('estadoPrestamo', 'Activo')
		.eq(`Solicitud.${columna}`, valor)
		.order('fechaRetiro', { ascending: false })
		.limit(1)
		.maybeSingle();

	if (error) fallar(error, 'No se pudo leer el préstamo activo');
	if (!data) return null;

	const { Solicitud: solicitud, ...prestamo } = data;
	const [ficha, sansano] = await Promise.all([
		fichaDe(supabase, solicitud.idEjemplar),
		sansanoDe(supabase, solicitud.rutSansano)
	]);

	if (!ficha || !sansano) return null;

	return prestamoEnCursoSchema.parse({ prestamo, solicitud, ...ficha, sansano });
}

export async function buscarEjemplar(
	supabase: ClienteSupabase,
	idEjemplar: string
): Promise<BusquedaEjemplar | null> {
	const ficha = await fichaDe(supabase, idEjemplar);

	if (!ficha) return null;

	return { ficha, prestamoActivo: await prestamoActivo(supabase, { idEjemplar }) };
}

export async function buscarSolicitante(
	supabase: ClienteSupabase,
	rut: number
): Promise<BusquedaSolicitante | null> {
	const sansano = await sansanoDe(supabase, rut);

	if (!sansano) return null;

	// suspension_activa() decide la vigencia en la DB (evita comparar TIMESTAMP sin zona en JS);
	// la fila más reciente da la razón que se muestra en el mesón.
	const [{ data: suspendido, error: errorVigencia }, activo] = await Promise.all([
		supabase.rpc('suspension_activa', { p_rut: rut }),
		prestamoActivo(supabase, { rutSansano: rut })
	]);

	if (errorVigencia) fallar(errorVigencia, 'No se pudo consultar la suspensión');

	let suspension = null;

	if (suspendido) {
		const { data, error } = await supabase
			.from('Suspension')
			.select('*')
			.eq('rutSansano', rut)
			.order('fechaInicio', { ascending: false })
			.limit(1)
			.single();

		if (error) fallar(error, 'No se pudo leer la suspensión');
		suspension = suspensionSchema.parse(data);
	}

	return busquedaSolicitanteSchema.parse({ sansano, suspension, prestamoActivo: activo });
}

/** Alta de un sansano común (sin cargo ni cuenta); la RLS `sansano_insert_staff` lo permite a todo el staff. */
export async function crearSansano(
	supabase: ClienteSupabase,
	datos: AltaSansanoDto
): Promise<{ sansano: Sansano; error: null } | { sansano: null; error: PostgrestError }> {
	const { data, error } = await supabase
		.from('Sansano')
		.insert({ ...datos, idCargo: null, authUserId: null })
		.select('*')
		.single();

	if (error) return { sansano: null, error };

	return { sansano: sansanoSchema.parse(data), error: null };
}
