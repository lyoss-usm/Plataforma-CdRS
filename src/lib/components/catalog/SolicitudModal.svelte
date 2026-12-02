<script lang="ts">
	import { Check, X } from '@lucide/svelte';
	import { onMount, untrack } from 'svelte';
	import IdentificadorInput from '$lib/components/forms/IdentificadorInput.svelte';
	import TelefonoInput from '$lib/components/forms/TelefonoInput.svelte';
	import { BLOQUES_RETIRO, LARGO_ROL, LARGO_RUT, type CatalogGame } from '$lib/schemas';
	import { SolicitudWeb } from '$lib/stores/solicitudWeb.svelte';

	interface Props {
		juego: CatalogGame;
		onclose?: () => void;
	}

	let { juego, onclose }: Props = $props();

	const solicitud = new SolicitudWeb(untrack(() => juego));

	const claseInput =
		'w-full rounded-base border bg-surface-container-lowest px-4 py-2.5 text-body-md text-on-surface transition outline-none placeholder:text-on-surface-variant/70 focus:border-primary/50 disabled:cursor-not-allowed disabled:opacity-60';
	const claseInputValido = `${claseInput} border-glass-border`;
	const claseInputInvalido = `${claseInput} border-error`;

	onMount(() => {
		solicitud.iniciar();

		return () => solicitud.destruir();
	});

	function enfocarModal(nodo: HTMLElement) {
		nodo.focus();
	}

	function cerrar() {
		onclose?.();
	}

	function enviar(evento: SubmitEvent) {
		evento.preventDefault();
		void solicitud.enviar();
	}

	function detalleJuego(): string {
		const partes: string[] = [];

		if (juego.jugadoresMin === null && juego.jugadoresMax === null) {
			partes.push('Jug. sin informar');
		} else if (juego.jugadoresMin === null) {
			partes.push(`Hasta ${juego.jugadoresMax} jug.`);
		} else if (juego.jugadoresMax === null) {
			partes.push(`Desde ${juego.jugadoresMin} jug.`);
		} else if (juego.jugadoresMin === juego.jugadoresMax) {
			partes.push(`${juego.jugadoresMin} jug.`);
		} else {
			partes.push(`${juego.jugadoresMin}–${juego.jugadoresMax} jug.`);
		}

		partes.push(juego.duracion === null ? 'Duración sin informar' : `${juego.duracion} min`);
		partes.push(juego.edadMinima === null ? 'Edad sin informar' : `${juego.edadMinima}+`);

		return partes.join(' · ');
	}
</script>

<svelte:window
	onkeydown={(evento) => {
		if (evento.key === 'Escape') cerrar();
	}}
/>

<div
	class="fixed inset-0 z-50 flex items-center justify-center p-4"
	role="dialog"
	aria-modal="true"
	aria-labelledby="solicitud-titulo"
>
	<button
		type="button"
		class="absolute inset-0 cursor-pointer bg-black/60 backdrop-blur-sm"
		aria-label="Cerrar formulario"
		onclick={cerrar}
	></button>

	<div
		class="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-base surface-level-3 p-6 sm:p-8"
		tabindex="-1"
		use:enfocarModal
	>
		<button
			type="button"
			onclick={cerrar}
			aria-label="Cerrar formulario"
			class="absolute top-3 right-3 z-10 flex h-9 w-9 cursor-pointer items-center justify-center rounded-base border border-glass-border bg-black/30 text-on-surface-variant transition hover:bg-black/50 hover:text-on-surface"
		>
			<X class="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
		</button>

		{#if solicitud.enviado}
			<div class="flex flex-col items-center gap-3 py-6 text-center">
				<div
					class="flex h-14 w-14 items-center justify-center rounded-full border border-primary/50 bg-primary/15"
				>
					<Check class="h-7 w-7 text-primary" strokeWidth={2.2} aria-hidden="true" />
				</div>

				<h3 class="font-display text-headline-md font-semibold text-on-surface">
					Solicitud enviada
				</h3>

				<p class="text-body-md text-on-surface-variant">
					El pedido de
					<span class="font-semibold text-on-surface">{juego.nombreJuego}</span>
					quedó registrado. La administración revisará la disponibilidad y te contactará.
				</p>

				<button
					type="button"
					onclick={cerrar}
					class="mt-4 cursor-pointer rounded-base border border-primary/50 bg-primary/10 px-6 py-2 font-semibold text-primary transition hover:bg-primary/20 hover:ice-glow"
				>
					Listo
				</button>
			</div>
		{:else}
			<div class="mb-6 flex gap-4">
				{#if juego.pathImagen}
					<img
						src={juego.pathImagen}
						alt={`Caja de ${juego.nombreJuego}`}
						class="h-24 w-20 shrink-0 rounded-base border border-glass-border bg-surface-container-lowest object-cover"
						width="80"
						height="96"
					/>
				{:else}
					<div
						class="flex h-24 w-20 shrink-0 items-center justify-center rounded-base border border-glass-border bg-surface-container-lowest px-2 text-center font-mono text-xs text-on-surface-variant"
						role="img"
						aria-label={`No hay imagen disponible para ${juego.nombreJuego}`}
					>
						Sin imagen
					</div>
				{/if}

				<div class="flex flex-col justify-center gap-1">
					<span class="font-mono text-label-md tracking-wider text-on-surface-variant uppercase">
						Pedir juego
					</span>
					<h3
						id="solicitud-titulo"
						class="font-display text-headline-md leading-tight font-semibold text-on-surface"
					>
						{juego.nombreJuego}
					</h3>
					<p class="font-mono text-sm text-on-surface-variant">{detalleJuego()}</p>
				</div>
			</div>

			{#if solicitud.errorOpciones}
				<div
					class="mb-4 rounded-base border border-error/40 bg-error-container/20 p-4"
					role="alert"
				>
					<p class="text-body-sm text-on-surface">{solicitud.errorOpciones}</p>
					<button
						type="button"
						onclick={() => solicitud.cargarOpciones()}
						class="mt-2 cursor-pointer font-semibold text-primary hover:underline"
					>
						Reintentar
					</button>
				</div>
			{/if}

			<form onsubmit={enviar} class="flex flex-col gap-4" novalidate>
				<input type="hidden" name="idJuego" value={juego.idJuego} />

				<div class="flex flex-col gap-1.5">
					<label
						for="solicitud-nombre"
						class="font-mono text-label-md tracking-wider text-on-surface-variant uppercase"
						>Nombre</label
					>
					<input
						id="solicitud-nombre"
						name="nombreSansano"
						type="text"
						autocomplete="name"
						maxlength="120"
						bind:value={solicitud.nombreSansano}
						oninput={() => solicitud.limpiarError('nombreSansano')}
						onblur={() => solicitud.marcarTocado('nombreSansano')}
						placeholder="Tu nombre completo"
						aria-invalid={solicitud.errores.nombreSansano !== undefined}
						aria-describedby={solicitud.errores.nombreSansano
							? 'solicitud-nombre-error'
							: undefined}
						class={solicitud.errores.nombreSansano ? claseInputInvalido : claseInputValido}
					/>
					{#if solicitud.errores.nombreSansano}
						<p class="text-body-sm mt-0.5 font-medium text-error" id="solicitud-nombre-error">
							{solicitud.errores.nombreSansano}
						</p>
					{/if}
				</div>

				<div class="flex flex-col gap-1.5">
					<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
						<div class="flex flex-col gap-1.5">
							<label
								for="solicitud-rut"
								class="font-mono text-label-md tracking-wider text-on-surface-variant uppercase"
								>RUT</label
							>
							<IdentificadorInput
								id="solicitud-rut"
								name="rut"
								bind:value={solicitud.rut}
								largoMaximo={LARGO_RUT}
								oninput={() => solicitud.limpiarError('rut')}
								onblur={() => solicitud.marcarTocado('rut')}
								placeholder="12345678-9"
								aria-invalid={solicitud.errores.rut !== undefined}
								aria-describedby={solicitud.errores.rut ? 'solicitud-rut-error' : undefined}
								class={solicitud.errores.rut ? claseInputInvalido : claseInputValido}
							/>
							{#if solicitud.errores.rut}
								<p class="text-body-sm mt-0.5 font-medium text-error" id="solicitud-rut-error">
									{solicitud.errores.rut}
								</p>
							{/if}
						</div>

						<div class="flex flex-col gap-1.5">
							<label
								for="solicitud-rol"
								class="font-mono text-label-md tracking-wider text-on-surface-variant uppercase"
								>ROL</label
							>
							<IdentificadorInput
								id="solicitud-rol"
								name="rol"
								bind:value={solicitud.rol}
								largoMaximo={LARGO_ROL}
								oninput={() => solicitud.limpiarError('rol')}
								onblur={() => solicitud.marcarTocado('rol')}
								placeholder="202012345-4"
								aria-invalid={solicitud.errores.rol !== undefined}
								aria-describedby={solicitud.errores.rol ? 'solicitud-rol-error' : undefined}
								class={solicitud.errores.rol ? claseInputInvalido : claseInputValido}
							/>
							{#if solicitud.errores.rol}
								<p class="text-body-sm mt-0.5 font-medium text-error" id="solicitud-rol-error">
									{solicitud.errores.rol}
								</p>
							{/if}
						</div>
					</div>
				</div>

				<div class="flex flex-col gap-1.5">
					<label
						for="solicitud-correo"
						class="font-mono text-label-md tracking-wider text-on-surface-variant uppercase"
						>Correo institucional</label
					>
					<input
						id="solicitud-correo"
						name="correoInstitucional"
						type="email"
						autocomplete="email"
						bind:value={solicitud.correoInstitucional}
						oninput={() => solicitud.limpiarError('correoInstitucional')}
						onblur={() => solicitud.marcarTocado('correoInstitucional')}
						placeholder="correo@usm.cl"
						aria-invalid={solicitud.errores.correoInstitucional !== undefined}
						aria-describedby={solicitud.errores.correoInstitucional
							? 'solicitud-correo-error'
							: undefined}
						class={solicitud.errores.correoInstitucional ? claseInputInvalido : claseInputValido}
					/>
					{#if solicitud.errores.correoInstitucional}
						<p class="text-body-sm mt-0.5 font-medium text-error" id="solicitud-correo-error">
							{solicitud.errores.correoInstitucional}
						</p>
					{/if}
				</div>

				<div class="flex flex-col gap-1.5">
					<label
						for="solicitud-telefono"
						class="font-mono text-label-md tracking-wider text-on-surface-variant uppercase"
						>Teléfono</label
					>
					<TelefonoInput
						id="solicitud-telefono"
						bind:value={solicitud.telefono}
						inputClass={solicitud.errores.telefono ? claseInputInvalido : claseInputValido}
						oninput={() => solicitud.limpiarError('telefono')}
						onblur={() => solicitud.marcarTocado('telefono')}
						invalid={solicitud.errores.telefono !== undefined}
						describedby={solicitud.errores.telefono ? 'solicitud-telefono-error' : undefined}
					/>
					{#if solicitud.errores.telefono}
						<p class="text-body-sm mt-0.5 font-medium text-error" id="solicitud-telefono-error">
							{solicitud.errores.telefono}
						</p>
					{/if}
				</div>

				<div class="flex flex-col gap-1.5">
					<label
						for="solicitud-expansion"
						class="font-mono text-label-md tracking-wider text-on-surface-variant uppercase"
						>Expansión <span class="normal-case opacity-60">(opcional)</span></label
					>
					<select
						id="solicitud-expansion"
						name="idJuegoExpansion"
						bind:value={solicitud.idJuegoExpansion}
						onchange={() => {
							solicitud.marcarTocado('idJuegoExpansion');
							solicitud.limpiarError('idJuegoExpansion');
						}}
						disabled={solicitud.cargandoOpciones ||
							solicitud.opciones === null ||
							solicitud.opciones.expansiones.length === 0}
						aria-invalid={solicitud.errores.idJuegoExpansion !== undefined}
						aria-describedby={solicitud.errores.idJuegoExpansion
							? 'solicitud-expansion-error'
							: undefined}
						class={solicitud.errores.idJuegoExpansion ? claseInputInvalido : claseInputValido}
					>
						<option value=""
							>{solicitud.cargandoOpciones
								? 'Cargando expansiones…'
								: solicitud.opciones?.expansiones.length
									? 'Sin expansión'
									: 'No hay expansiones disponibles'}</option
						>
						{#each solicitud.opciones?.expansiones ?? [] as expansion (expansion.idJuego)}
							<option value={expansion.idJuego}>{expansion.nombreJuego}</option>
						{/each}
					</select>
					{#if solicitud.errores.idJuegoExpansion}
						<p class="text-body-sm mt-0.5 font-medium text-error" id="solicitud-expansion-error">
							{solicitud.errores.idJuegoExpansion}
						</p>
					{/if}
				</div>

				<fieldset class="flex flex-col gap-1.5">
					<legend
						id="solicitud-bloque-leyenda"
						class="font-mono text-label-md tracking-wider text-on-surface-variant uppercase"
					>
						Bloque de retiro
					</legend>

					<div
						class="grid grid-cols-1 gap-2 sm:grid-cols-2"
						role="radiogroup"
						aria-labelledby="solicitud-bloque-leyenda"
						aria-invalid={solicitud.errores.bloqueRetiro !== undefined}
						aria-describedby={solicitud.errores.bloqueRetiro ? 'solicitud-bloque-error' : undefined}
					>
						{#each BLOQUES_RETIRO as bloque (bloque.valor)}
							<label
								class={`text-body-sm flex cursor-pointer items-start gap-3 rounded-base border px-4 py-3 transition ${
									solicitud.bloqueRetiro === bloque.valor
										? 'border-primary/60 bg-primary/10 text-on-surface'
										: 'border-glass-border bg-surface-container-lowest text-on-surface-variant hover:border-primary/40'
								}`}
							>
								<input
									type="radio"
									name="bloqueRetiro"
									value={bloque.valor}
									bind:group={solicitud.bloqueRetiro}
									onchange={() => {
										solicitud.marcarTocado('bloqueRetiro');
										solicitud.limpiarError('bloqueRetiro');
									}}
									disabled={solicitud.cargandoOpciones || solicitud.opciones === null}
									class="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-primary"
								/>
								<span>{bloque.etiqueta}</span>
							</label>
						{/each}
					</div>

					{#if solicitud.errores.bloqueRetiro}
						<p class="text-body-sm mt-0.5 font-medium text-error" id="solicitud-bloque-error">
							{solicitud.errores.bloqueRetiro}
						</p>
					{/if}
				</fieldset>

				<details
					class="rounded-base border border-glass-border bg-surface-container-lowest px-4"
					aria-busy={solicitud.cargandoTerminos}
				>
					<summary
						class="cursor-pointer py-3 font-mono text-label-md tracking-wider text-on-surface-variant uppercase select-none hover:text-on-surface"
						>Términos y Condiciones</summary
					>

					<div class="pb-4">
						{#if solicitud.cargandoTerminos}
							<p class="text-body-sm text-on-surface-variant" role="status">Cargando términos…</p>
						{:else if solicitud.errorTerminos}
							<div role="alert">
								<p class="text-body-sm text-error">{solicitud.errorTerminos}</p>
								<button
									type="button"
									onclick={() => solicitud.cargarTerminos()}
									class="text-body-sm mt-2 cursor-pointer font-semibold text-primary hover:underline"
								>
									Reintentar
								</button>
							</div>
						{:else}
							<!-- El HTML proviene exclusivamente del archivo estático controlado por el repositorio. -->
							<div
								class="text-body-sm text-on-surface-variant [&_h3]:mb-4 [&_h3]:text-body-lg [&_h3]:font-semibold [&_h3]:text-on-surface [&_li]:pl-1 [&_ol]:mb-4 [&_ol]:list-decimal [&_ol]:space-y-1 [&_ol]:pl-6 [&_strong]:font-semibold [&_strong]:text-on-surface [&_ul]:mb-4 [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-6"
							>
								<!-- eslint-disable-next-line svelte/no-at-html-tags -->
								{@html solicitud.terminos}
							</div>
						{/if}
					</div>
				</details>

				<div>
					<label class="text-body-sm flex cursor-pointer items-start gap-3 text-on-surface-variant">
						<input
							name="aceptaTerminos"
							type="checkbox"
							bind:checked={solicitud.aceptaTerminos}
							disabled={!solicitud.terminosDisponibles}
							onchange={() => {
								solicitud.marcarTocado('aceptaTerminos');
								solicitud.limpiarError('aceptaTerminos');
							}}
							aria-invalid={solicitud.errores.aceptaTerminos !== undefined}
							aria-describedby={solicitud.errores.aceptaTerminos
								? 'solicitud-terminos-error'
								: undefined}
							class="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-primary disabled:cursor-not-allowed disabled:opacity-60"
						/>
						<span>He leído y acepto los términos y condiciones del préstamo.</span>
					</label>
					{#if solicitud.errores.aceptaTerminos}
						<p class="text-body-sm mt-1 font-medium text-error" id="solicitud-terminos-error">
							{solicitud.errores.aceptaTerminos}
						</p>
					{/if}
				</div>

				{#if solicitud.errorGeneral}
					<p
						class="text-body-sm rounded-base border border-error/40 bg-error-container/20 p-3 text-error"
						role="alert"
					>
						{solicitud.errorGeneral}
					</p>
				{/if}

				<button
					type="submit"
					disabled={solicitud.cargandoOpciones ||
						solicitud.opciones === null ||
						!solicitud.terminosDisponibles ||
						solicitud.enviando}
					aria-busy={solicitud.enviando}
					class="mt-1 flex w-full cursor-pointer items-center justify-center gap-2 rounded-base border border-primary/50 bg-primary/10 px-6 py-2.5 font-semibold text-primary transition hover:bg-primary/20 hover:ice-glow disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-primary/10"
				>
					{solicitud.enviando ? 'Enviando…' : 'Enviar solicitud'}
				</button>
			</form>
		{/if}
	</div>
</div>
