<script lang="ts">
	import SectionPage from '$lib/components/admin/SectionPage.svelte';
	import CajeroPos from '$lib/components/admin/cajero/CajeroPos.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<SectionPage
	title="Préstamos"
	description="Escanea el juego o búscalo por nombre: la pantalla muestra si toca prestarlo o recibir su devolución."
>
	<CajeroPos inventario={data.inventario} />
</SectionPage>
