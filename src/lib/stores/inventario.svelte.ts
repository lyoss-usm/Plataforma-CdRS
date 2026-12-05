import { getContext, setContext } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';
import * as apiInventario from '$lib/api/inventario';
import type { Resultado } from '$lib/api/cliente';
import { comentarioConFaltantes } from '$lib/data/estados';
import { notificaciones } from '$lib/stores/notificaciones.svelte';
import type {
	AltaEjemplarDto,
	CreateJuegoDto,
	EdicionEjemplarDto,
	Ejemplar,
	Juego,
	UpdateJuegoDto
} from '$lib/schemas';

export type { Resultado };
export type ApiInventario = typeof apiInventario;

/**
 * Inventario real (#19): parte de los datos del load de /admin/inventario y aplica cada cambio
 * confirmado por el servidor (endpoints de /admin/inventario/*), sin recargar la página. Vive en el
 * panel (contexto), no como singleton de módulo, para no compartir estado entre peticiones en SSR.
 */
export class Inventario {
	juegos = $state<Juego[]>([]);
	ejemplares = $state<Ejemplar[]>([]);

	#api: ApiInventario;

	/** `api` es reemplazable por un doble en las pruebas. */
	constructor(
		datos: { juegos: Juego[]; ejemplares: Ejemplar[] },
		api: ApiInventario = apiInventario
	) {
		this.juegos = datos.juegos;
		this.ejemplares = datos.ejemplares;
		this.#api = api;
	}

	#porJuego = $derived.by(() => {
		const mapa = new SvelteMap<number, Ejemplar[]>();
		for (const ejemplar of this.ejemplares) {
			mapa.set(ejemplar.idJuego, [...(mapa.get(ejemplar.idJuego) ?? []), ejemplar]);
		}
		return mapa;
	});

	juegoDe(idJuego: number): Juego | null {
		return this.juegos.find((j) => j.idJuego === idJuego) ?? null;
	}

	ejemplaresDeJuego(idJuego: number): Ejemplar[] {
		return this.#porJuego.get(idJuego) ?? [];
	}

	disponibleDe(idJuego: number): boolean {
		return this.ejemplaresDeJuego(idJuego).some((e) => e.estadoEjemplar === 'En bodega');
	}

	/** Copias que volvieron de un préstamo y falta revisar (wiki § 1.4). */
	paraRevisarDe(idJuego: number): Ejemplar[] {
		return this.ejemplaresDeJuego(idJuego).filter((e) => e.estadoEjemplar === 'Para revisar');
	}

	totalParaRevisar = $derived(
		this.ejemplares.filter((e) => e.estadoEjemplar === 'Para revisar').length
	);

	async crearJuego(datos: CreateJuegoDto): Promise<Resultado<Juego>> {
		const r = await this.#api.crearJuego(datos);
		if (!r.ok) return r;

		const { juego } = r.dato;
		this.juegos.push(juego);
		this.juegos.sort((a, b) => a.nombreJuego.localeCompare(b.nombreJuego, 'es'));

		return { ok: true, dato: juego };
	}

	async actualizarJuego(idJuego: number, cambios: UpdateJuegoDto): Promise<Resultado<Juego>> {
		const r = await this.#api.actualizarJuego(idJuego, cambios);
		if (!r.ok) return r;

		const actualizado = r.dato.juego;
		const juego = this.juegoDe(idJuego);
		// En el lugar: la ficha abierta guarda la referencia y se actualiza sola.
		if (juego) Object.assign(juego, actualizado);

		return { ok: true, dato: juego ?? actualizado };
	}

	async eliminarJuego(idJuego: number): Promise<Resultado> {
		const r = await this.#api.eliminarJuego(idJuego);
		if (!r.ok) return r;

		this.juegos = this.juegos.filter((j) => j.idJuego !== idJuego);

		return r;
	}

	async crearEjemplar(datos: AltaEjemplarDto): Promise<Resultado<Ejemplar>> {
		const r = await this.#api.crearEjemplar(datos);
		if (!r.ok) return r;

		const { ejemplar } = r.dato;
		this.ejemplares.push(ejemplar);

		return { ok: true, dato: ejemplar };
	}

	async actualizarEjemplar(
		idEjemplar: string,
		cambios: EdicionEjemplarDto
	): Promise<Resultado<Ejemplar>> {
		const r = await this.#api.actualizarEjemplar(idEjemplar, cambios);
		if (!r.ok) return r;

		const actualizado = r.dato.ejemplar;
		const ejemplar = this.ejemplares.find((e) => e.idEjemplar === idEjemplar);
		if (ejemplar) Object.assign(ejemplar, actualizado);

		return { ok: true, dato: ejemplar ?? actualizado };
	}

	async eliminarEjemplar(idEjemplar: string): Promise<Resultado> {
		const r = await this.#api.eliminarEjemplar(idEjemplar);
		if (!r.ok) return r;

		this.ejemplares = this.ejemplares.filter((e) => e.idEjemplar !== idEjemplar);

		return r;
	}
}

/**
 * Revisión de las copias «Para revisar» de un juego desde Inventario (wiki § 1.4): una a una,
 * «¿Está completo?» → vuelve a bodega Completo, o Incompleto con lo que falta.
 */
export class RevisionPendiente {
	pendientes = $state<Ejemplar[]>([]);
	actual = $derived<Ejemplar | null>(this.pendientes[0] ?? null);
	revisadas = $state(0);
	total = $derived(this.revisadas + this.pendientes.length);
	/** Se revisó la última copia: la pantalla ya avisó y puede cerrarse. */
	terminada = $state(false);

	indicandoFaltantes = $state(false);
	faltantes = $state('');
	errorFaltantes = $state<string | null>(null);
	error = $state<string | null>(null);
	enviando = $state(false);

	#inventario: Inventario;
	#juego: Juego;

	constructor(inventario: Inventario, juego: Juego) {
		this.#inventario = inventario;
		this.#juego = juego;
		this.pendientes = inventario.paraRevisarDe(juego.idJuego);
	}

	indicarFaltantes() {
		this.indicandoFaltantes = true;
		this.errorFaltantes = null;
	}

	volver() {
		this.indicandoFaltantes = false;
		this.errorFaltantes = null;
	}

	marcarCompleto() {
		return this.#guardar({ estadoEjemplar: 'En bodega', estadoCompletitud: 'Completo' });
	}

	guardarFaltantes() {
		const faltantes = this.faltantes.trim();

		if (!faltantes) {
			this.errorFaltantes = 'Escribe qué falta, p. ej. «faltan 2 dados y una carta».';
			return Promise.resolve();
		}

		return this.#guardar({
			estadoEjemplar: 'En bodega',
			estadoCompletitud: 'Incompleto',
			comentarios: comentarioConFaltantes(this.actual?.comentarios ?? null, faltantes)
		});
	}

	async #guardar(cambios: EdicionEjemplarDto) {
		const actual = this.actual;
		if (!actual) return;

		this.enviando = true;
		this.error = null;
		const r = await this.#inventario.actualizarEjemplar(actual.idEjemplar, cambios);
		this.enviando = false;

		if (!r.ok) {
			this.error = r.error;
			return;
		}

		this.pendientes = this.pendientes.slice(1);
		this.revisadas += 1;
		this.indicandoFaltantes = false;
		this.faltantes = '';

		if (this.pendientes.length === 0) this.#terminar();
	}

	#terminar() {
		const nombre = this.#juego.nombreJuego;
		notificaciones.mostrar(
			'success',
			'Revisión registrada',
			this.revisadas === 1
				? `${nombre} quedó disponible.`
				: `Las ${this.revisadas} copias de ${nombre} quedaron disponibles.`
		);
		this.terminada = true;
	}
}

const CLAVE = Symbol('inventario');

export function proveerInventario(inventario: Inventario): Inventario {
	return setContext(CLAVE, inventario);
}

export function usarInventario(): Inventario {
	return getContext<Inventario>(CLAVE);
}
