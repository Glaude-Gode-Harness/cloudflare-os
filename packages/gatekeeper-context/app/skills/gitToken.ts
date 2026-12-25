/**
 * The password to give a Git client for HTTP Basic auth against an Artifacts repository.
 *
 * A Cloudflare Artifacts repo token is returned in full as `<secret>?expires=<unix seconds>`: the
 * full string authenticates as a Bearer token, but HTTP Basic auth — what a Git provider's push
 * mirror sends with the mirror credentials — takes only the part before `?expires=`. The mirror
 * setup this app shows asks for a username and password, so it must show that part, never the
 * whole token (which would reach the repository as an invalid password).
 *
 * The part before `?` must be non-empty: a token that starts with `?` (or is empty) has no Basic
 * password at all, and an empty one would be shown or copied to the mirror as if it were a
 * credential. That is refused here rather than silently returning `""`.
 *
 * See the Cloudflare Artifacts Git protocol reference ("Authentication").
 */
export const gitBasicPassword = (token: string): string => {
  const query = token.indexOf("?");
  const password = query === -1 ? token : token.slice(0, query);
  if (password === "") {
    throw new Error(
        "Artifacts token has no secret before `?expires=`, so it has no HTTP Basic auth password.");
  }
  return password;
};
