import * as apiExportacion from '$lib/api/exportacion';
import { exportDatasetSchema, type ExportDataset } from '$lib/schemas';

export type ApiExportacion = typeof apiExportacion;
export type EstadoExportacion = 'idle' | 'loading' | 'success' | 'error';

const DATASETS = exportDatasetSchema.options;

/**
 * Modelo de pantalla de la exportación de datos (solo Directivo). Guarda la selección y el estado
 * de la descarga; abrir el diálogo y guardar el archivo en el equipo quedan en `ExportarDatos`.
 */
export class Exportacion {
	seleccion = $state<ExportDataset[]>([...DATASETS]);
	estado = $state<EstadoExportacion>('idle');
	mensaje = $state('');
	totalDescargado = $state(0);

	todosMarcados = $derived(this.seleccion.length === DATASETS.length);

	#api: ApiExportacion;

	/** `api` es reemplazable por un doble en las pruebas. */
	constructor(api: ApiExportacion = apiExportacion) {
		this.#api = api;
	}

	reiniciar() {
		this.estado = 'idle';
		this.mensaje = '';
	}

	alternarTodos() {
		this.seleccion = this.todosMarcados ? [] : [...DATASETS];
	}

	/** Devuelve el archivo listo para guardar, o `null` si falló (el motivo queda en `mensaje`). */
	async exportar(): Promise<{ nombre: string; blob: Blob } | null> {
		if (this.estado === 'loading') return null;

		const elegidos = DATASETS.filter((d) => this.seleccion.includes(d));
		if (elegidos.length === 0) return null;

		this.estado = 'loading';
		this.mensaje = '';

		const r = await this.#api.exportar(elegidos);

		if (!r.ok) {
			this.mensaje =
				r.status === 403
					? 'Solo los directivos pueden exportar datos.'
					: r.codigo === 'red' || r.codigo === 'sesion_expirada'
						? r.error
						: 'No se pudo generar la exportación. Intenta de nuevo.';
			this.estado = 'error';
			return null;
		}

		this.totalDescargado = elegidos.length;
		this.estado = 'success';

		return {
			nombre: r.dato.nombre ?? (elegidos.length === 1 ? `${elegidos[0]}.csv` : 'exportacion.zip'),
			blob: r.dato.blob
		};
	}
}
