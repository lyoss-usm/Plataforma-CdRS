<script lang="ts">
	import Icon from '$lib/components/Icon.svelte';
	import FormField from '../primitives/FormField.svelte';
	import Dropdown from '../primitives/Dropdown.svelte';
	import StatusBadge from '../primitives/StatusBadge.svelte';
	import FichaJuego from './FichaJuego.svelte';
	import QrEscaneoModal from './QrEscaneoModal.svelte';
	import AltaSansanoModal from './AltaSansanoModal.svelte';
	import IdentificadorInput from '$lib/components/forms/IdentificadorInput.svelte';
	import { LARGO_RUT, type Documento } from '$lib/schemas';
	import { formatearRut } from '$lib/data/junta.svelte';
	import { Cajero } from '$lib/stores/cajero.svelte';
	import { escaner } from '$lib/stores/escaner.svelte';

	const documentos: { value: Documento; label: string }[] = [
		{ value: 'Carnet', label: 'Carnet' },
		{ value: 'TNE', label: 'TNE' },
		{ value: 'TUI', label: 'TUI' },
		{ value: 'Otro', label: 'Otro' }
	];

	const cajero = new Cajero();

	// Código escaneado con el botón global «Escanear» (barra inferior o Inicio).
	$effect(() => {
		if (escaner.pendiente === null) return;
		const id = escaner.tomar();
		if (id) cajero.alEscaneado(id);
	});

	function fechaCorta(iso: string): string {
		return new Date(iso).toLocaleDateString('es-CL', { day: '2-digit', month: 'short' });
	}
</script>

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

			{#if cajero.prestamoFicha}
				<div
					class="text-body-sm mt-2.5 flex items-start gap-2 rounded-base border border-glass-border bg-black/20 p-2.5 text-on-surface-variant"
				>
					<Icon name="book-open" class="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.8} />
					<p class="min-w-0">
						<span class="flex flex-wrap items-baseline gap-x-1">
							<span>Está prestado a:</span>
							<span class="font-semibold">{cajero.prestamoFicha.sansano.nombreSansano}</span>
							<span>·</span>
							<span class="font-mono">Préstamo #{cajero.prestamoFicha.prestamo.idPrestamo}</span>
							<span class="text-on-surface-variant/80">
								desde {fechaCorta(cajero.prestamoFicha.prestamo.fechaRetiro)}.
							</span>
						</span>
					</p>
				</div>
			{/if}
		{:else}
			<FormField
				label="Código del ejemplar"
				htmlFor="cajero-busqueda"
				hint="Escríbelo a mano o escanéalo con el botón de abajo."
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
						placeholder="p. ej. CAT-001"
						enterkeyhint="search"
						autocomplete="off"
						spellcheck="false"
						aria-invalid={cajero.errorBusqueda !== null}
						aria-describedby={cajero.errorBusqueda ? 'cajero-busqueda-error' : undefined}
						class="w-full rounded-base border border-glass-border bg-surface-container-lowest px-3 py-2.5 font-mono text-body-md text-on-surface uppercase transition outline-none placeholder:text-on-surface-variant/60 focus:border-primary/50"
					/>

					<button
						type="button"
						onclick={() => cajero.buscar()}
						disabled={cajero.buscandoFicha}
						aria-label="Buscar juego por código"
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

			<button
				type="button"
				onclick={() => (cajero.qrAbierto = true)}
				class="mt-3 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-base border border-primary/50 bg-primary/10 px-6 py-3 font-semibold text-primary transition hover:bg-primary/20 hover:ice-glow"
			>
				<Icon name="scan-line" class="h-5 w-5" strokeWidth={1.8} />
				Escanear QR
			</button>
		{/if}
	</section>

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

		{#if cajero.prestamoFicha}
			<button
				type="button"
				onclick={() => cajero.cargarSolicitanteDePrestamo()}
				class="mb-3 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-base border border-primary/50 bg-primary/10 px-6 py-3 font-semibold text-primary transition hover:bg-primary/20 hover:ice-glow"
			>
				<Icon name="user-plus" class="h-5 w-5" strokeWidth={1.8} />
				Cargar solicitante de este préstamo
			</button>
		{/if}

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
						<p class="text-body-sm text-on-surface-variant">{cajero.sansano.correoInstitucional}</p>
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
				<div
					class="text-body-sm mt-2.5 flex items-start gap-2 rounded-base border border-glass-border bg-black/20 p-2.5 text-on-surface-variant"
				>
					<Icon name="book-open" class="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.8} />
					<p class="min-w-0">
						<span class="flex flex-wrap items-baseline gap-x-1">
							<span>Tiene el préstamo activo #{cajero.prestamoPersona.prestamo.idPrestamo}:</span>
							<span class="font-mono">{cajero.prestamoPersona.ejemplar.idEjemplar}</span>
							<span>{cajero.prestamoPersona.juego.nombreJuego}</span>
							<span class="text-on-surface-variant/80">
								desde {fechaCorta(cajero.prestamoPersona.prestamo.fechaRetiro)}.
							</span>
						</span>
					</p>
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
						El RUT no está registrado en el club. Créalo al instante para continuar con el préstamo.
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

	{#if cajero.ficha}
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

			{#if !cajero.prestable && cajero.prestamoFicha === null}
				<div
					class="text-body-sm mt-3 flex items-start gap-2 rounded-base border border-error/40 bg-error/15 p-3 text-error"
					role="alert"
				>
					<Icon name="circle-alert" class="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.8} />
					<p>
						No se puede prestar: el ejemplar está «{cajero.ficha.ejemplar.estadoEjemplar}». Elige
						otra copia o escanea otro juego.
					</p>
				</div>
			{:else if cajero.suspension}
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
				onclick={() => (cajero.prestamoAterminar ? cajero.terminarYCargar() : cajero.iniciar())}
				disabled={(!cajero.prestamoAterminar && !cajero.listo) || cajero.enviando}
				class="mt-4 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-base border border-primary/50 bg-primary/10 px-6 py-3 font-semibold text-primary transition hover:bg-primary/20 hover:ice-glow disabled:cursor-not-allowed disabled:opacity-40"
			>
				{#if cajero.enviando}
					<Icon name="loader-circle" class="h-4 w-4 animate-spin" strokeWidth={2} />
					Registrando en la base de datos...
				{:else}
					<Icon
						name={cajero.prestamoAterminar ? 'arrow-left-right' : 'check'}
						class="h-4 w-4"
						strokeWidth={2}
					/>
					{cajero.prestamoAterminar ? 'Terminar préstamo y prestar otro juego' : 'Iniciar préstamo'}
				{/if}
			</button>
		</section>
	{/if}
</div>

{#if cajero.qrAbierto}
	<QrEscaneoModal
		oncerrar={() => (cajero.qrAbierto = false)}
		onresultado={(id) => cajero.alEscaneado(id)}
	/>
{/if}

{#if cajero.altaAbierta}
	<AltaSansanoModal
		rutInicial={cajero.rutEntrada}
		error={cajero.errorAlta}
		enviando={cajero.creandoSansano}
		oncerrar={() => cajero.cerrarAlta()}
		oncrear={(datos) => cajero.crearSansano(datos)}
	/>
{/if}
