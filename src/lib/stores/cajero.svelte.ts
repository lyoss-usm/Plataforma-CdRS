import * as apiPrestamos from '$lib/api/prestamos';
import * as apiInventario from '$lib/api/inventario';
import type { Resultado } from '$lib/api/cliente';
import { parsearRut, formatearRut, type DatosAltaSansano } from '$lib/data/junta.svelte';
import { comentarioConFaltantes } from '$lib/data/estados';
import type {
	BusquedaSolicitante,
	DevolucionDto,
	Documento,
	EdicionEjemplarDto,
	Ejemplar,
	EstadoEjemplar,
	FichaEjemplar,
	Juego,
	PrestamoEnCurso,
	PrestamoJuntaDto,
	Sansano,
	Suspension
} from '$lib/schemas';
import { adminSession } from '$lib/stores/adminSession.svelte';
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

/** Juego que coincide con la búsqueda por nombre, con sus copias (las disponibles primero). */
export interface Coincidencia {
	juego: Juego;
	ejemplares: Ejemplar[];
}

export interface OpcionesCajero {
	api?: ApiPrestamos;
	/**
	 * La revisión no llega a la DB: por defecto, si el cargo no tiene `inventario:editar` (Junior).
	 * Se avisa solo en dev.
	 */
	revisionSimulada?: boolean;
	/** Por defecto, la real (`revisarConInventario`) o la simulada según `revisionSimulada`. */
	revisar?: Revisar;
	/**
	 * Juegos y ejemplares para buscar por nombre en memoria (maqueta UX, sin endpoint). `null` si no
	 * se pudo cargar: se busca solo por código.
	 */
	inventario?: { juegos: Juego[]; ejemplares: Ejemplar[] } | null;
}

const MAX_COINCIDENCIAS = 8;

/** Minúsculas y sin tildes, para comparar nombres («Catán» = «catan»). */
function normalizar(texto: string): string {
	return texto
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.trim();
}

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
	/** Rechazo del servidor por campo del alta (p. ej. `rut` si ya está registrado). */
	errorAltaCampos = $state<Record<string, string>>({});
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

	/** Hay inventario cargado para buscar por nombre; si no, solo por código. */
	readonly porNombre: boolean;

	#api: ApiPrestamos;
	#revisar: Revisar;
	#revisionSimulada: boolean;

	/** Se actualiza con cada cambio confirmado, para que la búsqueda no muestre estados viejos. */
	#inventario = $state<{ juegos: Juego[]; ejemplares: Ejemplar[] }>({ juegos: [], ejemplares: [] });
	/** Consulta de ficha vigente: una respuesta de una consulta anterior no pisa el juego cargado. */
	#consulta = 0;

	/** `api` y `revisar` son reemplazables por dobles en las pruebas. */
	constructor({
		api = apiPrestamos,
		revisionSimulada = !adminSession.puede('inventario:editar'),
		revisar = revisionSimulada ? simulacion.revisarEjemplar : revisarConInventario,
		inventario = { juegos: [], ejemplares: [] }
	}: OpcionesCajero = {}) {
		this.porNombre = inventario !== null;
		this.#api = api;
		this.#revisar = revisar;
		this.#revisionSimulada = revisionSimulada;
		this.#inventario = inventario ?? { juegos: [], ejemplares: [] };
	}

	/** Otras copias disponibles del juego cargado, para ofrecerlas cuando este no se puede prestar. */
	otrasCopias = $derived.by((): Ejemplar[] => {
		const actual = this.ficha?.ejemplar;
		if (!actual) return [];

		return this.#inventario.ejemplares
			.filter((e) => e.idJuego === actual.idJuego && e.idEjemplar !== actual.idEjemplar)
			.map((e) => simulacion.aplicar(e))
			.filter((e) => e.estadoEjemplar === 'En bodega');
	});

	/** Juegos cuyo nombre contiene lo escrito (desde 2 letras), mientras no hay juego cargado. */
	coincidencias = $derived.by((): Coincidencia[] => {
		const texto = normalizar(this.busqueda);
		if (this.ficha || texto.length < 2) return [];

		const orden = (e: Ejemplar) => (e.estadoEjemplar === 'En bodega' ? 0 : 1);

		return this.#inventario.juegos
			.filter((juego) => normalizar(juego.nombreJuego).includes(texto))
			.map((juego) => ({
				juego,
				ejemplares: this.#inventario.ejemplares
					.filter((e) => e.idJuego === juego.idJuego)
					.map((e) => simulacion.aplicar(e))
					.sort((a, b) => orden(a) - orden(b))
			}))
			.filter(({ ejemplares }) => ejemplares.length > 0)
			.slice(0, MAX_COINCIDENCIAS);
	});

	async #usarFicha(id: string) {
		const consulta = ++this.#consulta;
		this.busqueda = id;
		this.cancelarRevision();
		this.buscandoFicha = true;
		const respuesta = await this.#api.buscarEjemplar(id);
		if (consulta !== this.#consulta) return;
		this.buscandoFicha = false;

		if (!respuesta.ok) {
			this.ficha = null;
			this.prestamoFicha = null;
			this.errorBusqueda =
				respuesta.status === 404
					? `No hay ningún juego con el código «${id}». Revisa el código impreso bajo el QR o búscalo por nombre.`
					: respuesta.error;
			return;
		}

		const { ficha } = respuesta.dato;
		this.#guardarCopia(ficha.ejemplar);
		this.ficha = { ...ficha, ejemplar: simulacion.aplicar(ficha.ejemplar) };
		this.prestamoFicha = respuesta.dato.prestamoActivo;
		this.errorBusqueda = null;
	}

	/**
	 * Enter en el buscador: un código exacto o una única copia que coincide se cargan al tiro; con
	 * varias, la lista de coincidencias ya está a la vista; sin ninguna, se intenta como código.
	 */
	buscar() {
		const texto = this.busqueda.trim();

		if (!texto) {
			this.ficha = null;
			this.errorBusqueda = 'Escribe el nombre o el código del juego (o escanéalo).';
			return;
		}

		this.errorIniciar = null;
		const copias = this.coincidencias.flatMap((c) => c.ejemplares);
		const exacto = this.#inventario.ejemplares.find((e) => e.idEjemplar === texto.toUpperCase());

		if (exacto) {
			void this.#usarFicha(exacto.idEjemplar);
		} else if (copias.length === 1) {
			void this.#usarFicha(copias[0].idEjemplar);
		} else if (copias.length === 0 && !/\d/.test(texto) && !this.porNombre) {
			this.errorBusqueda = `Ahora no se puede buscar por nombre. Escanea el juego o escribe el código impreso bajo el QR.`;
		} else if (copias.length === 0 && !/\d/.test(texto)) {
			this.errorBusqueda = `No hay juegos con «${texto}» en el nombre. Revisa cómo se escribe o usa el código impreso bajo el QR.`;
		} else if (copias.length === 0) {
			void this.#usarFicha(texto.toUpperCase());
		}
	}

	elegir(idEjemplar: string) {
		this.errorIniciar = null;
		void this.#usarFicha(idEjemplar);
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
		this.errorAltaCampos = {};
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
			this.errorAltaCampos = respuesta.campos ?? {};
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
		this.errorAltaCampos = {};
	}

	/** El RUT del alta ya estaba registrado: se cierra el alta y se identifica con ese registro. */
	usarRegistroExistente(datos: Pick<DatosAltaSansano, 'rut' | 'digitoVerificador'>) {
		this.cerrarAlta();
		this.rutEntrada = formatearRut(datos.rut, datos.digitoVerificador);
		void this.#cargarSolicitante(datos.rut);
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
		this.#consulta++;
		this.buscandoFicha = false;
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
		const cambios: EdicionEjemplarDto = {
			estadoEjemplar: 'En bodega',
			estadoCompletitud: 'Completo'
		};

		if (this.modo === 'devolver' && this.prestamoFicha) {
			const activo = this.prestamoFicha;
			const titulo = 'Devolución registrada';
			const mensaje = `${this.#nombre(activo)} volvió de ${activo.sansano.nombreSansano} y quedó disponible.`;

			// La devolución no toca la completitud: si estaba Incompleto, se guarda «Completo» revisándolo.
			if (activo.ejemplar.estadoCompletitud !== 'Completo') {
				await this.#devolverYRevisar(activo, cambios, titulo, mensaje);
				return;
			}

			const consulta = this.#consulta;
			if (!(await this.#devolver(activo, 'En bodega'))) return;
			this.#avisar(titulo, mensaje);
			if (consulta === this.#consulta) this.limpiarFicha();
			return;
		}

		if (this.ficha && this.revisable) {
			await this.#revisarCargado(cambios);
		}
	}

	/** «Faltan piezas»: el juego vuelve a bodega marcado Incompleto con lo que falta (§ 1.4). */
	async guardarFaltantes() {
		const faltantes = this.faltantes.trim();

		if (!faltantes) {
			this.errorFaltantes = 'Escribe qué falta, p. ej. «faltan 2 dados y una carta».';
			return;
		}

		const cambios = (ejemplar: Ejemplar): EdicionEjemplarDto => ({
			estadoEjemplar: 'En bodega',
			estadoCompletitud: 'Incompleto',
			comentarios: comentarioConFaltantes(ejemplar.comentarios, faltantes)
		});

		if (this.modo === 'devolver' && this.prestamoFicha) {
			const activo = this.prestamoFicha;
			await this.#devolverYRevisar(
				activo,
				cambios(activo.ejemplar),
				'Devolución registrada con faltantes',
				`${this.#nombre(activo)} quedó disponible y marcado como incompleto: «${faltantes}».`
			);
			return;
		}

		if (this.ficha && this.revisable) {
			await this.#revisarCargado(cambios(this.ficha.ejemplar));
		}
	}

	/** «Revisar después»: la devolución queda registrada y el juego «Para revisar». */
	async revisarDespues() {
		const activo = this.prestamoFicha;
		const consulta = this.#consulta;
		if (!activo || !(await this.#devolver(activo, 'Para revisar'))) return;

		this.#avisar(
			'Devolución registrada',
			`${this.#nombre(activo)} volvió de ${activo.sansano.nombreSansano} y quedó «Para revisar». Escanéalo cuando lo revises.`,
			'info'
		);
		if (consulta === this.#consulta) this.limpiarFicha();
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

		// El mismo préstamo puede estar a la vista como ficha y como préstamo del solicitante.
		const devuelto: Ejemplar = { ...activo.ejemplar, estadoEjemplar: estadoFinal };
		this.#guardarCopia(devuelto);
		if (this.prestamoPersona?.prestamo.idPrestamo === devolucion.idPrestamo) {
			this.prestamoPersona = null;
		}
		if (this.ficha && this.prestamoFicha?.prestamo.idPrestamo === devolucion.idPrestamo) {
			this.ficha = { ...this.ficha, ejemplar: devuelto };
			this.prestamoFicha = null;
		}

		return true;
	}

	/**
	 * Devolución con revisión (§ 1.4): primero queda «Para revisar» y la revisión lo deja en bodega.
	 * Si la revisión falla, el juego no queda disponible por error: sigue «Para revisar» con la
	 * pregunta abierta, y reintentar guarda solo la revisión.
	 */
	async #devolverYRevisar(
		activo: PrestamoEnCurso,
		cambios: EdicionEjemplarDto,
		titulo: string,
		mensaje: string
	) {
		const consulta = this.#consulta;
		if (!(await this.#devolver(activo, 'Para revisar'))) return;

		this.enviando = true;
		const respuesta = await this.#revisar(
			{ ...activo.ejemplar, estadoEjemplar: 'Para revisar' },
			cambios
		);
		this.enviando = false;
		const vigente = consulta === this.#consulta;

		if (!respuesta.ok) {
			const error = `La devolución quedó registrada, pero no se pudo guardar la revisión (${respuesta.error}). ${this.#nombre(activo)} quedó «Para revisar»: inténtalo de nuevo.`;
			if (vigente) this.errorIniciar = error;
			else notificaciones.mostrar('error', 'Revisión sin guardar', error, { duracion: 8000 });
			return;
		}

		this.#revisado(respuesta.dato);
		this.#avisar(this.#titulo(titulo), mensaje);
		if (vigente) this.limpiarFicha();
	}

	async #revisarCargado(cambios: EdicionEjemplarDto) {
		if (!this.ficha) return;
		const ficha = this.ficha;
		const consulta = this.#consulta;

		this.enviando = true;
		this.errorIniciar = null;
		const respuesta = await this.#revisar(ficha.ejemplar, cambios);
		this.enviando = false;
		// Si mientras tanto se cargó otro juego, el resultado no lo reemplaza.
		const vigente = consulta === this.#consulta;

		if (!respuesta.ok) {
			if (vigente) this.errorIniciar = respuesta.error;
			else {
				notificaciones.mostrar(
					'error',
					'Revisión sin guardar',
					`${this.#nombre(ficha)}: ${respuesta.error}`,
					{ duracion: 8000 }
				);
			}
			return;
		}

		this.#revisado(respuesta.dato);
		if (vigente) {
			this.ficha = { ...ficha, ejemplar: respuesta.dato };
			this.cancelarRevision();
		}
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

	/** Refleja en el inventario local (búsqueda por nombre, otras copias) un estado confirmado. */
	#guardarCopia(ejemplar: Ejemplar) {
		const i = this.#inventario.ejemplares.findIndex((e) => e.idEjemplar === ejemplar.idEjemplar);
		if (i >= 0) this.#inventario.ejemplares[i] = ejemplar;
	}

	/** Lo simulado no llega a la DB: el inventario local se queda con el estado real. */
	#revisado(ejemplar: Ejemplar) {
		if (!this.#revisionSimulada) this.#guardarCopia(ejemplar);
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
		const consulta = this.#consulta;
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

		this.#guardarCopia({ ...fichaActual.ejemplar, estadoEjemplar: 'Prestado' });
		if (consulta === this.#consulta) this.limpiarFicha();
		this.limpiarSolicitante();
	}
}
