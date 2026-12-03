import * as apiPrestamos from '$lib/api/prestamos';
import { parsearRut, formatearRut, type DatosAltaSansano } from '$lib/data/junta.svelte';
import type {
	BusquedaSolicitante,
	DevolucionDto,
	Documento,
	FichaEjemplar,
	PrestamoEnCurso,
	PrestamoJuntaDto,
	Sansano,
	Suspension
} from '$lib/schemas';
import { notificaciones } from '$lib/stores/notificaciones.svelte';

export type ApiPrestamos = typeof apiPrestamos;

/**
 * Qué ofrece la pantalla según el juego cargado: sin juego, prestarlo (En bodega), recibir su
 * devolución (Prestado) o nada (Para revisar, Perdido, Con su dueño: la ficha explica por qué).
 */
export type ModoCajero = 'vacio' | 'prestar' | 'devolver' | 'bloqueado';

/**
 * Modelo de pantalla del cajero (wiki § 1, #17): el juego decide el flujo (`modo`). Para prestar:
 * juego → solicitante → documento → confirmar; para devolver, basta el juego.
 * Guarda el estado del mesón y el orden del flujo; `CajeroPos.svelte` solo dibuja. Las reglas
 * (prestable, suspensión, préstamo activo) las vuelve a validar la RPC.
 */
export class Cajero {
	busqueda = $state('');
	ficha = $state<FichaEjemplar | null>(null);
	prestamoFicha = $state<PrestamoEnCurso | null>(null);
	errorBusqueda = $state<string | null>(null);
	buscandoFicha = $state(false);
	enviando = $state(false);

	documento = $state<Documento | null>(null);
	rutEntrada = $state('');
	sansano = $state<Sansano | null>(null);
	suspension = $state<Suspension | null>(null);
	prestamoPersona = $state<PrestamoEnCurso | null>(null);
	errorRut = $state<string | null>(null);
	buscandoSansano = $state(false);
	noExiste = $state(false);
	altaAbierta = $state(false);
	errorAlta = $state<string | null>(null);
	creandoSansano = $state(false);

	errorIniciar = $state<string | null>(null);

	prestable = $derived(this.ficha !== null && this.ficha.ejemplar.estadoEjemplar === 'En bodega');
	modo = $derived.by((): ModoCajero => {
		if (!this.ficha) return 'vacio';
		if (this.prestable) return 'prestar';
		if (this.ficha.ejemplar.estadoEjemplar === 'Prestado' && this.prestamoFicha) return 'devolver';
		return 'bloqueado';
	});
	listo = $derived(
		Boolean(
			this.ficha && this.prestable && this.sansano && this.documento && this.suspension === null
		)
	);

	#api: ApiPrestamos;

	/** `api` es reemplazable por un doble en las pruebas. */
	constructor(api: ApiPrestamos = apiPrestamos) {
		this.#api = api;
	}

	async #usarFicha(id: string) {
		this.busqueda = id;
		this.buscandoFicha = true;
		const respuesta = await this.#api.buscarEjemplar(id);
		this.buscandoFicha = false;

		if (!respuesta.ok) {
			this.ficha = null;
			this.prestamoFicha = null;
			this.errorBusqueda =
				respuesta.status === 404 ? `El código «${id}» no existe en el catálogo.` : respuesta.error;
			return;
		}

		this.ficha = respuesta.dato.ficha;
		this.prestamoFicha = respuesta.dato.prestamoActivo;
		this.errorBusqueda = null;
	}

	buscar() {
		const id = this.busqueda.trim().toUpperCase();

		if (!id) {
			this.ficha = null;
			this.errorBusqueda = 'Ingresa el código del ejemplar (o escanéalo).';
			return;
		}

		this.errorIniciar = null;
		void this.#usarFicha(id);
	}

	alEscaneado(id: string) {
		this.errorIniciar = null;
		void this.#usarFicha(id);
	}

	#aplicarSolicitante(datos: BusquedaSolicitante) {
		this.sansano = datos.sansano;
		this.suspension = datos.suspension;
		this.prestamoPersona = datos.prestamoActivo;
		this.rutEntrada = formatearRut(datos.sansano.rutSansano, datos.sansano.digitoVerificador);
		this.noExiste = false;
		this.errorRut = null;
		this.errorIniciar = null;

		if (datos.prestamoActivo && this.documento === null) {
			this.documento = datos.prestamoActivo.prestamo.tipoDocumento;
		}
	}

	async #cargarSolicitante(rut: number) {
		this.buscandoSansano = true;
		const respuesta = await this.#api.buscarSolicitante(rut);
		this.buscandoSansano = false;

		if (respuesta.ok) {
			this.#aplicarSolicitante(respuesta.dato);
			return;
		}

		this.sansano = null;
		this.suspension = null;
		this.prestamoPersona = null;
		this.noExiste = respuesta.status === 404;
		this.errorRut = this.noExiste ? null : respuesta.error;
	}

	identificar() {
		const rut = parsearRut(this.rutEntrada);

		if (!rut) {
			this.errorRut = 'Formato inválido. Usa el formato 12345678-9.';
			return;
		}

		this.errorRut = null;
		this.errorIniciar = null;
		void this.#cargarSolicitante(rut.rut);
	}

	async crearSansano(datos: DatosAltaSansano) {
		this.creandoSansano = true;
		this.errorAlta = null;
		const respuesta = await this.#api.crearSansano({
			rutSansano: datos.rut,
			digitoVerificador: datos.digitoVerificador,
			rolSansano: datos.rol,
			nombreSansano: datos.nombre,
			telefono: datos.telefono,
			correoInstitucional: datos.correo
		});
		this.creandoSansano = false;

		if (!respuesta.ok) {
			this.errorAlta = respuesta.error;
			return;
		}

		this.altaAbierta = false;
		this.#aplicarSolicitante({
			sansano: respuesta.dato.sansano,
			suspension: null,
			prestamoActivo: null
		});
	}

	cerrarAlta() {
		this.altaAbierta = false;
		this.errorAlta = null;
	}

	elegirDocumento(documento: Documento) {
		this.documento = documento;
		this.errorIniciar = null;
	}

	limpiarSolicitante() {
		this.sansano = null;
		this.suspension = null;
		this.prestamoPersona = null;
		this.documento = null;
		this.rutEntrada = '';
		this.noExiste = false;
		this.errorRut = null;
		this.errorIniciar = null;
	}

	limpiarFicha() {
		this.ficha = null;
		this.prestamoFicha = null;
		this.busqueda = '';
		this.errorBusqueda = null;
		this.errorIniciar = null;
	}

	/** Devolución del juego cargado (modo `devolver`). */
	devolverJuego() {
		if (this.prestamoFicha) void this.#devolver(this.prestamoFicha);
	}

	/** Devolución del préstamo que ya tiene el solicitante identificado (no impide prestarle otro). */
	devolverDelSolicitante() {
		if (this.prestamoPersona) void this.#devolver(this.prestamoPersona);
	}

	async #devolver(activo: PrestamoEnCurso) {
		const devolucion: DevolucionDto = {
			idPrestamo: activo.prestamo.idPrestamo,
			estadoFinal: 'Para revisar'
		};

		this.enviando = true;
		this.errorIniciar = null;
		const respuesta = await this.#api.devolverPrestamo(devolucion);
		this.enviando = false;

		if (!respuesta.ok) {
			this.errorIniciar = respuesta.error;
			return;
		}

		notificaciones.mostrar(
			'success',
			'Devolución registrada',
			`${activo.juego.nombreJuego} (${activo.ejemplar.idEjemplar}) volvió de ${activo.sansano.nombreSansano} y quedó «Para revisar».`,
			{ duracion: 8000 }
		);

		if (this.prestamoPersona?.prestamo.idPrestamo === activo.prestamo.idPrestamo) {
			this.prestamoPersona = null;
		}

		if (this.ficha?.ejemplar.idEjemplar === activo.ejemplar.idEjemplar) {
			this.limpiarFicha();
		}
	}

	async iniciar() {
		if (!this.ficha || !this.sansano || !this.documento) {
			return;
		}

		const fichaActual = this.ficha;
		const solicitante = this.sansano;
		const prestamo: PrestamoJuntaDto = {
			idEjemplar: fichaActual.ejemplar.idEjemplar,
			rutSansano: solicitante.rutSansano,
			tipoDocumento: this.documento
		};

		this.enviando = true;
		this.errorIniciar = null;
		const respuesta = await this.#api.iniciarPrestamo(prestamo);
		this.enviando = false;

		if (!respuesta.ok) {
			this.errorIniciar = respuesta.error;
			return;
		}

		notificaciones.mostrar(
			'success',
			`Préstamo #${respuesta.dato.idPrestamo} registrado`,
			`${fichaActual.ejemplar.idEjemplar} ${fichaActual.juego.nombreJuego} con ${solicitante.nombreSansano}. El ejemplar quedó en «Prestado».`
		);

		this.limpiarFicha();
		this.limpiarSolicitante();
	}
}
