import * as apiSolicitudes from '$lib/api/solicitudes';
import {
	crearSolicitudWebSchema,
	type BloqueRetiro,
	type CatalogGame,
	type OpcionesSolicitudWeb,
	type DatosFormularioSolicitud
} from '$lib/schemas';

export type ApiSolicitudes = typeof apiSolicitudes;

export type CampoValidable =
	| 'nombreSansano'
	| 'rut'
	| 'rol'
	| 'correoInstitucional'
	| 'telefono'
	| 'idJuegoExpansion'
	| 'bloqueRetiro'
	| 'aceptaTerminos';

const camposValidables = new Set<CampoValidable>([
	'nombreSansano',
	'rut',
	'rol',
	'correoInstitucional',
	'telefono',
	'idJuegoExpansion',
	'bloqueRetiro',
	'aceptaTerminos'
]);

function esCampoValidable(valor: string): valor is CampoValidable {
	return camposValidables.has(valor as CampoValidable);
}

const ERROR_ENVIO = 'No pudimos registrar la solicitud. Inténtalo nuevamente.';

/**
 * Modelo de pantalla del formulario público de solicitud (#4, wiki § Solicitud web). Guarda los
 * campos, la validación por campo (`tocado`/`intentoEnvio` + errores del servidor), la carga de
 * opciones y términos, y el envío. El schema zod es el mismo que valida el endpoint.
 */
export class SolicitudWeb {
	readonly juego: CatalogGame;

	nombreSansano = $state('');
	rut = $state('');
	rol = $state('');
	correoInstitucional = $state('');
	telefono = $state('');
	idJuegoExpansion = $state('');
	bloqueRetiro = $state<BloqueRetiro | ''>('');
	aceptaTerminos = $state(false);

	opciones = $state<OpcionesSolicitudWeb | null>(null);
	cargandoOpciones = $state(true);
	errorOpciones = $state<string | null>(null);
	terminos = $state('');
	cargandoTerminos = $state(true);
	errorTerminos = $state<string | null>(null);
	erroresServidor = $state<Partial<Record<CampoValidable, string>>>({});
	errorGeneral = $state<string | null>(null);
	intentoEnvio = $state(false);
	enviando = $state(false);
	enviado = $state(false);

	tocado = $state<Record<CampoValidable, boolean>>({
		nombreSansano: false,
		rut: false,
		rol: false,
		correoInstitucional: false,
		telefono: false,
		idJuegoExpansion: false,
		bloqueRetiro: false,
		aceptaTerminos: false
	});

	#api: ApiSolicitudes;
	#controladorOpciones: AbortController | null = null;
	#controladorTerminos: AbortController | null = null;

	/** `api` es reemplazable por un doble en las pruebas. */
	constructor(juego: CatalogGame, api: ApiSolicitudes = apiSolicitudes) {
		this.juego = juego;
		this.#api = api;
	}

	/** Mismos nombres de campo que lee `POST /api/solicitudes`. */
	datosFormulario(): DatosFormularioSolicitud {
		return {
			idJuego: this.juego.idJuego,
			idJuegoExpansion: this.idJuegoExpansion,
			nombreSansano: this.nombreSansano,
			rut: this.rut,
			rol: this.rol,
			telefono: this.telefono,
			correoInstitucional: this.correoInstitucional,
			bloqueRetiro: this.bloqueRetiro,
			aceptaTerminos: this.aceptaTerminos ? 'on' : undefined
		};
	}

	validacionFormulario = $derived.by(() =>
		crearSolicitudWebSchema().safeParse(this.datosFormulario())
	);

	erroresLocales = $derived.by(() => {
		const mensajes: Partial<Record<CampoValidable, string>> = {};

		if (!this.validacionFormulario.success) {
			for (const issue of this.validacionFormulario.error.issues) {
				const campo = issue.path[0];

				if (typeof campo === 'string' && esCampoValidable(campo) && !mensajes[campo]) {
					mensajes[campo] = issue.message;
				}
			}
		}

		return mensajes;
	});

	/** Error visible por campo: solo tras tocarlo o intentar enviar; el del servidor manda. */
	errores = $derived.by(() => {
		const visibles: Partial<Record<CampoValidable, string>> = {};

		for (const campo of camposValidables) {
			if (this.tocado[campo] || this.intentoEnvio) {
				visibles[campo] = this.erroresServidor[campo] ?? this.erroresLocales[campo];
			}
		}

		return visibles;
	});

	terminosDisponibles = $derived(
		!this.cargandoTerminos && this.errorTerminos === null && this.terminos !== ''
	);

	/** Llamar al montar el formulario. */
	iniciar() {
		void this.cargarOpciones();
		void this.cargarTerminos();
	}

	/** Llamar al desmontar el formulario. */
	destruir() {
		this.#controladorOpciones?.abort();
		this.#controladorTerminos?.abort();
	}

	marcarTocado(campo: CampoValidable) {
		this.tocado[campo] = true;
	}

	limpiarError(campo: CampoValidable) {
		if (this.erroresServidor[campo]) {
			const restantes = { ...this.erroresServidor };
			delete restantes[campo];
			this.erroresServidor = restantes;
		}
	}

	async cargarOpciones() {
		this.#controladorOpciones?.abort();
		const controlador = new AbortController();
		this.#controladorOpciones = controlador;
		this.cargandoOpciones = true;
		this.errorOpciones = null;

		const r = await this.#api.obtenerOpciones(this.juego.idJuego, controlador.signal);

		// Otra carga la reemplazó.
		if (this.#controladorOpciones !== controlador) {
			return;
		}

		this.#controladorOpciones = null;
		this.cargandoOpciones = false;

		if (!r.ok) {
			if (r.codigo === 'cancelado') {
				return;
			}

			console.error('No se pudieron cargar las opciones de solicitud:', r.error);
			this.opciones = null;
			this.errorOpciones = 'No pudimos cargar las fechas y expansiones disponibles.';
			return;
		}

		this.opciones = r.dato;
	}

	async cargarTerminos() {
		this.#controladorTerminos?.abort();
		const controlador = new AbortController();
		this.#controladorTerminos = controlador;
		this.cargandoTerminos = true;
		this.errorTerminos = null;
		this.terminos = '';
		this.aceptaTerminos = false;

		const r = await this.#api.obtenerTerminos(controlador.signal);

		if (this.#controladorTerminos !== controlador) {
			return;
		}

		this.#controladorTerminos = null;
		this.cargandoTerminos = false;

		if (!r.ok || r.dato === '') {
			if (!r.ok && r.codigo === 'cancelado') {
				return;
			}

			console.error(
				'No se pudieron cargar los términos y condiciones:',
				r.ok ? 'el archivo está vacío' : r.error
			);
			this.errorTerminos = 'No pudimos cargar los términos y condiciones.';
			return;
		}

		this.terminos = r.dato;
	}

	async enviar() {
		if (this.enviando) {
			return;
		}

		this.intentoEnvio = true;
		this.erroresServidor = {};
		this.errorGeneral = null;

		if (!this.validacionFormulario.success) {
			return;
		}

		this.enviando = true;
		const r = await this.#api.crearSolicitud(this.datosFormulario());
		this.enviando = false;

		if (!r.ok) {
			console.error('No se pudo enviar la solicitud:', r.error);
			this.errorGeneral = r.codigo === 'respuesta_invalida' ? ERROR_ENVIO : r.error;

			for (const [campo, mensaje] of Object.entries(r.campos ?? {})) {
				if (esCampoValidable(campo)) {
					this.erroresServidor[campo] = mensaje;
				}
			}

			return;
		}

		this.enviado = true;
	}
}
