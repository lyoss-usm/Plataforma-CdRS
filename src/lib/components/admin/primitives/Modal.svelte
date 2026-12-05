<script lang="ts">
	import type { Snippet } from 'svelte';
	import Icon from '$lib/components/Icon.svelte';

	interface Props {
		title: string;
		size?: 'sm' | 'md' | 'lg';
		/** Hay datos escritos sin guardar: cerrar (fondo, Escape o X) pide confirmación. */
		sinGuardar?: boolean;
		onclose: () => void;
		header?: Snippet;
		footer?: Snippet;
		children: Snippet;
	}

	let {
		title,
		size = 'md',
		sinGuardar = false,
		onclose,
		header,
		footer,
		children
	}: Props = $props();

	let confirmandoCierre = $state(false);
	let contenido = $state<HTMLElement>();
	/** Dónde estaba el foco al pedir confirmación, para devolverlo al seguir editando. */
	let focoPrevio: HTMLElement | null = null;

	// Con datos sin guardar solo «Descartar y cerrar» cierra: repetir el clic no los descarta.
	function intentarCerrar() {
		if (!sinGuardar) {
			onclose();
			return;
		}

		if (!confirmandoCierre) {
			const activo = document.activeElement;
			focoPrevio = activo instanceof HTMLElement && contenido?.contains(activo) ? activo : null;
			confirmandoCierre = true;
		}
	}

	function seguirEditando() {
		confirmandoCierre = false;
		(focoPrevio?.isConnected ? focoPrevio : contenido)?.focus();
		focoPrevio = null;
	}

	function enfocarModal(nodo: HTMLElement) {
		nodo.focus();
	}

	// En el celular los formularios (md, lg) ocupan la pantalla completa; las confirmaciones (sm) no.
	const sizeClasses: Record<'sm' | 'md' | 'lg', string> = {
		sm: 'max-w-sm rounded-base max-h-[90vh]',
		md: 'h-dvh max-h-dvh sm:h-auto sm:max-h-[90vh] sm:max-w-lg sm:rounded-base',
		lg: 'h-dvh max-h-dvh sm:h-auto sm:max-h-[90vh] sm:max-w-2xl sm:rounded-base'
	};
</script>

<svelte:window
	onkeydown={(e) => {
		if (e.key !== 'Escape') return;
		if (confirmandoCierre) seguirEditando();
		else intentarCerrar();
	}}
/>

<div
	class="fixed inset-0 z-50 flex items-center justify-center {size === 'sm' ? 'p-4' : 'sm:p-4'}"
	role="dialog"
	aria-modal="true"
	aria-labelledby="modal-titulo"
>
	<button
		type="button"
		class="absolute inset-0 cursor-pointer bg-black/60 backdrop-blur-sm"
		aria-label="Cerrar"
		onclick={intentarCerrar}
	></button>

	<div
		class="relative w-full overflow-y-auto surface-level-3 p-6 {sizeClasses[size]}"
		tabindex="-1"
		bind:this={contenido}
		use:enfocarModal
	>
		<div class="mb-5 flex items-start justify-between gap-4">
			<h2 id="modal-titulo" class="font-display text-headline-md font-semibold text-on-surface">
				{title}
			</h2>
			<button
				type="button"
				onclick={intentarCerrar}
				aria-label="Cerrar"
				class="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-base border border-glass-border bg-black/30 text-on-surface-variant transition hover:bg-black/50 hover:text-on-surface"
			>
				<Icon name="x" class="h-5 w-5" strokeWidth={1.8} />
			</button>
		</div>

		{#if confirmandoCierre}
			<div
				class="mb-5 rounded-base border border-tertiary/50 bg-tertiary/10 p-3"
				role="alertdialog"
				aria-labelledby="modal-descartar"
			>
				<p id="modal-descartar" class="text-body-md text-on-surface">
					Tienes datos escritos sin guardar. ¿Quieres descartarlos?
				</p>
				<div class="mt-3 flex flex-wrap gap-2">
					<button
						type="button"
						onclick={seguirEditando}
						use:enfocarModal
						class="inline-flex cursor-pointer items-center gap-2 rounded-base border border-primary/50 bg-primary/10 px-4 py-2 font-semibold text-primary transition hover:bg-primary/20"
					>
						Seguir editando
					</button>
					<button
						type="button"
						onclick={onclose}
						class="cursor-pointer rounded-base border border-glass-border px-4 py-2 text-on-surface-variant transition hover:bg-white/5 hover:text-on-surface"
					>
						Descartar y cerrar
					</button>
				</div>
			</div>
		{/if}

		{@render header?.()}
		{@render children()}

		{#if footer}
			<div class="mt-6 flex flex-wrap items-center justify-end gap-3">{@render footer()}</div>
		{/if}
	</div>
</div>
