/**
 * Escáner global del panel: el botón «Escanear» (barra inferior e Inicio) abre la cámara desde
 * cualquier pantalla y deja el código en `pendiente`; el cajero lo toma al montarse o al cambiar.
 */
class Escaner {
	abierto = $state(false);
	pendiente = $state<string | null>(null);

	abrir() {
		this.abierto = true;
	}

	cerrar() {
		this.abierto = false;
	}

	recibir(idEjemplar: string) {
		this.abierto = false;
		this.pendiente = idEjemplar;
	}

	/** Entrega el código pendiente una sola vez. */
	tomar(): string | null {
		const id = this.pendiente;
		this.pendiente = null;
		return id;
	}
}

export const escaner = new Escaner();
