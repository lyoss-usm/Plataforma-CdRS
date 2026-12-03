<script lang="ts">
	import SectionPage from '$lib/components/admin/SectionPage.svelte';
	import CajeroPos from '$lib/components/admin/cajero/CajeroPos.svelte';
</script>

<SectionPage
	title="Préstamos"
	description="Escanea o escribe el código del juego: la pantalla muestra si toca prestarlo o recibir su devolución."
>
	<CajeroPos />
</SectionPage>
