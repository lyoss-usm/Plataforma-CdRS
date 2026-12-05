import type { NombrePermiso } from '$lib/schemas/sesion';

export type AdminRole = 'junior' | 'senior' | 'directivo';

export interface AdminUser {
	name: string;
	avatar: string;
	role: AdminRole;
}

const avatarPorDefecto = '/logos/logo.webp';

class AdminSession {
	// Valor inicial mínimo: el layout de /admin lo reemplaza con el staff real antes de renderizar.
	user = $state<AdminUser>({ name: '', avatar: avatarPorDefecto, role: 'junior' });
	permisos = $state<readonly NombrePermiso[]>([]);

	/** Fija el staff autenticado (lo llama el layout de /admin con los datos del guard). */
	iniciar(staff: { nombre: string; rol: AdminRole; permisos: readonly NombrePermiso[] }) {
		this.user = { name: staff.nombre, avatar: avatarPorDefecto, role: staff.rol };
		this.permisos = staff.permisos;
	}

	/** Solo para mostrar u ocultar opciones: la autoridad es la RLS. */
	puede(permiso: NombrePermiso): boolean {
		return this.permisos.includes(permiso);
	}
}

export const adminSession = new AdminSession();
