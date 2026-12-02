import {
	ejemplarGuardadoSchema,
	juegoGuardadoSchema,
	type AltaEjemplarDto,
	type CreateJuegoDto,
	type EdicionEjemplarDto,
	type UpdateJuegoDto
} from '$lib/schemas';
import { pedir } from './cliente';

/** Cliente de los endpoints del inventario (`/admin/inventario/*`, wiki § 2.1). */

const errorPorDefecto = 'No se pudo guardar.';

const urlEjemplar = (idEjemplar: string) =>
	`/admin/inventario/ejemplares/${encodeURIComponent(idEjemplar)}`;

export function crearJuego(datos: CreateJuegoDto) {
	return pedir('/admin/inventario/juegos', {
		method: 'POST',
		cuerpo: datos,
		schema: juegoGuardadoSchema,
		errorPorDefecto
	});
}

export function actualizarJuego(idJuego: number, cambios: UpdateJuegoDto) {
	return pedir(`/admin/inventario/juegos/${idJuego}`, {
		method: 'PATCH',
		cuerpo: cambios,
		schema: juegoGuardadoSchema,
		errorPorDefecto
	});
}

export function eliminarJuego(idJuego: number) {
	return pedir(`/admin/inventario/juegos/${idJuego}`, { method: 'DELETE', errorPorDefecto });
}

export function crearEjemplar(datos: AltaEjemplarDto) {
	return pedir('/admin/inventario/ejemplares', {
		method: 'POST',
		cuerpo: datos,
		schema: ejemplarGuardadoSchema,
		errorPorDefecto
	});
}

export function actualizarEjemplar(idEjemplar: string, cambios: EdicionEjemplarDto) {
	return pedir(urlEjemplar(idEjemplar), {
		method: 'PATCH',
		cuerpo: cambios,
		schema: ejemplarGuardadoSchema,
		errorPorDefecto
	});
}

export function eliminarEjemplar(idEjemplar: string) {
	return pedir(urlEjemplar(idEjemplar), { method: 'DELETE', errorPorDefecto });
}
