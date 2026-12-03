import * as apiCatalogo from '$lib/api/catalogo';
import type { CatalogFilterValues, CatalogGame, CatalogPage } from '$lib/schemas';

export type ApiCatalogo = typeof apiCatalogo;

const FILTROS_INICIALES: CatalogFilterValues = {
	nombre: '',
	jugadores: null,
	duracionMin: null,
	duracionMax: null,
	disponible: null,
	calificacionMin: null
};

/** Espera tras el último cambio de filtro antes de consultar. */
const ESPERA_FILTROS_MS = 300;

/**
 * Modelo de pantalla del catálogo público (#10): parte de la página del `load` y consulta
 * `/api/catalogo` al cambiar los filtros (con espera y cancelando la consulta anterior) o al pedir
 * más juegos. También recuerda el juego elegido para abrir la solicitud.
 */
export class Catalogo {
	pagina = $state<CatalogPage>({ juegos: [], total: 0, hayMas: false });
	error = $state<string | null>(null);
	cargando = $state(false);
	filtrosActuales = $state<CatalogFilterValues | null>({ ...FILTROS_INICIALES });
	juegoSeleccionado = $state<CatalogGame | null>(null);

	juegosRestantes = $derived(Math.max(this.pagina.total - this.pagina.juegos.length, 0));

	#api: ApiCatalogo;
	#solicitudActual: AbortController | null = null;
	#temporizador: ReturnType<typeof setTimeout> | null = null;

	/** `api` es reemplazable por un doble en las pruebas. */
	constructor(
		inicial: { pagina: CatalogPage; error: string | null },
		api: ApiCatalogo = apiCatalogo
	) {
		this.pagina = inicial.pagina;
		this.error = inicial.error;
		this.#api = api;
	}

	async #consultar(filtros: CatalogFilterValues, offset = 0, acumular = false): Promise<void> {
		const controlador = new AbortController();
		this.#solicitudActual = controlador;
		this.cargando = true;
		this.error = null;

		const r = await this.#api.consultarCatalogo(filtros, offset, controlador.signal);

		// Otra consulta la reemplazó (o se canceló al cambiar los filtros).
		if (this.#solicitudActual !== controlador) {
			return;
		}

		this.#solicitudActual = null;
		this.cargando = false;

		if (!r.ok) {
			if (r.codigo === 'cancelado') {
				return;
			}

			console.error('No se pudo consultar el catálogo:', r.error);
			this.error = 'No pudimos actualizar el catálogo en este momento.';
			return;
		}

		const nuevaPagina = r.dato;

		if (acumular) {
			this.pagina = {
				juegos: [...this.pagina.juegos, ...nuevaPagina.juegos],
				total: nuevaPagina.total,
				hayMas: nuevaPagina.hayMas
			};
		} else {
			this.pagina = nuevaPagina;
		}
	}

	#cancelarPendientes(): void {
		if (this.#temporizador !== null) {
			clearTimeout(this.#temporizador);
			this.#temporizador = null;
		}

		if (this.#solicitudActual !== null) {
			this.#solicitudActual.abort();
			this.#solicitudActual = null;
		}
	}

	/** `null` = los filtros no son válidos todavía: no se consulta. */
	programarConsulta(filtros: CatalogFilterValues | null): void {
		this.#cancelarPendientes();

		this.filtrosActuales = filtros;
		this.cargando = filtros !== null;

		if (filtros === null) {
			return;
		}

		this.#temporizador = setTimeout(() => {
			this.#temporizador = null;
			void this.#consultar(filtros);
		}, ESPERA_FILTROS_MS);
	}

	async cargarMas(): Promise<void> {
		if (
			this.filtrosActuales === null ||
			this.cargando ||
			this.error !== null ||
			!this.pagina.hayMas
		) {
			return;
		}

		await this.#consultar(this.filtrosActuales, this.pagina.juegos.length, true);
	}

	abrirSolicitud(juego: CatalogGame): void {
		this.juegoSeleccionado = juego;
	}

	cerrarSolicitud(): void {
		this.juegoSeleccionado = null;
	}

	/** Llamar al desmontar el componente. */
	destruir(): void {
		this.#cancelarPendientes();
	}
}
