import { fail, redirect } from '@sveltejs/kit';
import { definirClaveSchema } from '$lib/schemas';
import type { Actions, PageServerLoad } from './$types';

export const prerender = false;

const sinErrores: Record<string, string> = {};

/** Todas las respuestas `fail` con la misma forma, para que la página lea los flags sin narrowing. */
function fallo(
	estado: number,
	mensaje: string,
	{ errores = sinErrores, enlaceInvalido = false, tokenUsado = false } = {}
) {
	return fail(estado, { mensaje, errores, enlaceInvalido, tokenUsado });
}
const enlaceVencido =
	'El enlace de invitación no es válido o expiró. Pide a un directivo que te invite de nuevo.';

/**
 * Acepta la invitación del staff (wiki § 3.2): pide la contraseña y recién al enviarla usa el token.
 *
 * El `load` no consume el token: los escáneres de enlaces (p. ej. Safe Links de Outlook) visitan el
 * link con HEAD/GET antes que la persona, y si se verificara aquí el token llegaría ya usado (#48).
 */
export const load: PageServerLoad = async ({ locals, url }) => {
	const tokenHash =
		url.searchParams.get('type') === 'invite' ? url.searchParams.get('token_hash') : null;

	if (tokenHash) {
		return { tokenHash, enlaceInvalido: false };
	}

	const {
		data: { user }
	} = await locals.supabase.auth.getUser();

	return { tokenHash: null, enlaceInvalido: user === null };
};

export const actions: Actions = {
	default: async ({ request, locals }) => {
		const formulario = await request.formData();
		const validacion = definirClaveSchema.safeParse({
			password: String(formulario.get('password') ?? ''),
			confirmacion: String(formulario.get('confirmacion') ?? '')
		});

		if (!validacion.success) {
			const errores: Record<string, string> = {};
			for (const issue of validacion.error.issues) {
				const campo = String(issue.path[0] ?? 'password');
				errores[campo] ??= issue.message;
			}

			return fallo(400, 'Revisa la contraseña.', { errores });
		}

		// Con token se verifica siempre (reemplaza cualquier sesión abierta en el navegador); sin token,
		// solo sirve una sesión ya verificada (reintento tras un error al guardar la contraseña).
		const tokenHash = String(formulario.get('token_hash') ?? '');

		if (tokenHash) {
			const { error } = await locals.supabase.auth.verifyOtp({
				type: 'invite',
				token_hash: tokenHash
			});

			if (error) {
				return fallo(400, enlaceVencido, { enlaceInvalido: true });
			}
		}

		const {
			data: { user }
		} = await locals.supabase.auth.getUser();

		if (!user) {
			return fallo(401, enlaceVencido, { enlaceInvalido: true });
		}

		const { error } = await locals.supabase.auth.updateUser({
			password: validacion.data.password
		});

		if (error) {
			console.error('confirmar: no se pudo definir la contraseña:', error);
			// El token ya se usó: el reintento sigue con la sesión que dejó la verificación.
			return fallo(400, 'No pudimos guardar tu contraseña. Intenta de nuevo.', {
				tokenUsado: true
			});
		}

		// /admin vincula la cuenta con el Sansano por correo en el primer ingreso.
		redirect(303, '/admin');
	}
};
