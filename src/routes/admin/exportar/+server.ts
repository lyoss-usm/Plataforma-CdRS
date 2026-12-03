import type { RequestHandler } from './$types';
import { dev } from '$app/environment';
import { strToU8, zipSync } from 'fflate';
import { z } from 'zod';
import { exportDatasetSchema } from '$lib/schemas';
import { generarCSV } from '$lib/server/exportar';
import { respuestaError } from '$lib/server/respuestas';

const datasetsSchema = z.array(exportDatasetSchema).min(1);

export const GET: RequestHandler = async ({ url, locals }) => {
	if (locals.staff?.rol !== 'directivo') {
		return respuestaError(403, 'Solo el Directivo puede exportar datos.', {
			codigo: 'sin_permiso'
		});
	}

	const parsed = datasetsSchema.safeParse([...new Set(url.searchParams.getAll('dataset'))]);
	if (!parsed.success) {
		return respuestaError(400, 'Dataset inválido.', { codigo: 'datos_invalidos' });
	}

	try {
		const fecha = new Date().toISOString().slice(0, 10);
		const resultados = await Promise.all(parsed.data.map((d) => generarCSV(d, locals.supabase)));

		if (resultados.length === 1) {
			const { csv, dataset } = resultados[0];

			return new Response(csv, {
				headers: {
					'Content-Type': 'text/csv; charset=utf-8',
					'Content-Disposition': `attachment; filename="${dataset}_${fecha}.csv"`,
					'Cache-Control': 'no-store'
				}
			});
		}

		const archivos = Object.fromEntries(
			resultados.map(({ dataset, csv }) => [`${dataset}_${fecha}.csv`, strToU8(csv)])
		);
		const zip = zipSync(archivos);

		return new Response(new Uint8Array(zip), {
			headers: {
				'Content-Type': 'application/zip',
				'Content-Disposition': `attachment; filename="exportacion_${fecha}.zip"`,
				'Cache-Control': 'no-store'
			}
		});
	} catch (e) {
		console.error('[exportar]', e);
		return respuestaError(
			500,
			dev && e instanceof Error ? e.message : 'No se pudo generar la exportación.',
			{ codigo: 'error_interno' }
		);
	}
};
