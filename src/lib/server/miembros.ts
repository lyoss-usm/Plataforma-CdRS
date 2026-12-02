import { json } from '@sveltejs/kit';
import type { z } from 'zod';
import {
	STAFF_PAGE_SIZE,
	staffFilaSchema,
	type EditarStaffDto,
	type InvitarStaffDto,
	type StaffPage,
	type StaffQuery
} from '$lib/schemas';
import type { StaffSesion } from './auth';
import type { ClienteSupabase } from './supabase';
import { respuestaError } from './respuestas';
import { enviarInvitacion } from './supabaseAdmin';

/**
 * Gestión del staff (#20). Lo usan los endpoints de `/admin/miembros/staff/*`. La DB es
 * la autoridad (RLS + `invitar_staff`/`eliminar_staff`); aquí solo se traduce su respuesta.
 */

export const SIN_PERMISO = 'Solo el Directivo puede gestionar al staff.';

/** Mensaje por campo del formulario (`{ campo: mensaje }`). */
export type CamposConError = Record<string, string>;

export type ResultadoGestion =
	| { ok: true; mensaje: string }
	| { ok: false; status: number; mensaje: string; campos: CamposConError };

function exito(mensaje: string): ResultadoGestion {
	return { ok: true, mensaje };
}

function rechazo(mensaje: string, status = 400, campos: CamposConError = {}): ResultadoGestion {
	return { ok: false, status, mensaje, campos };
}

export function puedeGestionar(staff: StaffSesion | null): boolean {
	return staff?.permisos.includes('usuarios:gestionar') ?? false;
}

/**
 * El guard de `/admin` (layout) no protege los `+server.ts`: cada handler valida sesión y permiso.
 * La autoridad sigue siendo la DB (RLS de Sansano y las RPC de staff).
 */
export function autorizarMiembros(staff: StaffSesion | null): Response | null {
	if (!staff) {
		return json({ error: 'No autorizado' }, { status: 401 });
	}

	if (!puedeGestionar(staff)) {
		return json({ error: SIN_PERMISO }, { status: 403 });
	}

	return null;
}

/** Respuesta JSON de una acción: `{ mensaje }` o `{ error, campos }`. */
export function respuestaGestion(resultado: ResultadoGestion): Response {
	if (resultado.ok) {
		return json({ mensaje: resultado.mensaje });
	}

	return respuestaError(resultado.status, resultado.mensaje, { campos: resultado.campos });
}

/** Errores de zod → `{ campo: mensaje }` para pintarlos junto a cada input. */
function erroresPorCampo(error: z.ZodError): CamposConError {
	const errores: CamposConError = {};

	for (const issue of error.issues) {
		const ruta = issue.path.at(-1);
		const campo = typeof ruta === 'string' ? ruta : 'general';
		errores[campo] ??= issue.message;
	}

	return errores;
}

/** Valida la entrada de una acción; si falla, devuelve el rechazo con los errores por campo. */
export function validar<T extends z.ZodType>(
	schema: T,
	entrada: unknown
): { datos: z.infer<T>; rechazo: null } | { datos: null; rechazo: ResultadoGestion } {
	const validacion = schema.safeParse(entrada);

	if (!validacion.success) {
		return {
			datos: null,
			rechazo: rechazo('Revisa los campos marcados.', 400, erroresPorCampo(validacion.error))
		};
	}

	return { datos: validacion.data, rechazo: null };
}

export interface Nomina {
	staffPage: StaffPage;
	cargos: { idCargo: number; nombreCargo: string }[];
	permisosPorCargo: Record<number, string[]>;
}

/** Nómina paginada con los cargos y sus permisos (para la ficha). Lanza si la DB falla. */
export async function cargarNomina(
	supabase: ClienteSupabase,
	filtros: StaffQuery
): Promise<Nomina> {
	const [nomina, cargos, permisos, cargoPermisos] = await Promise.all([
		supabase.rpc('buscar_staff', {
			p_busqueda: filtros.busqueda,
			p_id_cargo: filtros.idCargo,
			p_offset: (filtros.pagina - 1) * STAFF_PAGE_SIZE,
			p_limit: STAFF_PAGE_SIZE
		}),
		supabase.from('Cargo').select('idCargo, nombreCargo').order('idCargo'),
		supabase.from('Permiso').select('idPermiso, nombrePermiso'),
		supabase.from('CargoPermiso').select('idCargo, idPermiso')
	]);

	for (const respuesta of [nomina, cargos, permisos, cargoPermisos]) {
		if (respuesta.error) throw new Error(respuesta.error.message);
	}

	const filas = (nomina.data ?? []) as Array<Record<string, unknown>>;

	const nombrePorPermiso = new Map(
		(permisos.data ?? []).map((p) => [p.idPermiso, p.nombrePermiso])
	);
	const permisosPorCargo: Record<number, string[]> = {};
	for (const { idCargo, idPermiso } of cargoPermisos.data ?? []) {
		const nombre = nombrePorPermiso.get(idPermiso);
		if (nombre) (permisosPorCargo[idCargo] ??= []).push(nombre);
	}

	return {
		staffPage: {
			filas: filas.map((fila) => staffFilaSchema.parse(fila)),
			total: Number(filas[0]?.total ?? 0)
		},
		cargos: cargos.data ?? [],
		permisosPorCargo
	};
}

/**
 * Invitación (wiki § 3.2): la DB decide con la sesión del Directivo (permiso, cuenta activa, alta o
 * asignación de cargo); si hay que invitar, se envía el correo de Supabase Auth.
 */
export async function invitarStaff(
	supabase: ClienteSupabase,
	datosInvitacion: InvitarStaffDto,
	urlConfirmar: string
): Promise<ResultadoGestion> {
	const { correoInstitucional: correo, idCargo, datos } = datosInvitacion;

	const { data: resultado, error } = await supabase.rpc('invitar_staff', {
		p_correo: correo,
		p_id_cargo: idCargo,
		p_rut: datos?.rutSansano ?? null,
		p_digito_verificador: datos?.digitoVerificador ?? null,
		p_rol: datos?.rolSansano ?? null,
		p_nombre: datos?.nombreSansano ?? null,
		p_telefono: datos?.telefono ?? null
	});

	if (error) {
		switch (error.code) {
			case '42501':
				return rechazo(SIN_PERMISO, 403);
			case 'CS001':
				return rechazo(
					'Esa persona ya tiene una cuenta activa en el staff. Reasigna su cargo desde su ficha.',
					409,
					{ correoInstitucional: 'El correo ya pertenece a una cuenta activa.' }
				);
			case 'CS002':
				return rechazo('Ese correo no está registrado: completa los datos del sansano.', 400, {
					datos: 'Ingresa RUT, ROL, nombre y teléfono.'
				});
			case '23505':
				return rechazo('Ya existe un sansano con ese RUT, ROL o teléfono.', 409);
			default:
				console.error('invitar: la DB rechazó la invitación:', error);
				return rechazo('No pudimos registrar la invitación.', 500);
		}
	}

	if (resultado === 'activo') {
		return exito('Cargo asignado. Esa persona ya tiene cuenta y accede de inmediato.');
	}

	const { error: errorEnvio } = await enviarInvitacion(correo, urlConfirmar);

	if (errorEnvio) {
		if (errorEnvio.code === 'email_exists') {
			return exito(
				'Cargo asignado. El correo ya tiene cuenta y se vinculará en su próximo ingreso.'
			);
		}

		console.error('invitar: falló el envío de la invitación:', errorEnvio);
		return rechazo(
			'Quedó registrado como pendiente, pero no pudimos enviar el correo. Reintenta la invitación.',
			502
		);
	}

	return exito(`Invitación enviada a ${correo}.`);
}

export async function editarStaff(
	supabase: ClienteSupabase,
	{ rutSansano, ...cambios }: EditarStaffDto
): Promise<ResultadoGestion> {
	const { data, error } = await supabase
		.from('Sansano')
		.update(cambios)
		.eq('rutSansano', rutSansano)
		.select('rutSansano');

	if (error) {
		if (error.code === 'CS004') {
			return rechazo('No puedes cambiar tu propio cargo.', 409, {
				idCargo: 'No puedes cambiar tu propio cargo.'
			});
		}
		if (error.code === '23505') {
			const campo = `${error.message} ${error.details ?? ''}`.includes('telefono')
				? 'telefono'
				: 'correoInstitucional';

			return rechazo('Ese dato ya está registrado en otro sansano.', 409, {
				[campo]: 'Ya está registrado en otro sansano.'
			});
		}

		console.error('editar: no se pudo actualizar:', error);
		return rechazo('No pudimos guardar los cambios.', 500);
	}

	// La RLS filtra en silencio lo que no se puede modificar: 0 filas = sin permiso o inexistente.
	if (!data?.length) return rechazo(SIN_PERMISO, 403);

	return exito('Cambios guardados.');
}

/** Baja por cargo: quita el cargo y conserva el historial. */
export async function darDeBajaStaff(
	supabase: ClienteSupabase,
	rutSansano: number
): Promise<ResultadoGestion> {
	const { data, error } = await supabase
		.from('Sansano')
		.update({ idCargo: null })
		.eq('rutSansano', rutSansano)
		.select('rutSansano');

	if (error) {
		if (error.code === 'CS004') {
			return rechazo('No puedes darte de baja a ti mismo.', 409);
		}

		console.error('baja: no se pudo quitar el cargo:', error);
		return rechazo('No pudimos dar de baja al staff.', 500);
	}
	if (!data?.length) return rechazo(SIN_PERMISO, 403);

	return exito('Staff dado de baja. Su historial se conserva.');
}

/** La DB valida el permiso y el historial, y borra el Sansano junto a su cuenta de Auth. */
export async function eliminarStaff(
	supabase: ClienteSupabase,
	rutSansano: number
): Promise<ResultadoGestion> {
	const { error } = await supabase.rpc('eliminar_staff', { p_rut: rutSansano });

	if (error) {
		switch (error.code) {
			case '42501':
				return rechazo(SIN_PERMISO, 403);
			case 'CS003':
			case '23503':
				return rechazo(
					'El registro conserva historial. Aplica la baja por cargo en su lugar.',
					409
				);
			case 'CS004':
				return rechazo('No puedes eliminarte a ti mismo.', 409);
			case 'P0002':
				return rechazo('El sansano ya no existe.', 404);
			default:
				console.error('eliminar: la DB rechazó la eliminación:', error);
				return rechazo('No pudimos eliminar el registro.', 500);
		}
	}

	return exito('Registro eliminado. Su cuenta de acceso también se revocó.');
}
