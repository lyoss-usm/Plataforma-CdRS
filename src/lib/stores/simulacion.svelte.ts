import { SvelteMap } from 'svelte/reactivity';
import type { EdicionEjemplarDto, Ejemplar, EstadoEjemplar } from '$lib/schemas';
import type { Resultado } from '$lib/api/cliente';

/**
 * Maqueta UX (rama ux/rediseno-escanear): cambios que la interfaz simula en memoria cuando el cargo
 * no tiene el permiso o falta el backend, para poder probar el flujo con usuarios. Nada llega a la
 * DB y se pierde al recargar. Quitar cuando exista la revisión real del Junior (`prestamos:devolver`).
 */
class Simulacion {
	#ejemplares = new SvelteMap<string, { desde: EstadoEjemplar; cambios: EdicionEjemplarDto }>();

	/** Revisión simulada: misma firma que la real (`Revisar` en `cajero.svelte.ts`). */
	revisarEjemplar = async (
		ejemplar: Ejemplar,
		cambios: EdicionEjemplarDto
	): Promise<Resultado<Ejemplar>> => {
		this.#ejemplares.set(ejemplar.idEjemplar, { desde: ejemplar.estadoEjemplar, cambios });
		return { ok: true, dato: { ...ejemplar, ...cambios } };
	};

	/** Aplica lo simulado mientras la DB siga en el estado desde el que se simuló. */
	aplicar(ejemplar: Ejemplar): Ejemplar {
		const simulado = this.#ejemplares.get(ejemplar.idEjemplar);

		if (!simulado || simulado.desde !== ejemplar.estadoEjemplar) {
			this.#ejemplares.delete(ejemplar.idEjemplar);
			return ejemplar;
		}

		return { ...ejemplar, ...simulado.cambios };
	}
}

export const simulacion = new Simulacion();
