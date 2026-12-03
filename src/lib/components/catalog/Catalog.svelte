<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import { flags } from '$lib/flags';
	import CatalogFilters from './CatalogFilters.svelte';
	import GameCard from './GameCard.svelte';
	import SolicitudModal from './SolicitudModal.svelte';
	import type { CatalogPage } from '$lib/schemas';
	import { Catalogo } from '$lib/stores/catalogo.svelte';

	interface Props {
		paginaInicial: CatalogPage;
		errorInicial: string | null;
	}

	let { paginaInicial, errorInicial }: Props = $props();

	const catalogo = new Catalogo(untrack(() => ({ pagina: paginaInicial, error: errorInicial })));

	onDestroy(() => catalogo.destruir());
</script>

<section
	id="catalogo"
	class="flex scroll-mt-16 flex-col items-center gap-8 glass-border px-6 py-24"
>
	<div class="flex w-full max-w-6xl flex-col gap-8">
		<div class="flex gap-4 sm:flex-row sm:items-end sm:justify-between">
			<div class="flex flex-col gap-2">
				<h2 class="font-display text-headline-lg font-semibold text-on-surface">Catálogo</h2>

				<p class="max-w-xl text-body-md text-on-surface-variant">
					Préstamo gratuito entre estudiantes. Cada caja viene completa, con sus instrucciones y
					piezas.
				</p>
			</div>

			<img
				src="/rolo/rolo_cargando_cajas_fix.webp"
				alt="Rolo cargando cajas de juegos del catálogo"
				class="w-28 shrink-0 self-start drop-shadow-lg sm:w-32 lg:w-36"
				loading="lazy"
				width="200"
				height="200"
			/>
		</div>
	</div>

	<CatalogFilters
		cargando={catalogo.cargando}
		onCambiar={(filtros) => catalogo.programarConsulta(filtros)}
	/>

	{#if catalogo.error}
		<div
			class="w-full max-w-6xl rounded-base border border-error/40 bg-error-container/20 p-4"
			role="alert"
		>
			<h3 class="font-semibold text-error">No fue posible cargar el catálogo</h3>
			<p class="mt-1 text-body-md text-on-surface-variant">
				{catalogo.error} Intenta nuevamente dentro de unos momentos.
			</p>
		</div>
	{/if}

	{#if !catalogo.error && catalogo.pagina.juegos.length === 0}
		<p class="w-full max-w-6xl text-body-md text-on-surface-variant">
			No hay juegos que coincidan con tu búsqueda.
		</p>
	{:else if catalogo.pagina.juegos.length > 0}
		<p
			class="w-full max-w-6xl font-mono text-label-md tracking-wider text-on-surface-variant uppercase"
		>
			Mostrando {catalogo.pagina.juegos.length} de {catalogo.pagina.total} juegos
		</p>

		<div
			class="grid w-full max-w-6xl grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5"
		>
			{#each catalogo.pagina.juegos as juego (juego.idJuego)}
				<GameCard
					{juego}
					onPedir={flags.formulario ? (elegido) => catalogo.abrirSolicitud(elegido) : undefined}
				/>
			{/each}
		</div>
	{/if}

	{#if catalogo.pagina.hayMas && !catalogo.error}
		<button
			type="button"
			onclick={() => catalogo.cargarMas()}
			disabled={catalogo.cargando || catalogo.filtrosActuales === null}
			class="cursor-pointer rounded-base border border-primary/50 bg-primary/10 px-6 py-2 font-semibold text-primary transition hover:bg-primary/20 hover:ice-glow disabled:cursor-not-allowed disabled:opacity-60"
		>
			{catalogo.cargando ? 'Cargando…' : `Cargar más (${catalogo.juegosRestantes} restantes)`}
		</button>
	{/if}
</section>

{#if catalogo.juegoSeleccionado}
	<SolicitudModal juego={catalogo.juegoSeleccionado} onclose={() => catalogo.cerrarSolicitud()} />
{/if}
