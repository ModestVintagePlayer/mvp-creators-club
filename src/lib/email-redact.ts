export const REDACTED_SIGN_IN = "[sign-in link sent securely, redacted from log]";

const ABSOLUTE_ENTER = /https?:\/\/[^\s"'<>]+\/(?:hub|admin)\/enter\?token=[^\s"'<>]*/gi;
const RELATIVE_ENTER = /\/(?:hub|admin)\/enter\?token=[^\s"'<>]*/gi;
const TOKEN_QUERY = /([?&]token=)[A-Za-z0-9._~+/-]+=*/gi;

export function redactEmailSecrets(value: string | null | undefined): string {
  if (!value) return "";
  return value
    .replace(ABSOLUTE_ENTER, REDACTED_SIGN_IN)
    .replace(RELATIVE_ENTER, REDACTED_SIGN_IN)
    .replace(TOKEN_QUERY, `$1${REDACTED_SIGN_IN}`);
}
