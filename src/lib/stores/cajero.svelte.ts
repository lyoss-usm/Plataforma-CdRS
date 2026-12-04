import * as apiPrestamos from '$lib/api/prestamos';
import * as apiInventario from '$lib/api/inventario';
import type { Resultado } from '$lib/api/cliente';
import { parsearRut, formatearRut, type DatosAltaSansano } from '$lib/data/junta.svelte';
import type {
	BusquedaSolicitante,
	DevolucionDto,
	Documento,
	EdicionEjemplarDto,
	Ejemplar,
	EstadoEjemplar,
	FichaEjemplar,
	PrestamoEnCurso,
	PrestamoJuntaDto,
	Sansano,
	Suspension
} from '$lib/schemas';
import { notificaciones } from '$lib/stores/notificaciones.svelte';
import { simulacion } from '$lib/stores/simulacion.svelte';

export type ApiPrestamos = typeof apiPrestamos;

/**
 * Qué ofrece la pantalla según el juego cargado: sin juego, prestarlo (En bodega), recibir su
 * devolución (Prestado) o nada (Para revisar, Perdido, Con su dueño: la ficha explica por qué).
 */
export type ModoCajero = 'vacio' | 'prestar' | 'devolver' | 'bloqueado';

/**
 * Guarda la revisión de completitud de un ejemplar (wiki § 1.4). Real con `inventario:editar`;
 * sin él (Junior) la pantalla usa `simulacion.revisarEjemplar` mientras no exista la RPC.
 */
export type Revisar = (
	ejemplar: Ejemplar,
	cambios: EdicionEjemplarDto
) => Promise<Resultado<Ejemplar>>;

export const revisarConInventario: Revisar = async (ejemplar, cambios) => {
	const respuesta = await apiInventario.actualizarEjemplar(ejemplar.idEjemplar, cambios);
	return respuesta.ok ? { ok: true, dato: respuesta.dato.ejemplar } : respuesta;
};

/** Pregunta «¿Está completo?» abierta: elegir respuesta o escribir qué falta. */
export type PasoRevision = 'completitud' | 'faltantes';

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

	revision = $state<PasoRevision | null>(null);
	faltantes = $state('');
	errorFaltantes = $state<string | null>(null);

	prestable = $derived(this.ficha !== null && this.ficha.ejemplar.estadoEjemplar === 'En bodega');
	/** El juego cargado está «Para revisar»: se puede revisar aquí mismo. */
	revisable = $derived(this.ficha?.ejemplar.estadoEjemplar === 'Para revisar');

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
	#revisar: Revisar;
	#revisionSimulada: boolean;

	/** `api` y `revisar` son reemplazables por dobles en las pruebas. */
	constructor(
		api: ApiPrestamos = apiPrestamos,
		revisar: Revisar = revisarConInventario,
		revisionSimulada = false
	) {
		this.#api = api;
		this.#revisar = revisar;
		this.#revisionSimulada = revisionSimulada;
	}

	async #usarFicha(id: string) {
		this.busqueda = id;
		this.cancelarRevision();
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

		const { ficha } = respuesta.dato;
		this.ficha = { ...ficha, ejemplar: simulacion.aplicar(ficha.ejemplar) };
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
		this.cancelarRevision();
	}

	/** Abre la pregunta «¿Está completo?» (devolución del juego cargado o revisión pendiente). */
	preguntarCompletitud() {
		this.revision = 'completitud';
		this.errorIniciar = null;
	}

	indicarFaltantes() {
		this.revision = 'faltantes';
		this.errorFaltantes = null;
	}

	cancelarRevision() {
		this.revision = null;
		this.faltantes = '';
		this.errorFaltantes = null;
	}

	/** «Sí, está completo»: el juego queda disponible en bodega. */
	async marcarCompleto() {
		if (this.modo === 'devolver' && this.prestamoFicha) {
			const activo = this.prestamoFicha;
			if (!(await this.#devolver(activo, 'En bodega'))) return;
			this.#avisar(
				'Devolución registrada',
				`${this.#nombre(activo)} volvió de ${activo.sansano.nombreSansano} y quedó disponible.`
			);
			this.limpiarFicha();
			return;
		}

		if (this.ficha && this.revisable) {
			await this.#revisarCargado({ estadoEjemplar: 'En bodega', estadoCompletitud: 'Completo' });
		}
	}

	/** «Faltan piezas»: el juego vuelve a bodega marcado Incompleto con lo que falta (§ 1.4). */
	async guardarFaltantes() {
		const comentarios = this.faltantes.trim();

		if (!comentarios) {
			this.errorFaltantes = 'Escribe qué falta, p. ej. «faltan 2 dados y una carta».';
			return;
		}

		const cambios: EdicionEjemplarDto = {
			estadoEjemplar: 'En bodega',
			estadoCompletitud: 'Incompleto',
			comentarios
		};

		if (this.modo === 'devolver' && this.prestamoFicha) {
			const activo = this.prestamoFicha;
			if (!(await this.#devolver(activo, 'En bodega'))) return;

			const marcado = await this.#revisar(
				{ ...activo.ejemplar, estadoEjemplar: 'En bodega' },
				cambios
			);
			if (!marcado.ok) {
				this.errorIniciar = `La devolución quedó registrada, pero no se pudo marcar como incompleto: ${marcado.error}`;
				this.prestamoFicha = null;
				return;
			}

			this.#avisar(
				this.#titulo('Devolución registrada con faltantes'),
				`${this.#nombre(activo)} quedó disponible y marcado como incompleto: «${comentarios}».`
			);
			this.limpiarFicha();
			return;
		}

		if (this.ficha && this.revisable) {
			await this.#revisarCargado(cambios);
		}
	}

	/** «Revisar después»: la devolución queda registrada y el juego «Para revisar». */
	async revisarDespues() {
		const activo = this.prestamoFicha;
		if (!activo || !(await this.#devolver(activo, 'Para revisar'))) return;

		this.#avisar(
			'Devolución registrada',
			`${this.#nombre(activo)} volvió de ${activo.sansano.nombreSansano} y quedó «Para revisar». Escanéalo cuando lo revises.`,
			'info'
		);
		this.limpiarFicha();
	}

	/** Devolución del préstamo que ya tiene el solicitante identificado (no impide prestarle otro). */
	async devolverDelSolicitante() {
		const activo = this.prestamoPersona;
		if (!activo || !(await this.#devolver(activo, 'Para revisar'))) return;

		this.#avisar(
			'Devolución registrada',
			`${this.#nombre(activo)} volvió y quedó «Para revisar». Escanéalo cuando lo revises.`,
			'info'
		);
		this.prestamoPersona = null;
	}

	async #devolver(
		activo: PrestamoEnCurso,
		estadoFinal: Extract<EstadoEjemplar, 'En bodega' | 'Para revisar'>
	) {
		const devolucion: DevolucionDto = { idPrestamo: activo.prestamo.idPrestamo, estadoFinal };

		this.enviando = true;
		this.errorIniciar = null;
		const respuesta = await this.#api.devolverPrestamo(devolucion);
		this.enviando = false;

		if (!respuesta.ok) {
			this.errorIniciar = respuesta.error;
			return false;
		}

		return true;
	}

	async #revisarCargado(cambios: EdicionEjemplarDto) {
		if (!this.ficha) return;
		const ficha = this.ficha;

		this.enviando = true;
		this.errorIniciar = null;
		const respuesta = await this.#revisar(ficha.ejemplar, cambios);
		this.enviando = false;

		if (!respuesta.ok) {
			this.errorIniciar = respuesta.error;
			return;
		}

		this.ficha = { ...ficha, ejemplar: respuesta.dato };
		this.cancelarRevision();
		this.#avisar(
			this.#titulo('Revisión registrada'),
			respuesta.dato.estadoCompletitud === 'Completo'
				? `${this.#nombre(ficha)} quedó disponible.`
				: `${this.#nombre(ficha)} quedó disponible y marcado como incompleto.`
		);
	}

	#nombre({
		juego,
		ejemplar
	}: {
		juego: { nombreJuego: string };
		ejemplar: { idEjemplar: string };
	}) {
		return `${juego.nombreJuego} (${ejemplar.idEjemplar})`;
	}

	#avisar(titulo: string, mensaje: string, tipo: 'success' | 'info' = 'success') {
		notificaciones.mostrar(tipo, titulo, mensaje, { duracion: 8000 });
	}

	/** Solo en desarrollo se delata la simulación; en el testing debe verse igual que lo real. */
	#titulo(titulo: string) {
		return this.#revisionSimulada && import.meta.env.DEV ? `${titulo} (simulado)` : titulo;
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
