# AGENTS.md

Plataforma **CdRS**: gestión de préstamos e inventario del Club de Rol Sansano. Svelte 5 (runes) +
TypeScript + Tailwind CSS v4 + Supabase, con pnpm.

- Visión/MVP → `RFC.md`
- Flujos de negocio y decisiones → [wiki · Flujos del Sistema](https://github.com/lyoss-usm/Plataforma-CdRS/wiki/Flujos-del-Sistema) (leer el § de la pantalla antes de tocarla)
- Quick start y docs → `README.md`

## Comandos

Verificación obligatoria al terminar una tarea:

```bash
pnpm check    # svelte-check (tipos + snippets)
pnpm lint     # prettier --check . && eslint .
pnpm build    # vite build (SSR + client)
```

Formato solo de lo tocado:

```bash
pnpm exec prettier --write <archivos modificados>
```

Entorno/db (Makefile):

```bash
make init                 # pnpm install + .env
make seed-small|medium|large   # seed faker contra Supabase local
make reset-seed           # supabase db reset + seed
make test-seed            # factories/zod sin DB
make stop                 # apaga Supabase local
```

**Regla:** no lanzar `pnpm dev`/`make start` (los corre el usuario). `prettier --check`
puede fallar en archivos preexistentes sin formatear (README, RFC y algunos `.svelte`):
no formatear archivos ajenos a la tarea.

## Stack no obvio

- pnpm (no npm); Node ≥ 22.13.
- Supabase local vía Makefile; seed faker en `scripts/seed` (`pnpm db:seed --profile <size>`).
- Supabase CLI v3 fijado en devDependencies: usar `pnpm exec supabase` (nunca `pnpx`, que baja la
  última versión). En v3 los comandos de db apuntan a local; contra la nube: `--remote` (+ `--yes` en CI).
- Zod 4: schemas en `src/lib/schemas/` son la **única fuente** de tipos y validación (front + backend).
- Iconos: `@lucide/svelte` (ya instalado) vía registro `src/lib/icons.ts` + `Icon.svelte`; no agregar librerías.
- Swagger en `/docs/api` (solo en dev; 404 en producción); actualizar `static/openapi.yaml` al
  tocar endpoints (README).

## Capas

Cada capa conoce solo a la siguiente; sin repositorios, clases base ni herencia.

1. Componente (`src/lib/components/`): markup, a11y y estilos; sin `fetch` ni reglas.
2. Modelo de pantalla (`src/lib/stores/*.svelte.ts`, una clase por flujo): estado, orden del flujo y
   mensajes; recibe el cliente API por constructor (doble en pruebas). En el markup, acciones con
   flecha: `onclick={() => modelo.accion()}`.
3. Cliente API (`src/lib/api/`): una función por endpoint sobre `pedir`/`pedirArchivo`, respuesta
   validada con su schema; devuelve `Resultado<T>`.
4. Endpoint (`+server.ts`): `leerCuerpo` → RPC o tabla con `locals.supabase` →
   `respuestaErrorPostgres` (`src/lib/server/respuestas.ts`). Error siempre `{ error, codigo?, campos? }`.
   Varias consultas = función en `src/lib/server/<módulo>.ts`.
5. DB: reglas, transacciones y permisos. RPC si toca varias tablas o protege una regla; tabla + RLS
   para CRUD de una fila. RPC `SECURITY INVOKER`; `DEFINER` solo con motivo en su `COMMENT` y
   `tiene_permiso()` dentro.

## Convenciones

- Svelte 5 con runes (`$state`, `$derived`, `$props`) y snippets tipados (`import type { Snippet }`);
  sin API legacy. Referencia: `src/lib/components/admin/SectionPage.svelte`.
- Dominio en español: `Sansano`, `Solicitud`, `Ejemplar`, `Prestamo`, `Suspension`, `Cargo`, `Permiso`.
- Admin: roles (junior/senior/directivo), sidebar/quickActions en `src/lib/data/admin.ts`; sesión
  real en `locals.staff` (guard en `src/hooks.server.ts`, 403 por ruta en
  `src/routes/admin/+layout.server.ts`) reflejada en `src/lib/stores/adminSession.svelte.ts`.
  Respetar visibilidad por rol.
- Seguridad: la autoridad es la RLS (`supabase/migrations/*_add_auth_rls.sql`; permisos
  `recurso:accion` vía `tiene_permiso()`). Leer/escribir con `locals.supabase` (sesión del
  usuario), nunca con service role desde el cliente. Pruebas: `make test-db`.
- Design tokens: usar las utilities de `src/routes/layout.css` (`surface-level-1/2/3`, `glass-border`,
  `ice-glow`) y tokens de color/tipografía; no inventar clases.
- Formularios: validación por campo en el modelo (`validarCampo`/`mostrarError` + `tocado`/`intentoEnvio`),
  `aria-invalid` + `aria-describedby` en el markup. Referencia: `InvitacionStaff`
  (`src/lib/stores/miembros.svelte.ts`) + `InvitarStaffModal.svelte`.
- a11y: acción clicable = `<button>` real; evitar `aria-disabled` en `<div>`.
- Maquetas "tracer bullet": rutas reales con datos mock tipados con los schemas; variantes demo solo
  bajo `import.meta.env.DEV`. No romper pantallas ya entregadas.
- Interruptores (README § Variables de entorno): apagar un módulo por despliegue = feature flag
  `PUBLIC_FLAG_<MODULO>` en `src/lib/schemas/flags.ts`; herramienta que nunca llega a producción =
  `dev`/`import.meta.env.DEV` (no una variable); doble de un servicio externo = `<SERVICIO>_MOCK`
  (privada). Toda variable nueva va en `.env.example` con comentario y en la tabla del README.

## Flujo de trabajo

Antes de maquetar/implementar, leer la sección de la wiki (Flujos del Sistema) que corresponde a la
pantalla y la issue (#N).
