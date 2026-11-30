import { cookies } from "next/headers";
import { FLASH_COOKIE, FLASH_MAX_AGE_SECONDS, type FlashMessage } from "./flash-cookie";

/**
 * Grava a mensagem que o snackbar mostra na próxima página. Só em Server Actions (e Route
 * Handlers), antes do `redirect()`.
 */
export async function setFlash(message: string, tone: FlashMessage["tone"] = "success") {
  // Sem encodeURIComponent aqui: o `cookies().set` do Next já codifica o valor. Codificar
  // duas vezes fazia o navegador ler um JSON ainda codificado, e a mensagem se perdia.
  (await cookies()).set(FLASH_COOKIE, JSON.stringify({ message, tone }), {
    path: "/",
    maxAge: FLASH_MAX_AGE_SECONDS,
    sameSite: "lax",
    httpOnly: false,
  });
}
