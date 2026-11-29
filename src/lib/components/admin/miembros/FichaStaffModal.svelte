<script lang="ts">
	import Icon from '$lib/components/Icon.svelte';
	import Modal from '$lib/components/admin/primitives/Modal.svelte';
	import StatusBadge from '$lib/components/admin/primitives/StatusBadge.svelte';
	import Dropdown from '$lib/components/admin/primitives/Dropdown.svelte';
	import FormField from '$lib/components/admin/primitives/FormField.svelte';
	import TelefonoInput from '$lib/components/forms/TelefonoInput.svelte';
	import { formatearRut } from '$lib/data/junta.svelte';
	import { formatearTelefono, type StaffFila } from '$lib/schemas';
	import { FichaStaff } from '$lib/stores/miembros.svelte';

	interface Props {
		ficha: StaffFila;
		cargos: { idCargo: number; nombreCargo: string }[];
		/** Permisos efectivos del cargo actual (`CargoPermiso`). */
		permisos: string[];
		puedeGestionar: boolean;
		onclose: () => void;
	}

	let { ficha: sansano, cargos, permisos, puedeGestionar: gestiona, onclose }: Props = $props();

	// Se pasa como función: tras guardar se recarga la nómina y la ficha llega actualizada.
	const ficha = new FichaStaff(() => sansano);

	const itemsCargo = $derived(
		cargos.map((c) => ({ value: String(c.idCargo), label: c.nombreCargo }))
	);

	const suspension = $derived(sansano.suspendido);
	const historial = $derived({
		solicitudes: sansano.solicitudes,
		prestamos: sansano.prestamos,
		suspensiones: sansano.suspensiones
	});
	const totalHistorial = $derived(
		historial.solicitudes + historial.prestamos + historial.suspensiones
	);

	const claseBotonSecundario =
		'cursor-pointer rounded-base border border-glass-border px-4 py-2 text-on-surface-variant transition hover:bg-white/5 hover:text-on-surface';
	const claseBotonPrimario =
		'inline-flex cursor-pointer items-center gap-2 rounded-base border border-primary/50 bg-primary/10 px-4 py-2 font-semibold text-primary transition hover:bg-primary/20 hover:ice-glow disabled:cursor-not-allowed disabled:opacity-40';
	const claseBotonPeligro =
		'inline-flex cursor-pointer items-center gap-2 rounded-base border border-error/50 bg-error/15 px-4 py-2 font-semibold text-error transition hover:bg-error/25 disabled:cursor-not-allowed disabled:opacity-40';
	const claseBotonBaja =
		'inline-flex cursor-pointer items-center gap-2 rounded-base border border-tertiary/50 bg-tertiary/10 px-3 py-1.5 font-mono text-xs uppercase tracking-wider text-tertiary transition hover:bg-tertiary/20';
	const claseInput =
		'w-full rounded-base border bg-surface-container-lowest px-4 py-2.5 text-body-md text-on-surface transition outline-none placeholder:text-on-surface-variant/70 focus:border-primary/50';
	const claseInputValido = `${claseInput} border-glass-border`;
	const claseInputInvalido = `${claseInput} border-error`;

	function toneCargo(nombreCargo: string): 'error' | 'info' | 'neutral' {
		if (nombreCargo === 'Directivo') return 'error';
		if (nombreCargo === 'Senior') return 'info';

		return 'neutral';
	}

	function guardar(evento: SubmitEvent) {
		evento.preventDefault();
		void ficha.guardar();
	}

	async function confirmar(evento: SubmitEvent) {
		evento.preventDefault();
		if (await ficha.confirmar()) onclose();
	}
</script>

<Modal title={`Ficha de ${sansano.nombreSansano}`} size="lg" {onclose}>
	{#if ficha.modo === 'confirmar'}
		<form id="ficha-gestion" onsubmit={confirmar} class="flex items-start gap-3">
			<span
				class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-error/50 bg-error/15"
			>
				<Icon name="trash-2" class="h-4 w-4 text-error" strokeWidth={2} />
			</span>
			<div class="flex flex-col gap-1">
				<p class="text-body-md font-medium text-on-surface">
					{ficha.accion === 'baja' ? '¿Dar de baja al staff?' : '¿Eliminar el registro?'}
				</p>
				<p class="text-body-md text-on-surface-variant">
					{#if ficha.accion === 'baja'}
						Se quitará el cargo a
						<span class="font-semibold text-on-surface">{sansano.nombreSansano}</span>. Deja de
						operar los paneles pero su historial se conserva.
					{:else}
						El registro de
						<span class="font-semibold text-on-surface">{sansano.nombreSansano}</span>
						se eliminará de forma permanente. Solo es posible si no tiene historial.
					{/if}
				</p>
			</div>
		</form>
	{:else if ficha.modo === 'editar'}
		<form id="ficha-editar" onsubmit={guardar} novalidate class="flex flex-col gap-4">
			<div class="rounded-base border border-glass-border p-4">
				<p class="font-mono text-[10px] tracking-wider text-on-surface-variant/70 uppercase">
					Identidad (no se edita)
				</p>
				<p class="mt-1 font-mono text-body-md text-on-surface">
					{formatearRut(sansano.rutSansano, sansano.digitoVerificador)} · Rol
					{sansano.rolSansano}
				</p>
			</div>

			<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
				<FormField label="Nombre" htmlFor="staff-nombre" error={ficha.errores.nombre}>
					<input
						id="staff-nombre"
						name="nombreSansano"
						type="text"
						bind:value={ficha.nombre}
						onblur={() => ficha.marcarTocado('nombre')}
						aria-invalid={ficha.errores.nombre !== null}
						aria-describedby={ficha.errores.nombre ? 'staff-nombre-error' : undefined}
						class={ficha.errores.nombre ? claseInputInvalido : claseInputValido}
					/>
				</FormField>

				<FormField label="Teléfono" htmlFor="staff-telefono" error={ficha.errores.telefono}>
					<TelefonoInput
						id="staff-telefono"
						bind:value={ficha.telefono}
						inputClass={ficha.errores.telefono ? claseInputInvalido : claseInputValido}
						onblur={() => ficha.marcarTocado('telefono')}
						invalid={ficha.errores.telefono !== null}
						describedby={ficha.errores.telefono ? 'staff-telefono-error' : undefined}
					/>
				</FormField>
			</div>

			<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
				<FormField label="Correo institucional" htmlFor="staff-correo" error={ficha.errores.correo}>
					<input
						id="staff-correo"
						name="correoInstitucional"
						type="email"
						bind:value={ficha.correo}
						onblur={() => ficha.marcarTocado('correo')}
						aria-invalid={ficha.errores.correo !== null}
						aria-describedby={ficha.errores.correo ? 'staff-correo-error' : undefined}
						class={ficha.errores.correo ? claseInputInvalido : claseInputValido}
					/>
				</FormField>

				<FormField label="Cargo" htmlFor="staff-cargo" error={ficha.errores.cargo}>
					<div class="[&>div]:w-full">
						<Dropdown
							items={itemsCargo}
							value={ficha.cargoSeleccion}
							onchange={(valor) => ficha.elegirCargo(valor)}
							placeholder="Seleccionar cargo"
						/>
					</div>
				</FormField>
			</div>

			{#if ficha.errorGestion}
				<p
					class="text-body-sm flex items-start gap-2 rounded-base border border-error/40 bg-error/15 p-3 text-error"
					role="alert"
				>
					<Icon name="circle-alert" class="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.8} />
					<span>{ficha.errorGestion}</span>
				</p>
			{/if}
		</form>
	{:else}
		<div class="flex flex-col gap-4">
			<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
				<div class="rounded-base border border-glass-border p-4">
					<p class="font-mono text-[10px] tracking-wider text-on-surface-variant/70 uppercase">
						Datos
					</p>
					<p class="mt-1 font-display text-body-lg font-semibold text-on-surface">
						{sansano.nombreSansano}
					</p>
					<p class="font-mono text-xs text-on-surface-variant">
						{formatearRut(sansano.rutSansano, sansano.digitoVerificador)} · Rol
						{sansano.rolSansano}
					</p>
					<p class="text-body-sm break-all text-on-surface-variant">
						{sansano.correoInstitucional}
					</p>
					<p class="font-mono text-sm text-on-surface-variant">
						{formatearTelefono(sansano.telefono)}
					</p>
					<div class="mt-2 flex flex-wrap items-center gap-2">
						<StatusBadge tone={toneCargo(sansano.nombreCargo)}>
							{sansano.nombreCargo}
						</StatusBadge>
						<StatusBadge tone={sansano.authUserId ? 'success' : 'warning'}>
							{sansano.authUserId ? 'Acceso activo' : 'Invitación pendiente'}
						</StatusBadge>
					</div>
					{#if !sansano.authUserId}
						<p class="mt-2 text-xs text-on-surface-variant/70">
							Aún no acepta el enlace de Supabase Auth: mientras su acceso esté pendiente no puede
							operar los paneles.
						</p>
					{/if}
				</div>

				<div class="rounded-base border border-glass-border p-4">
					<p class="font-mono text-[10px] tracking-wider text-on-surface-variant/70 uppercase">
						Historial resumido
					</p>
					{#if totalHistorial > 0}
						<ul class="mt-2 flex flex-col gap-1.5 text-body-md text-on-surface-variant">
							<li>
								<span class="font-mono font-semibold text-on-surface">{historial.solicitudes}</span>
								solicitud{historial.solicitudes === 1 ? '' : 'es'}
							</li>
							<li>
								<span class="font-mono font-semibold text-on-surface">{historial.prestamos}</span>
								préstamo{historial.prestamos === 1 ? '' : 's'}
							</li>
							<li>
								<span class="font-mono font-semibold text-on-surface">{historial.suspensiones}</span
								>
								suspensione{historial.suspensiones === 1 ? '' : 's'}
							</li>
						</ul>
						<p class="mt-2 text-xs text-on-surface-variant/70">
							Con historial no puede eliminarse el registro físico: se usa la baja por cargo.
						</p>
					{:else}
						<p class="mt-2 text-body-md text-on-surface-variant">
							Sin solicitudes, préstamos ni suspensiones registradas.
						</p>
					{/if}

					<div class="mt-3">
						{#if suspension}
							<StatusBadge tone="error">
								<Icon name="ban" class="h-3 w-3" strokeWidth={2} /> Suspendido
							</StatusBadge>
						{:else}
							<StatusBadge tone="success">Sin suspensiones activas</StatusBadge>
						{/if}
					</div>
				</div>
			</div>

			<div class="rounded-base border border-glass-border p-4">
				<p class="font-mono text-[10px] tracking-wider text-on-surface-variant/70 uppercase">
					Permisos efectivos
				</p>
				{#if permisos.length}
					<ul class="mt-2 flex flex-wrap gap-1.5">
						{#each permisos as permiso (permiso)}
							<li
								class="rounded-base border border-glass-border bg-surface-container-lowest px-2 py-1 font-mono text-xs text-on-surface-variant"
							>
								{permiso}
							</li>
						{/each}
					</ul>
				{:else}
					<p class="mt-2 text-body-md text-on-surface-variant">Este cargo no tiene permisos.</p>
				{/if}
			</div>

			{#if gestiona}
				<div class="flex flex-wrap items-center gap-2 border-t border-glass-border pt-4">
					<button type="button" onclick={() => ficha.pedirBaja()} class={claseBotonBaja}>
						<Icon name="user-plus" class="h-3.5 w-3.5" strokeWidth={2} />
						Dar de baja
					</button>
					<button
						type="button"
						onclick={() => ficha.pedirEliminacion()}
						class="inline-flex cursor-pointer items-center gap-2 rounded-base border border-error/50 bg-error/15 px-3 py-1.5 font-mono text-xs tracking-wider text-error uppercase transition hover:bg-error/25"
					>
						<Icon name="trash-2" class="h-3.5 w-3.5" strokeWidth={2} />
						Eliminar
					</button>
				</div>
			{/if}

			{#if ficha.errorGestion}
				<p
					class="text-body-sm flex items-start gap-2 rounded-base border border-error/40 bg-error/15 p-3 text-error"
					role="alert"
				>
					<Icon name="circle-alert" class="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.8} />
					<span>{ficha.errorGestion}</span>
				</p>
			{/if}
		</div>
	{/if}

	{#snippet footer()}
		{#if ficha.modo === 'ver'}
			<button type="button" onclick={onclose} class={claseBotonSecundario}>Cerrar</button>
			{#if gestiona}
				<button type="button" onclick={() => ficha.iniciarEdicion()} class={claseBotonPrimario}>
					<Icon name="pencil" class="h-4 w-4" strokeWidth={2} />
					Editar datos y cargo
				</button>
			{/if}
		{:else if ficha.modo === 'editar'}
			<button type="button" onclick={() => ficha.cancelarEdicion()} class={claseBotonSecundario}>
				Cancelar
			</button>
			<button
				type="submit"
				form="ficha-editar"
				disabled={ficha.enviando}
				class={claseBotonPrimario}
			>
				<Icon name="check" class="h-4 w-4" strokeWidth={2} />
				{ficha.enviando ? 'Guardando…' : 'Guardar cambios'}
			</button>
		{:else}
			<button
				type="button"
				onclick={() => ficha.cancelarConfirmacion()}
				class={claseBotonSecundario}
			>
				Cancelar
			</button>
			<button
				type="submit"
				form="ficha-gestion"
				disabled={ficha.enviando}
				class={claseBotonPeligro}
			>
				<Icon name="check" class="h-4 w-4" strokeWidth={2} />
				{ficha.enviando ? 'Procesando…' : 'Confirmar'}
			</button>
		{/if}
	{/snippet}
</Modal>
