/**
 * Mensagem passageira que atravessa um redirecionamento (ex.: "Cliente cadastrado" depois
 * de criar e abrir a ficha). A Server Action grava o cookie (`setFlash`, em
 * `@repo/ui/flash`); o snackbar do painel lê, mostra e apaga na página seguinte.
 * Não é `httpOnly`: quem lê é o navegador. Vive poucos segundos.
 */
export const FLASH_COOKIE = "panel-flash";
export const FLASH_MAX_AGE_SECONDS = 30;

export type FlashMessage = { message: string; tone: "success" | "error" };
