<script lang="ts">
	import Icon from '$lib/components/Icon.svelte';
	import Modal from '$lib/components/admin/primitives/Modal.svelte';
	import Dropdown from '$lib/components/admin/primitives/Dropdown.svelte';
	import FormField from '$lib/components/admin/primitives/FormField.svelte';
	import IdentificadorInput from '$lib/components/forms/IdentificadorInput.svelte';
	import TelefonoInput from '$lib/components/forms/TelefonoInput.svelte';
	import { LARGO_ROL, LARGO_RUT } from '$lib/schemas';
	import { InvitacionStaff } from '$lib/stores/miembros.svelte';

	interface Props {
		cargos: { idCargo: number; nombreCargo: string }[];
		onclose: () => void;
	}

	let { cargos, onclose }: Props = $props();

	const invitacion = new InvitacionStaff();

	const itemsCargo = $derived(
		cargos.map((c) => ({ value: String(c.idCargo), label: c.nombreCargo }))
	);

	const claseInput =
		'w-full rounded-base border bg-surface-container-lowest px-4 py-2.5 text-body-md text-on-surface transition outline-none placeholder:text-on-surface-variant/70 focus:border-primary/50';
	const claseInputValido = `${claseInput} border-glass-border`;
	const claseInputInvalido = `${claseInput} border-error`;
	const claseBotonSecundario =
		'cursor-pointer rounded-base border border-glass-border px-4 py-2 text-on-surface-variant transition hover:bg-white/5 hover:text-on-surface';
	const claseBotonPrimario =
		'inline-flex cursor-pointer items-center gap-2 rounded-base border border-primary/50 bg-primary/10 px-4 py-2 font-semibold text-primary transition hover:bg-primary/20 hover:ice-glow disabled:cursor-not-allowed disabled:opacity-40';

	async function invitar(evento: SubmitEvent) {
		evento.preventDefault();
		if (await invitacion.invitar()) onclose();
	}
</script>

<Modal title="Invitar staff" size="lg" sinGuardar={invitacion.conDatos} {onclose}>
	<form onsubmit={invitar} class="flex flex-col gap-4" novalidate>
		<p class="text-body-md text-on-surface-variant">
			Se envía un enlace de acceso de Supabase Auth al correo institucional y se asigna el cargo
			inicial. Mientras el invitado no lo acepte, su acceso queda «Pendiente».
		</p>

		<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
			<FormField
				label="Correo institucional"
				htmlFor="invite-correo"
				error={invitacion.errores.correo}
			>
				<input
					id="invite-correo"
					name="correoInstitucional"
					type="email"
					bind:value={invitacion.correo}
					onblur={() => invitacion.marcarTocado('correo')}
					placeholder="correo@usm.cl"
					aria-invalid={invitacion.errores.correo !== null}
					aria-describedby={invitacion.errores.correo ? 'invite-correo-error' : undefined}
					class={invitacion.errores.correo ? claseInputInvalido : claseInputValido}
				/>
			</FormField>

			<FormField label="Cargo inicial" htmlFor="invite-cargo" error={invitacion.errores.cargo}>
				<div class="[&>div]:w-full">
					<Dropdown
						items={itemsCargo}
						value={invitacion.cargoSeleccion}
						onchange={(valor) => invitacion.elegirCargo(valor)}
						placeholder="Seleccionar cargo"
					/>
				</div>
			</FormField>
		</div>

		<fieldset class="rounded-base border border-glass-border p-4">
			<legend
				class="px-1 font-mono text-[10px] tracking-wider text-on-surface-variant/70 uppercase"
			>
				Ficha básica del sansano
			</legend>
			<p class="text-body-sm mb-3 text-on-surface-variant">
				Solo se usa si el correo no corresponde a un sansano existente; si ya existe, se le asigna
				el cargo directamente. Si completas algún campo, completa todos.
			</p>

			<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
				<FormField label="Nombre" htmlFor="invite-nombre" error={invitacion.errores.nombre}>
					<input
						id="invite-nombre"
						name="nombreSansano"
						type="text"
						bind:value={invitacion.nombre}
						onblur={() => invitacion.marcarTocado('nombre')}
						placeholder="Nombre completo"
						aria-invalid={invitacion.errores.nombre !== null}
						aria-describedby={invitacion.errores.nombre ? 'invite-nombre-error' : undefined}
						class={invitacion.errores.nombre ? claseInputInvalido : claseInputValido}
					/>
				</FormField>

				<FormField label="RUT" htmlFor="invite-rut" error={invitacion.errores.rut}>
					<IdentificadorInput
						id="invite-rut"
						name="rut"
						bind:value={invitacion.rut}
						largoMaximo={LARGO_RUT}
						onblur={() => invitacion.marcarTocado('rut')}
						placeholder="12345678-9"
						aria-invalid={invitacion.errores.rut !== null}
						aria-describedby={invitacion.errores.rut ? 'invite-rut-error' : undefined}
						class={invitacion.errores.rut ? claseInputInvalido : claseInputValido}
					/>
				</FormField>

				<FormField label="ROL USM" htmlFor="invite-rol" error={invitacion.errores.rol}>
					<IdentificadorInput
						id="invite-rol"
						name="rolSansano"
						bind:value={invitacion.rol}
						largoMaximo={LARGO_ROL}
						onblur={() => invitacion.marcarTocado('rol')}
						placeholder="202012345-4"
						aria-invalid={invitacion.errores.rol !== null}
						aria-describedby={invitacion.errores.rol ? 'invite-rol-error' : undefined}
						class={invitacion.errores.rol ? claseInputInvalido : claseInputValido}
					/>
				</FormField>

				<FormField label="Teléfono" htmlFor="invite-telefono" error={invitacion.errores.telefono}>
					<TelefonoInput
						id="invite-telefono"
						bind:value={invitacion.telefono}
						inputClass={invitacion.errores.telefono ? claseInputInvalido : claseInputValido}
						onblur={() => invitacion.marcarTocado('telefono')}
						invalid={invitacion.errores.telefono !== null}
						describedby={invitacion.errores.telefono ? 'invite-telefono-error' : undefined}
					/>
				</FormField>
			</div>
		</fieldset>

		{#if invitacion.error}
			<p
				class="text-body-sm flex items-start gap-2 rounded-base border border-error/40 bg-error/15 p-3 text-error"
				role="alert"
			>
				<Icon name="circle-alert" class="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.8} />
				<span>{invitacion.error}</span>
			</p>
		{/if}

		<div class="mt-2 flex flex-wrap items-center justify-end gap-3">
			<button type="button" onclick={onclose} class={claseBotonSecundario}>Cancelar</button>
			<button
				type="submit"
				disabled={invitacion.enviando}
				aria-busy={invitacion.enviando}
				class={claseBotonPrimario}
			>
				<Icon name="user-plus" class="h-4 w-4" strokeWidth={2} />
				{invitacion.enviando ? 'Enviando…' : 'Enviar invitación'}
			</button>
		</div>
	</form>
</Modal>
