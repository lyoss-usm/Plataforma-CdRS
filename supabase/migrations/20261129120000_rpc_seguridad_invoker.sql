-- Revisión de las RPC de negocio con SECURITY DEFINER (#54). Regla: una RPC corre con la sesión de
-- quien la llama (SECURITY INVOKER) para que aplique su RLS; DEFINER solo con motivo documentado.
--
--   buscar_staff         → INVOKER: todo lo que lee tiene política SELECT con es_staff().
--   eliminar_staff       → sigue DEFINER (borra de auth.users); motivo en su COMMENT.
--   crear_solicitud_web  → sigue DEFINER (la llama anon); motivo en su COMMENT.
--
-- Los helpers de las políticas (tiene_permiso, es_staff, cargo_actual, rut_staff_actual,
-- fn_suspension_vigente) siguen DEFINER: las políticas los evalúan sin que el rol lea esas tablas.

-- Nómina del staff (#20). Igual que en 20261101120000_add_gestion_staff.sql salvo el modo y la
-- suspensión: fn_suspension_vigente no se concede a authenticated (20261010130000), así que se usa
-- suspension_activa(), su versión para staff.
CREATE OR REPLACE FUNCTION public.buscar_staff(
	p_busqueda TEXT DEFAULT '',
	p_id_cargo INTEGER DEFAULT NULL,
	p_offset INTEGER DEFAULT 0,
	p_limit INTEGER DEFAULT 10
)
RETURNS TABLE (
	"rutSansano" INTEGER,
	"rolSansano" BIGINT,
	"digitoVerificador" SMALLINT,
	"idCargo" INTEGER,
	"nombreSansano" TEXT,
	"telefono" INTEGER,
	"correoInstitucional" TEXT,
	"authUserId" UUID,
	"nombreCargo" TEXT,
	"solicitudes" BIGINT,
	"prestamos" BIGINT,
	"suspensiones" BIGINT,
	"suspendido" BOOLEAN,
	"total" BIGINT
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
	v_busqueda TEXT := public.normalizar_texto(pg_catalog.btrim(COALESCE(p_busqueda, '')));
BEGIN
	-- Con RLS un no-staff vería una nómina vacía; el error explícito se mantiene.
	IF NOT public.es_staff() THEN
		RAISE EXCEPTION 'Solo el staff puede consultar la nómina'
			USING ERRCODE = '42501';
	END IF;

	RETURN QUERY
	SELECT
		s."rutSansano",
		s."rolSansano",
		s."digitoVerificador",
		s."idCargo",
		s."nombreSansano",
		s."telefono",
		s."correoInstitucional",
		s."authUserId",
		c."nombreCargo",
		(SELECT pg_catalog.count(*) FROM public."Solicitud" so WHERE so."rutSansano" = s."rutSansano"),
		(
			SELECT pg_catalog.count(*)
			FROM public."Prestamo" p
			WHERE p."rutPrestador" = s."rutSansano"
				OR p."rutReceptor" = s."rutSansano"
				OR p."rutRevisor" = s."rutSansano"
		),
		(
			SELECT pg_catalog.count(*)
			FROM public."Suspension" su
			WHERE su."rutSansano" = s."rutSansano" OR su."rutModerador" = s."rutSansano"
		),
		public.suspension_activa(s."rutSansano"),
		pg_catalog.count(*) OVER ()
	FROM public."Sansano" s
	JOIN public."Cargo" c ON c."idCargo" = s."idCargo"
	WHERE (p_id_cargo IS NULL OR s."idCargo" = p_id_cargo)
		AND (
			v_busqueda = ''
			OR public.normalizar_texto(s."nombreSansano") LIKE '%' || v_busqueda || '%'
			OR public.normalizar_texto(s."correoInstitucional") LIKE '%' || v_busqueda || '%'
			OR s."rutSansano"::TEXT LIKE '%' || v_busqueda || '%'
			OR s."rolSansano"::TEXT LIKE '%' || v_busqueda || '%'
		)
	ORDER BY public.normalizar_texto(s."nombreSansano"), s."rutSansano"
	OFFSET GREATEST(COALESCE(p_offset, 0), 0)
	LIMIT GREATEST(LEAST(COALESCE(p_limit, 10), 50), 1);
END;
$$;

COMMENT ON FUNCTION public.buscar_staff(TEXT, INTEGER, INTEGER, INTEGER) IS
	'Nómina paginada del staff con su historial (anticipa si el DELETE chocaría con RESTRICT); solo staff. SECURITY INVOKER: la RLS de quien llama decide qué filas ve.';

COMMENT ON FUNCTION public.eliminar_staff(INTEGER) IS
	'Elimina un staff sin historial junto a su cuenta de Auth, en una transacción; requiere usuarios:gestionar. SECURITY DEFINER porque authenticated no puede borrar de auth.users; el permiso, la autoprotección y el historial se validan dentro.';

COMMENT ON FUNCTION public.crear_solicitud_web(
	INTEGER,
	INTEGER,
	BIGINT,
	SMALLINT,
	TEXT,
	INTEGER,
	TEXT,
	DATE,
	BOOLEAN,
	INTEGER
) IS
	'Registra un Sansano nuevo cuando corresponde y crea una solicitud web pendiente con los ejemplares más aptos. SECURITY DEFINER porque la llama anon desde el formulario público: es la única vía de escritura para anon, sin abrirle RLS sobre Sansano, Solicitud ni Ejemplar. Sin tiene_permiso() (no hay sesión): valida cada dato, la fecha, la disponibilidad y la suspensión, y no modifica sansanos existentes.';
