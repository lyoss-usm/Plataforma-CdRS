import { invalidateAll } from '$app/navigation';
import * as apiMiembros from '$lib/api/miembros';
import { parsearRut } from '$lib/data/junta.svelte';
import { errorRol, parsearRol, type StaffFila } from '$lib/schemas';
import { dominiosCorreoInstitucional } from '$lib/schemas/sansano';
import { notificaciones } from '$lib/stores/notificaciones.svelte';

export type ApiMiembros = typeof apiMiembros;

export interface OpcionesMiembros {
	/** Reemplazable por un doble en las pruebas. */
	api?: ApiMiembros;
	/** Vuelve a cargar la nómina (el `load` de /admin/miembros) tras un cambio. */
	recargar?: () => Promise<void>;
}

const formatoRut = /^\d{1,8}-[0-9kK]$/;
const formatoTelefono = /^\d{8}$/;

function errorCorreo(correo: string): string | null {
	if (correo.trim() === '') {
		return 'Ingresa el correo institucional.';
	}

	const dominio = correo.split('@').at(-1)?.toLowerCase();

	if (!dominio || !dominiosCorreoInstitucional.some((permitido) => permitido === dominio)) {
		return 'Usa un correo institucional USM (…@usm.cl).';
	}

	return null;
}

/** Los campos que viajan al servidor se llaman distinto que los del formulario. */
function erroresLocales<C extends string>(
	campos: Record<string, string> | undefined,
	campoLocal: Record<string, C>
): Partial<Record<C, string>> {
	const errores: Partial<Record<C, string>> = {};

	for (const [campo, mensaje] of Object.entries(campos ?? {})) {
		const local = campoLocal[campo];
		if (local) errores[local] = mensaje;
	}

	return errores;
}

export type CampoInvitacion = 'nombre' | 'rut' | 'rol' | 'telefono' | 'correo' | 'cargo';

/**
 * Modelo de pantalla de «Invitar staff» (wiki § 3.2): correo y cargo, más la ficha del sansano
 * cuando el correo aún no existe. Validación por campo (`tocado`/`intentoEnvio`) + errores del
 * servidor; la DB decide si invita, asigna el cargo o exige la ficha.
 */
export class InvitacionStaff {
	nombre = $state('');
	rut = $state('');
	rol = $state('');
	telefono = $state('');
	correo = $state('');
	cargoSeleccion = $state('');
	tocado = $state<Record<CampoInvitacion, boolean>>({
		nombre: false,
		rut: false,
		rol: false,
		telefono: false,
		correo: false,
		cargo: false
	});
	intentoEnvio = $state(false);
	enviando = $state(false);
	error = $state<string | null>(null);
	// El servidor pidió la ficha porque el correo no existe: pasa a ser obligatoria.
	fichaExigida = $state(false);
	erroresServidor = $state<Partial<Record<CampoInvitacion, string>>>({});

	// La ficha es opcional salvo que el sansano no exista: si se llena algo, se exige completa.
	fichaIniciada = $derived(
		this.fichaExigida ||
			[this.nombre, this.rut, this.rol, this.telefono].some((valor) => valor.trim() !== '')
	);

	errores = $derived({
		nombre: this.#mostrarError('nombre'),
		rut: this.#mostrarError('rut'),
		rol: this.#mostrarError('rol'),
		telefono: this.#mostrarError('telefono'),
		correo: this.#mostrarError('correo'),
		cargo: this.#mostrarError('cargo')
	});
	hayErrores = $derived(Object.values(this.errores).some(Boolean));
	/** Algo escrito: cerrar el modal sin querer no debe perderlo (#3 del testing 25-11). */
	conDatos = $derived(
		[this.nombre, this.rut, this.rol, this.telefono, this.correo, this.cargoSeleccion].some(
			(valor) => valor.trim() !== ''
		)
	);

	#api: ApiMiembros;
	#recargar: () => Promise<void>;

	constructor({ api = apiMiembros, recargar = invalidateAll }: OpcionesMiembros = {}) {
		this.#api = api;
		this.#recargar = recargar;
	}

	validarCampo(campo: CampoInvitacion): string | null {
		const vacio = (valor: string) => valor.trim() === '';

		switch (campo) {
			case 'nombre':
				return this.fichaIniciada && vacio(this.nombre) ? 'Ingresa el nombre completo.' : null;
			case 'rut':
				if (!this.fichaIniciada && vacio(this.rut)) return null;
				if (vacio(this.rut)) return 'Ingresa el RUT.';
				if (!formatoRut.test(this.rut.trim()))
					return 'Formato inválido. Usa el formato 12345678-9.';
				return null;
			case 'rol':
				if (!this.fichaIniciada && vacio(this.rol)) return null;
				if (vacio(this.rol)) return 'Ingresa el ROL USM.';
				return errorRol(this.rol);
			case 'telefono':
				if (!this.fichaIniciada && vacio(this.telefono)) return null;
				if (vacio(this.telefono)) return 'Ingresa el teléfono.';
				if (!formatoTelefono.test(this.telefono.trim())) {
					return 'Ingresa los 8 dígitos posteriores a +56 9.';
				}
				return null;
			case 'correo':
				return errorCorreo(this.correo);
			case 'cargo':
				return this.cargoSeleccion === '' ? 'Selecciona un cargo inicial.' : null;
		}
	}

	#mostrarError(campo: CampoInvitacion): string | null {
		const local = this.tocado[campo] || this.intentoEnvio ? this.validarCampo(campo) : null;
		return local ?? this.erroresServidor[campo] ?? null;
	}

	marcarTocado(campo: CampoInvitacion) {
		this.tocado[campo] = true;
	}

	elegirCargo(valor: string) {
		this.cargoSeleccion = valor;
		this.marcarTocado('cargo');
	}

	/** `true` si el servidor aceptó la invitación (el modal puede cerrarse). */
	async invitar(): Promise<boolean> {
		this.intentoEnvio = true;
		this.erroresServidor = {};
		this.error = null;

		if (this.hayErrores) {
			return false;
		}

		let datos;

		if (this.fichaIniciada) {
			// El RUT se escribe como «12345678-9»; el servidor recibe número y dígito por separado.
			const rut = parsearRut(this.rut.trim());
			const rol = parsearRol(this.rol.trim());

			if (!rut || rol === null) {
				return false;
			}

			datos = {
				rutSansano: rut.rut,
				digitoVerificador: rut.digitoVerificador,
				rolSansano: rol,
				nombreSansano: this.nombre.trim(),
				telefono: Number(this.telefono.replace(/\D/g, ''))
			};
		}

		this.enviando = true;
		const r = await this.#api.invitarStaff({
			correoInstitucional: this.correo.trim(),
			idCargo: Number(this.cargoSeleccion),
			datos
		});
		this.enviando = false;

		if (!r.ok) {
			this.erroresServidor = erroresLocales(r.campos, {
				correoInstitucional: 'correo',
				idCargo: 'cargo',
				nombreSansano: 'nombre',
				rutSansano: 'rut',
				digitoVerificador: 'rut',
				rolSansano: 'rol',
				telefono: 'telefono'
			});

			if (r.campos?.datos) this.fichaExigida = true;
			this.error = r.error;
			return false;
		}

		notificaciones.mostrar('success', 'Invitación', r.dato.mensaje);
		await this.#recargar();
		return true;
	}
}

export type CampoFicha = 'nombre' | 'telefono' | 'correo' | 'cargo';
export type ModoFicha = 'ver' | 'editar' | 'confirmar';
export type AccionFicha = 'baja' | 'eliminar' | null;

/**
 * Modelo de pantalla de la ficha de un staff: ver, editar datos y cargo, o confirmar
 * la baja por cargo o la eliminación. Recibe la ficha como función porque se actualiza al recargar
 * la nómina.
 */
export class FichaStaff {
	modo = $state<ModoFicha>('ver');
	accion = $state<AccionFicha>(null);
	errorGestion = $state<string | null>(null);
	enviando = $state(false);

	nombre = $state('');
	telefono = $state('');
	correo = $state('');
	cargoSeleccion = $state('');
	tocado = $state<Record<CampoFicha, boolean>>({
		nombre: false,
		telefono: false,
		correo: false,
		cargo: false
	});
	intentoGuardado = $state(false);
	erroresServidor = $state<Partial<Record<CampoFicha, string>>>({});

	errores = $derived({
		nombre: this.#mostrarError('nombre'),
		telefono: this.#mostrarError('telefono'),
		correo: this.#mostrarError('correo'),
		cargo: this.#mostrarError('cargo')
	});
	hayErrores = $derived(Object.values(this.errores).some(Boolean));

	#ficha: () => StaffFila;
	#api: ApiMiembros;
	#recargar: () => Promise<void>;

	constructor(
		ficha: () => StaffFila,
		{ api = apiMiembros, recargar = invalidateAll }: OpcionesMiembros = {}
	) {
		this.#ficha = ficha;
		this.#api = api;
		this.#recargar = recargar;
	}

	validarCampo(campo: CampoFicha): string | null {
		switch (campo) {
			case 'nombre':
				return this.nombre.trim() === '' ? 'Ingresa el nombre del staff.' : null;
			case 'telefono':
				return this.telefono.trim() === ''
					? 'Ingresa el teléfono.'
					: !formatoTelefono.test(this.telefono.trim())
						? 'Ingresa los 8 dígitos posteriores a +56 9.'
						: null;
			case 'correo':
				return errorCorreo(this.correo);
			case 'cargo':
				return this.cargoSeleccion === '' ? 'Selecciona un cargo.' : null;
		}
	}

	#mostrarError(campo: CampoFicha): string | null {
		const local = this.tocado[campo] || this.intentoGuardado ? this.validarCampo(campo) : null;
		return local ?? this.erroresServidor[campo] ?? null;
	}

	marcarTocado(campo: CampoFicha) {
		this.tocado[campo] = true;
	}

	elegirCargo(valor: string) {
		this.cargoSeleccion = valor;
		this.marcarTocado('cargo');
	}

	iniciarEdicion() {
		const ficha = this.#ficha();

		this.nombre = ficha.nombreSansano;
		this.telefono = String(ficha.telefono);
		this.correo = ficha.correoInstitucional;
		this.cargoSeleccion = ficha.idCargo === null ? '' : String(ficha.idCargo);
		this.tocado = { nombre: false, telefono: false, correo: false, cargo: false };
		this.intentoGuardado = false;
		this.erroresServidor = {};
		this.errorGestion = null;
		this.modo = 'editar';
	}

	cancelarEdicion() {
		this.modo = 'ver';
		this.errorGestion = null;
	}

	pedirBaja() {
		this.accion = 'baja';
		this.errorGestion = null;
		this.modo = 'confirmar';
	}

	pedirEliminacion() {
		this.accion = 'eliminar';
		this.errorGestion = null;
		this.modo = 'confirmar';
	}

	cancelarConfirmacion() {
		this.modo = 'ver';
		this.accion = null;
	}

	async guardar() {
		this.intentoGuardado = true;
		this.erroresServidor = {};

		if (this.hayErrores) {
			return;
		}

		this.enviando = true;
		const r = await this.#api.editarStaff({
			rutSansano: this.#ficha().rutSansano,
			nombreSansano: this.nombre.trim(),
			telefono: Number(this.telefono.replace(/\D/g, '')),
			correoInstitucional: this.correo.trim(),
			idCargo: Number(this.cargoSeleccion)
		});
		this.enviando = false;

		if (!r.ok) {
			this.erroresServidor = erroresLocales(r.campos, {
				nombreSansano: 'nombre',
				telefono: 'telefono',
				correoInstitucional: 'correo',
				idCargo: 'cargo'
			});
			// Si el servidor marcó campos, el error se ve junto a cada uno.
			this.errorGestion = Object.keys(r.campos ?? {}).length ? null : r.error;
			return;
		}

		notificaciones.mostrar('success', 'Staff actualizado', r.dato.mensaje);
		this.modo = 'ver';
		await this.#recargar();
	}

	/** Ejecuta la baja o la eliminación confirmada; `true` si se hizo (el modal puede cerrarse). */
	async confirmar(): Promise<boolean> {
		const accion = this.accion;
		const { rutSansano } = this.#ficha();

		this.enviando = true;
		const r =
			accion === 'baja'
				? await this.#api.darDeBajaStaff(rutSansano)
				: await this.#api.eliminarStaff(rutSansano);
		this.enviando = false;

		if (!r.ok) {
			this.errorGestion = r.error;
			this.modo = 'ver';
			return false;
		}

		notificaciones.mostrar(
			accion === 'baja' ? 'info' : 'success',
			accion === 'baja' ? 'Staff dado de baja' : 'Registro eliminado',
			r.dato.mensaje
		);
		await this.#recargar();
		return true;
	}
}
