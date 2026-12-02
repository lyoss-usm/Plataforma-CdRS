import { getContext, setContext } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';
import * as apiInventario from '$lib/api/inventario';
import type { Resultado } from '$lib/api/cliente';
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

const CLAVE = Symbol('inventario');

export function proveerInventario(inventario: Inventario): Inventario {
	return setContext(CLAVE, inventario);
}

export function usarInventario(): Inventario {
	return getContext<Inventario>(CLAVE);
}
