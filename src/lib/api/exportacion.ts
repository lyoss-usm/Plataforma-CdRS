import type { ExportDataset } from '$lib/schemas';
import { pedirArchivo } from './cliente';

/** Cliente de `GET /admin/exportar`: un CSV por dataset, o un ZIP si son varios. */
export function exportar(datasets: ExportDataset[]) {
	const parametros = new URLSearchParams(datasets.map((d) => ['dataset', d]));
	return pedirArchivo(`/admin/exportar?${parametros}`);
}
