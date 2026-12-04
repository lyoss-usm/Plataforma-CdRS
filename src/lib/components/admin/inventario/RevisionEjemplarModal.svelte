<script lang="ts">
	import Icon from '$lib/components/Icon.svelte';
	import Modal from '$lib/components/admin/primitives/Modal.svelte';
	import FormField from '$lib/components/admin/primitives/FormField.svelte';
	import { notificaciones } from '$lib/stores/notificaciones.svelte';
	import { RevisionPendiente, usarInventario } from '$lib/stores/inventario.svelte';
	import type { Ejemplar, Juego } from '$lib/schemas';

	interface Props {
		juego: Juego;
		pendientes: Ejemplar[];
		onclose: () => void;
	}

	let { juego, pendientes, onclose }: Props = $props();

	// svelte-ignore state_referenced_locally
	const revision = new RevisionPendiente(usarInventario(), pendientes);
	const total = $derived(revision.revisadas + revision.pendientes.length);

	const claseBotonPrincipal =
		'inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-base border border-primary/50 bg-primary/10 px-6 py-3 font-semibold text-primary transition hover:bg-primary/20 hover:ice-glow disabled:cursor-not-allowed disabled:opacity-40';
	const claseBotonSecundario =
		'inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-base border border-glass-border px-6 py-3 font-semibold text-on-surface transition hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-40';

	// Al revisar la última copia, se avisa y se cierra.
	$effect(() => {
		if (revision.actual === null && revision.revisadas > 0) {
			notificaciones.mostrar(
				'success',
				'Revisión registrada',
				revision.revisadas === 1
					? `${juego.nombreJuego} quedó disponible.`
					: `Las ${revision.revisadas} copias de ${juego.nombreJuego} quedaron disponibles.`
			);
			onclose();
		}
	});
</script>

<Modal title="Revisar devolución" size="sm" sinGuardar={revision.faltantes.trim() !== ''} {onclose}>
	{#snippet header()}
		<p class="-mt-3 mb-4 text-body-md text-on-surface-variant">
			{juego.nombreJuego}
			{#if revision.actual}
				· <span class="font-mono">{revision.actual.idEjemplar}</span>
			{/if}
			{#if total > 1}
				<span class="block font-mono text-xs">
					Copia {revision.revisadas + 1} de {total}
				</span>
			{/if}
		</p>
	{/snippet}

	<fieldset class="flex flex-col gap-2" disabled={revision.enviando}>
		{#if revision.indicandoFaltantes}
			<FormField
				label="¿Qué falta?"
				htmlFor="revision-faltantes"
				hint="Queda anotado en la copia para la próxima revisión."
				error={revision.errorFaltantes}
			>
				<textarea
					id="revision-faltantes"
					bind:value={revision.faltantes}
					oninput={() => (revision.errorFaltantes = null)}
					rows="2"
					placeholder="p. ej. faltan 2 dados y una carta"
					aria-invalid={revision.errorFaltantes !== null}
					aria-describedby={revision.errorFaltantes ? 'revision-faltantes-error' : undefined}
					class="w-full rounded-base border border-glass-border bg-surface-container-lowest px-3 py-2.5 text-body-md text-on-surface transition outline-none placeholder:text-on-surface-variant/60 focus:border-primary/50"
				></textarea>
			</FormField>

			<button type="button" onclick={() => revision.guardarFaltantes()} class={claseBotonPrincipal}>
				<Icon name="check" class="h-4 w-4" strokeWidth={2} />
				Guardar con piezas faltantes
			</button>
			<button
				type="button"
				onclick={() => revision.volver()}
				class="cursor-pointer px-6 py-2 text-body-md text-on-surface-variant transition hover:text-on-surface"
			>
				Volver
			</button>
		{:else}
			<legend class="mb-1 font-display text-body-lg font-semibold text-on-surface">
				¿Está completo?
			</legend>
			<p class="text-body-sm -mt-1 mb-1 text-on-surface-variant">
				Cuenta las piezas antes de guardarlo.
			</p>
			<button type="button" onclick={() => revision.marcarCompleto()} class={claseBotonPrincipal}>
				<Icon
					name={revision.enviando ? 'loader-circle' : 'check'}
					class="h-4 w-4 {revision.enviando ? 'animate-spin' : ''}"
					strokeWidth={2}
				/>
				Sí, dejar disponible
			</button>
			<button
				type="button"
				onclick={() => revision.indicarFaltantes()}
				class={claseBotonSecundario}
			>
				<Icon name="circle-alert" class="h-4 w-4" strokeWidth={1.8} />
				Faltan piezas
			</button>
		{/if}

		{#if revision.error}
			<p
				class="text-body-sm mt-1 rounded-base border border-error/40 bg-error/15 p-2.5 text-error"
				role="alert"
			>
				{revision.error}
			</p>
		{/if}
	</fieldset>
</Modal>
