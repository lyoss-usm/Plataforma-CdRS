<script lang="ts">
	import Icon from '$lib/components/Icon.svelte';
	import FormField from '../primitives/FormField.svelte';
	import Dropdown from '../primitives/Dropdown.svelte';
	import StatusBadge from '../primitives/StatusBadge.svelte';
	import FichaJuego from './FichaJuego.svelte';
	import AltaSansanoModal from './AltaSansanoModal.svelte';
	import IdentificadorInput from '$lib/components/forms/IdentificadorInput.svelte';
	import { LARGO_RUT, type Documento, type EstadoEjemplar } from '$lib/schemas';
	import { formatearRut } from '$lib/data/junta.svelte';
	import { tonoEstadoEjemplar } from '$lib/data/estados';
	import type { Ejemplar, Juego } from '$lib/schemas';
	import { Cajero, revisarConInventario } from '$lib/stores/cajero.svelte';
	import { adminSession } from '$lib/stores/adminSession.svelte';
	import { escaner } from '$lib/stores/escaner.svelte';
	import { simulacion } from '$lib/stores/simulacion.svelte';

	const documentos: { value: Documento; label: string }[] = [
		{ value: 'Carnet', label: 'Carnet' },
		{ value: 'TNE', label: 'TNE' },
		{ value: 'TUI', label: 'TUI' },
		{ value: 'Otro', label: 'Otro' }
	];

	// Revisar pide `inventario:editar`; sin él (Junior) la revisión se simula (maqueta UX).
	const revisionReal = adminSession.puede('inventario:editar');
	let { inventario }: { inventario: { juegos: Juego[]; ejemplares: Ejemplar[] } | null } = $props();

	// svelte-ignore state_referenced_locally
	const cajero = new Cajero({
		revisar: revisionReal ? revisarConInventario : simulacion.revisarEjemplar,
		revisionSimulada: !revisionReal,
		inventario
	});

	// Código escaneado con el botón global «Escanear» (barra inferior o Inicio).
	$effect(() => {
		if (escaner.pendiente === null) return;
		const id = escaner.tomar();
		if (id) cajero.alEscaneado(id);
	});

	// Por qué no se puede hacer nada con el juego (modo `bloqueado`), dicho para el mesón.
	const motivoBloqueo: Partial<Record<EstadoEjemplar, string>> = {
		'Para revisar':
			'Este juego volvió de un préstamo y falta revisarlo antes de prestarlo. Cuenta sus piezas.',
		Perdido:
			'Este juego está marcado como perdido. Si apareció, avisa a un Senior para que lo actualice en Inventario.',
		'Con su dueño':
			'Este juego es externo y está con su dueño. No se presta hasta que vuelva al club.',
		Prestado:
			'Figura como prestado, pero no se encontró su préstamo activo. Avisa a un Senior para que lo revise.'
	};

	function fechaCorta(iso: string): string {
		return new Date(iso).toLocaleDateString('es-CL', { day: '2-digit', month: 'short' });
	}
</script>

{#snippet miniatura(juego: Juego)}
	<span
		class="flex h-12 w-10 shrink-0 items-center justify-center overflow-hidden rounded-base bg-surface-container-lowest"
		aria-hidden="true"
	>
		{#if juego.pathImagen}
			<img src={juego.pathImagen} alt="" class="h-full w-full object-cover" />
		{:else}
			<Icon name="box" class="h-4 w-4 text-on-surface-variant" />
		{/if}
	</span>
{/snippet}

{#snippet errorAccion()}
	{#if cajero.errorIniciar}
		<p
			class="text-body-sm mt-3 rounded-base border border-error/40 bg-error/15 p-2.5 text-error"
			role="alert"
		>
			{cajero.errorIniciar}
		</p>
	{/if}
{/snippet}

<!-- «¿Está completo?» (wiki § 1.4): al recibir una devolución o al revisar uno «Para revisar». -->
{#snippet preguntaCompletitud(conRevisarDespues: boolean)}
	<fieldset class="mt-4 flex flex-col gap-2" disabled={cajero.enviando}>
		{#if cajero.revision === 'faltantes'}
			<FormField
				label="¿Qué falta?"
				htmlFor="cajero-faltantes"
				hint="Queda anotado en el juego para la próxima revisión."
				error={cajero.errorFaltantes}
			>
				<textarea
					id="cajero-faltantes"
					bind:value={cajero.faltantes}
					oninput={() => (cajero.errorFaltantes = null)}
					rows="2"
					placeholder="p. ej. faltan 2 dados y una carta"
					aria-invalid={cajero.errorFaltantes !== null}
					aria-describedby={cajero.errorFaltantes ? 'cajero-faltantes-error' : undefined}
					class="w-full rounded-base border border-glass-border bg-surface-container-lowest px-3 py-2.5 text-body-md text-on-surface transition outline-none placeholder:text-on-surface-variant/60 focus:border-primary/50"
				></textarea>
			</FormField>

			<button
				type="button"
				onclick={() => cajero.guardarFaltantes()}
				class="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-base border border-primary/50 bg-primary/10 px-6 py-3 font-semibold text-primary transition hover:bg-primary/20 hover:ice-glow disabled:cursor-not-allowed disabled:opacity-40"
			>
				<Icon
					name={cajero.enviando ? 'loader-circle' : 'check'}
					class="h-4 w-4 {cajero.enviando ? 'animate-spin' : ''}"
					strokeWidth={2}
				/>
				Guardar con piezas faltantes
			</button>
			<button
				type="button"
				onclick={() => cajero.preguntarCompletitud()}
				class="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-base px-6 py-2 text-body-md text-on-surface-variant transition hover:text-on-surface"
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

			<button
				type="button"
				onclick={() => cajero.marcarCompleto()}
				class="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-base border border-primary/50 bg-primary/10 px-6 py-3 font-semibold text-primary transition hover:bg-primary/20 hover:ice-glow disabled:cursor-not-allowed disabled:opacity-40"
			>
				<Icon
					name={cajero.enviando ? 'loader-circle' : 'check'}
					class="h-4 w-4 {cajero.enviando ? 'animate-spin' : ''}"
					strokeWidth={2}
				/>
				Sí, dejar disponible
			</button>
			<button
				type="button"
				onclick={() => cajero.indicarFaltantes()}
				class="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-base border border-glass-border px-6 py-3 font-semibold text-on-surface transition hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-40"
			>
				<Icon name="circle-alert" class="h-4 w-4" strokeWidth={1.8} />
				Faltan piezas
			</button>
			{#if conRevisarDespues}
				<button
					type="button"
					onclick={() => cajero.revisarDespues()}
					class="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-base px-6 py-2 text-body-md text-on-surface-variant underline-offset-4 transition hover:text-on-surface hover:underline disabled:cursor-not-allowed disabled:opacity-40"
				>
					Revisar después
				</button>
			{/if}
		{/if}
	</fieldset>
{/snippet}

<div class="mx-auto flex w-full max-w-5xl flex-col gap-4">
	<section class="rounded-base border border-glass-border surface-level-1 p-4 sm:p-5">
		<div class="mb-3 flex items-center gap-2">
			<span
				class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/15 font-mono text-xs font-semibold text-primary"
				aria-hidden="true"
			>
				1
			</span>
			<h2 class="font-display text-body-lg font-semibold text-on-surface">Juego</h2>
		</div>

		{#if cajero.ficha}
			<div class="relative">
				<FichaJuego ficha={cajero.ficha} />

				<button
					type="button"
					onclick={() => cajero.limpiarFicha()}
					aria-label="Quitar juego seleccionado"
					class="absolute top-2 right-2 flex h-8 w-8 cursor-pointer items-center justify-center rounded-base border border-glass-border bg-black/30 text-on-surface-variant transition hover:bg-black/50 hover:text-on-surface"
				>
					<Icon name="x" class="h-4 w-4" strokeWidth={1.8} />
				</button>
			</div>

			{#if cajero.modo === 'devolver' && cajero.prestamoFicha}
				{@const activo = cajero.prestamoFicha}
				<div class="mt-3 rounded-base border border-primary/40 bg-primary/10 p-3">
					<p class="text-body-md text-on-surface">
						Prestado a <span class="font-semibold">{activo.sansano.nombreSansano}</span>
						<span class="font-mono text-xs text-on-surface-variant">
							({formatearRut(activo.sansano.rutSansano, activo.sansano.digitoVerificador)})
						</span>
					</p>
					<p class="text-label-md text-on-surface-variant">
						Desde el {fechaCorta(activo.prestamo.fechaRetiro)} · dejó {activo.prestamo
							.tipoDocumento === 'Otro'
							? 'otro documento'
							: activo.prestamo.tipoDocumento}
					</p>
				</div>

				{@render errorAccion()}

				{#if cajero.revision}
					{@render preguntaCompletitud(true)}
				{:else}
					<button
						type="button"
						onclick={() => cajero.preguntarCompletitud()}
						class="mt-4 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-base border border-primary/50 bg-primary/10 px-6 py-3 font-semibold text-primary transition hover:bg-primary/20 hover:ice-glow"
					>
						<Icon name="arrow-left-right" class="h-4 w-4" strokeWidth={2} />
						Registrar devolución
					</button>
				{/if}
			{:else if cajero.modo === 'bloqueado'}
				<div
					class="text-body-sm mt-3 flex items-start gap-2 rounded-base border border-tertiary/40 bg-tertiary/10 p-3 text-tertiary"
					role="status"
				>
					<Icon name="circle-alert" class="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.8} />
					<p>
						{motivoBloqueo[cajero.ficha.ejemplar.estadoEjemplar] ??
							`Este juego está «${cajero.ficha.ejemplar.estadoEjemplar}» y no se puede prestar.`}
					</p>
				</div>

				{#if cajero.otrasCopias.length > 0}
					<div class="mt-3">
						<p class="text-body-sm text-on-surface-variant">
							{cajero.otrasCopias.length === 1
								? 'Hay otra copia disponible de este juego:'
								: 'Hay otras copias disponibles de este juego:'}
						</p>
						<div class="mt-1.5 flex flex-col gap-1">
							{#each cajero.otrasCopias as copia (copia.idEjemplar)}
								<button
									type="button"
									onclick={() => cajero.elegir(copia.idEjemplar)}
									class="flex w-full cursor-pointer items-center justify-between gap-2 rounded-base border border-primary/40 px-3 py-2 text-left text-primary transition hover:bg-primary/10"
								>
									<span>Prestar <span class="font-mono">{copia.idEjemplar}</span></span>
									<StatusBadge tone={tonoEstadoEjemplar[copia.estadoEjemplar]}>
										{copia.estadoEjemplar}
									</StatusBadge>
								</button>
							{/each}
						</div>
					</div>
				{/if}

				{#if cajero.revisable}
					{@render errorAccion()}
					{@render preguntaCompletitud(false)}
				{/if}
			{/if}
		{:else}
			<FormField
				label={cajero.porNombre ? 'Nombre o código del juego' : 'Código del juego'}
				htmlFor="cajero-busqueda"
				hint={cajero.porNombre
					? 'Escribe parte del nombre para ver sus copias, o el código impreso bajo el QR.'
					: 'Ahora no se puede buscar por nombre: usa el código impreso bajo el QR.'}
				error={cajero.errorBusqueda}
			>
				<div class="flex gap-2">
					<input
						id="cajero-busqueda"
						type="text"
						bind:value={cajero.busqueda}
						oninput={() => {
							cajero.errorBusqueda = null;
						}}
						onkeydown={(e) => {
							if (e.key === 'Enter') cajero.buscar();
						}}
						placeholder={cajero.porNombre ? 'p. ej. Catan o CAT-001' : 'p. ej. CAT-001'}
						enterkeyhint="search"
						autocomplete="off"
						spellcheck="false"
						aria-invalid={cajero.errorBusqueda !== null}
						aria-describedby={cajero.errorBusqueda ? 'cajero-busqueda-error' : undefined}
						aria-controls="cajero-coincidencias"
						class="w-full rounded-base border border-glass-border bg-surface-container-lowest px-3 py-2.5 text-body-md text-on-surface transition outline-none placeholder:text-on-surface-variant/60 focus:border-primary/50"
					/>

					<button
						type="button"
						onclick={() => cajero.buscar()}
						disabled={cajero.buscandoFicha}
						aria-label="Buscar juego"
						class="flex w-12 shrink-0 cursor-pointer items-center justify-center self-stretch rounded-base border border-primary/50 bg-primary/10 text-primary transition hover:bg-primary/20 hover:ice-glow disabled:cursor-not-allowed disabled:opacity-40"
					>
						<Icon
							name={cajero.buscandoFicha ? 'loader-circle' : 'search'}
							class="h-5 w-5 {cajero.buscandoFicha ? 'animate-spin' : ''}"
							strokeWidth={1.8}
						/>
					</button>
				</div>
			</FormField>

			<div id="cajero-coincidencias" aria-live="polite">
				{#if cajero.coincidencias.length > 0}
					<ul class="mt-3 flex flex-col gap-2" aria-label="Juegos que coinciden">
						{#each cajero.coincidencias as { juego, ejemplares } (juego.idJuego)}
							<li class="rounded-base surface-level-2 border border-glass-border p-2">
								{#if ejemplares.length === 1}
									{@const copia = ejemplares[0]}
									<button
										type="button"
										onclick={() => cajero.elegir(copia.idEjemplar)}
										class="flex w-full cursor-pointer items-center gap-3 rounded-base p-1 text-left transition hover:bg-white/5"
									>
										{@render miniatura(juego)}
										<span class="flex min-w-0 flex-1 flex-col">
											<span class="truncate font-semibold text-on-surface">{juego.nombreJuego}</span
											>
											<span class="font-mono text-xs text-on-surface-variant"
												>{copia.idEjemplar}</span
											>
										</span>
										<StatusBadge tone={tonoEstadoEjemplar[copia.estadoEjemplar]}>
											{copia.estadoEjemplar}
										</StatusBadge>
									</button>
								{:else}
									<div class="flex items-center gap-3 p-1">
										{@render miniatura(juego)}
										<span class="flex min-w-0 flex-col">
											<span class="truncate font-semibold text-on-surface">{juego.nombreJuego}</span
											>
											<span class="text-label-md text-on-surface-variant">
												{ejemplares.length} copias · elige cuál
											</span>
										</span>
									</div>
									<div class="mt-1 flex flex-col gap-1">
										{#each ejemplares as copia (copia.idEjemplar)}
											<button
												type="button"
												onclick={() => cajero.elegir(copia.idEjemplar)}
												class="flex w-full cursor-pointer items-center justify-between gap-2 rounded-base border border-glass-border px-3 py-2 text-left transition hover:bg-white/5"
											>
												<span class="font-mono text-body-md text-on-surface"
													>{copia.idEjemplar}</span
												>
												<StatusBadge tone={tonoEstadoEjemplar[copia.estadoEjemplar]}>
													{copia.estadoEjemplar}
												</StatusBadge>
											</button>
										{/each}
									</div>
								{/if}
							</li>
						{/each}
					</ul>
				{/if}
			</div>

			<button
				type="button"
				onclick={() => escaner.abrir()}
				class="mt-3 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-base border border-primary/50 bg-primary/10 px-6 py-3 font-semibold text-primary transition hover:bg-primary/20 hover:ice-glow"
			>
				<Icon name="scan-line" class="h-5 w-5" strokeWidth={1.8} />
				Escanear QR
			</button>
		{/if}
	</section>

	{#if cajero.modo === 'vacio' || cajero.modo === 'prestar'}
		<section class="rounded-base border border-glass-border surface-level-1 p-4 sm:p-5">
			<div class="mb-3 flex items-center gap-2">
				<span
					class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/15 font-mono text-xs font-semibold text-primary"
					aria-hidden="true"
				>
					2
				</span>
				<h2 class="font-display text-body-lg font-semibold text-on-surface">Solicitante</h2>
			</div>

			{#if cajero.sansano}
				<div class="relative rounded-base border border-glass-border surface-level-1 p-3">
					<div class="flex flex-wrap items-center justify-between gap-2 pr-10 md:pr-0">
						<div class="min-w-0">
							<p class="font-display text-body-lg font-semibold text-on-surface">
								{cajero.sansano.nombreSansano}
							</p>
							<p class="font-mono text-xs text-on-surface-variant">
								{formatearRut(cajero.sansano.rutSansano, cajero.sansano.digitoVerificador)} · Rol
								{cajero.sansano.rolSansano}
							</p>
							<p class="text-body-sm text-on-surface-variant">
								{cajero.sansano.correoInstitucional}
							</p>
						</div>
						<div class="flex items-center gap-2">
							{#if cajero.suspension}
								<StatusBadge tone="error">
									<Icon name="ban" class="h-3 w-3" strokeWidth={2} /> Suspendido
								</StatusBadge>
							{:else}
								<StatusBadge tone="success">Sin suspensiones</StatusBadge>
							{/if}
							<button
								type="button"
								onclick={() => cajero.limpiarSolicitante()}
								aria-label="Cambiar de solicitante"
								class="absolute top-2 right-2 z-10 flex h-9 w-9 cursor-pointer items-center justify-center rounded-base border border-glass-border bg-surface-container-lowest text-on-surface-variant transition hover:bg-white/5 hover:text-on-surface md:relative md:top-auto md:right-auto md:z-auto"
							>
								<Icon name="x" class="h-4 w-4" strokeWidth={1.8} />
							</button>
						</div>
					</div>
				</div>

				{#if cajero.prestamoPersona}
					{@const activo = cajero.prestamoPersona}
					<div
						class="mt-2.5 rounded-base border border-glass-border bg-black/20 p-2.5 text-on-surface-variant"
					>
						<p class="text-body-sm flex items-start gap-2">
							<Icon name="book-open" class="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.8} />
							<span class="min-w-0">
								Ya tiene prestado <span class="font-semibold">{activo.juego.nombreJuego}</span>
								<span class="font-mono text-xs">({activo.ejemplar.idEjemplar})</span>
								desde el {fechaCorta(activo.prestamo.fechaRetiro)}. Puede llevar otro igual; si lo
								trae de vuelta, registra la devolución aquí.
							</span>
						</p>
						<button
							type="button"
							onclick={() => cajero.devolverDelSolicitante()}
							disabled={cajero.enviando}
							class="mt-2.5 inline-flex cursor-pointer items-center justify-center gap-2 rounded-base border border-glass-border px-4 py-2 text-body-md font-semibold text-on-surface transition hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-40"
						>
							<Icon name="arrow-left-right" class="h-4 w-4" strokeWidth={1.8} />
							Registrar devolución de {activo.juego.nombreJuego}
						</button>
					</div>
				{/if}
			{:else}
				<FormField
					label="RUT del solicitante"
					htmlFor="cajero-rut"
					hint="Se crea el sansano al instante si no está registrado."
					error={cajero.errorRut}
				>
					<div class="flex gap-2">
						<IdentificadorInput
							id="cajero-rut"
							bind:value={cajero.rutEntrada}
							largoMaximo={LARGO_RUT}
							oninput={() => {
								cajero.errorRut = null;
								cajero.noExiste = false;
							}}
							onkeydown={(e) => {
								if (e.key === 'Enter') cajero.identificar();
							}}
							placeholder="12345678-9"
							enterkeyhint="go"
							autocomplete="off"
							spellcheck="false"
							aria-invalid={cajero.errorRut !== null}
							aria-describedby={cajero.errorRut ? 'cajero-rut-error' : undefined}
							class="w-full rounded-base border border-glass-border bg-surface-container-lowest px-3 py-2.5 font-mono text-body-md text-on-surface transition outline-none placeholder:text-on-surface-variant/60 focus:border-primary/50"
						/>

						<button
							type="button"
							onclick={() => cajero.identificar()}
							disabled={cajero.buscandoSansano}
							aria-label="Identificar por RUT"
							class="flex w-12 shrink-0 cursor-pointer items-center justify-center self-stretch rounded-base border border-primary/50 bg-primary/10 text-primary transition hover:bg-primary/20 hover:ice-glow disabled:cursor-not-allowed disabled:opacity-40"
						>
							<Icon
								name={cajero.buscandoSansano ? 'loader-circle' : 'search'}
								class="h-5 w-5 {cajero.buscandoSansano ? 'animate-spin' : ''}"
								strokeWidth={1.8}
							/>
						</button>
					</div>
				</FormField>

				{#if cajero.noExiste}
					<div class="mt-3 rounded-base border border-glass-border bg-black/20 p-3">
						<p class="text-body-sm text-on-surface-variant">
							El RUT no está registrado en el club. Créalo al instante para continuar con el
							préstamo.
						</p>
						<button
							type="button"
							onclick={() => (cajero.altaAbierta = true)}
							class="mt-2.5 inline-flex cursor-pointer items-center justify-center gap-2 rounded-base border border-primary/50 bg-primary/10 px-4 py-2 font-semibold text-primary transition hover:bg-primary/20 hover:ice-glow"
						>
							<Icon name="user-plus" class="h-4 w-4" strokeWidth={1.8} />
							Crear al instante
						</button>
					</div>
				{/if}
			{/if}

			<div class="mt-4">
				<Dropdown
					label="Documento retenido"
					items={documentos}
					value={cajero.documento}
					onchange={(valor) => cajero.elegirDocumento(valor as Documento)}
					placeholder="Carnet · TNE · TUI · Otro (si no deja ninguno)"
				/>
			</div>
		</section>
	{/if}

	{#if cajero.modo === 'prestar' && cajero.ficha}
		<section class="rounded-base border border-glass-border surface-level-1 p-4 sm:p-5">
			<div class="mb-3 flex items-center gap-2">
				<span
					class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/15 font-mono text-xs font-semibold text-primary"
					aria-hidden="true"
				>
					3
				</span>
				<h2 class="font-display text-body-lg font-semibold text-on-surface">Confirmar</h2>
			</div>

			<ul class="text-body-sm flex flex-col gap-2 text-on-surface">
				<li class="flex items-center gap-2">
					{#if cajero.prestable}
						<Icon name="check" class="h-4 w-4 shrink-0" strokeWidth={2} />
					{:else}
						<Icon name="x" class="h-4 w-4 shrink-0 text-error" strokeWidth={2} />
					{/if}
					<span class="flex flex-wrap items-baseline gap-x-1">
						<span class="text-on-surface-variant">Juego:</span>
						<span class="font-mono">{cajero.ficha.ejemplar.idEjemplar}</span>
						<span class="text-on-surface-variant/70">·</span>
						<span>{cajero.ficha.juego.nombreJuego}</span>
						{#if !cajero.prestable}
							<span class="text-error">«{cajero.ficha.ejemplar.estadoEjemplar}»</span>
						{/if}
					</span>
				</li>
				<li class="flex items-center gap-2">
					{#if cajero.sansano && cajero.suspension === null}
						<Icon name="check" class="h-4 w-4 shrink-0" strokeWidth={2} />
					{:else if cajero.sansano}
						<Icon name="x" class="h-4 w-4 shrink-0 text-error" strokeWidth={2} />
					{:else}
						<Icon
							name="circle-alert"
							class="h-4 w-4 shrink-0 text-on-surface-variant"
							strokeWidth={2}
						/>
					{/if}
					<span class="flex flex-wrap items-baseline gap-x-1">
						<span class="text-on-surface-variant">Solicitante:</span>
						{#if cajero.sansano && cajero.suspension === null}
							<span>{cajero.sansano.nombreSansano}</span>
						{:else if cajero.sansano}
							<span class="text-error">Suspendido</span>
						{:else}
							<span>Pendiente</span>
						{/if}
					</span>
				</li>
				<li class="flex items-center gap-2">
					{#if cajero.documento}
						<Icon name="check" class="h-4 w-4 shrink-0" strokeWidth={2} />
					{:else}
						<Icon
							name="circle-alert"
							class="h-4 w-4 shrink-0 text-on-surface-variant"
							strokeWidth={2}
						/>
					{/if}
					<span class="flex flex-wrap items-baseline gap-x-1">
						<span class="text-on-surface-variant">Documento retenido:</span>
						<span>{cajero.documento ?? 'Pendiente'}</span>
					</span>
				</li>
			</ul>

			{#if cajero.suspension}
				<div
					class="text-body-sm mt-3 flex items-start gap-2 rounded-base border border-error/40 bg-error/15 p-3 text-error"
					role="alert"
				>
					<Icon name="ban" class="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.8} />
					<p>
						No se puede prestar: el solicitante está suspendido.
						<span class="text-on-surface/80">{cajero.suspension.razon}</span>
					</p>
				</div>
			{:else if !cajero.sansano}
				<div
					class="text-body-sm mt-3 flex items-start gap-2 rounded-base border border-glass-border bg-black/20 p-3 text-on-surface-variant"
				>
					<Icon name="circle-alert" class="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.8} />
					<p>Falta identificar al solicitante para iniciar el préstamo.</p>
				</div>
			{:else if !cajero.documento}
				<div
					class="text-body-sm mt-3 flex items-start gap-2 rounded-base border border-glass-border bg-black/20 p-3 text-on-surface-variant"
				>
					<Icon name="circle-alert" class="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.8} />
					<p>Falta indicar el documento retenido para iniciar el préstamo.</p>
				</div>
			{/if}

			{#if cajero.errorIniciar}
				<p
					class="text-body-sm mt-3 rounded-base border border-error/40 bg-error/15 p-2.5 text-error"
					role="alert"
				>
					{cajero.errorIniciar}
				</p>
			{/if}

			<button
				type="button"
				onclick={() => cajero.iniciar()}
				disabled={!cajero.listo || cajero.enviando}
				class="mt-4 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-base border border-primary/50 bg-primary/10 px-6 py-3 font-semibold text-primary transition hover:bg-primary/20 hover:ice-glow disabled:cursor-not-allowed disabled:opacity-40"
			>
				{#if cajero.enviando}
					<Icon name="loader-circle" class="h-4 w-4 animate-spin" strokeWidth={2} />
					Registrando en la base de datos...
				{:else}
					<Icon name="check" class="h-4 w-4" strokeWidth={2} />
					Registrar préstamo
				{/if}
			</button>
		</section>
	{/if}
</div>

{#if cajero.altaAbierta}
	<AltaSansanoModal
		rutInicial={cajero.rutEntrada}
		error={cajero.errorAlta}
		errorCampos={cajero.errorAltaCampos}
		enviando={cajero.creandoSansano}
		oncerrar={() => cajero.cerrarAlta()}
		oncrear={(datos) => cajero.crearSansano(datos)}
		onusarexistente={(datos) => cajero.usarRegistroExistente(datos)}
	/>
{/if}
