/**
 * The password to give a Git client for HTTP Basic auth against an Artifacts repository.
 *
 * A Cloudflare Artifacts repo token is returned in full as `<secret>?expires=<unix seconds>`: the
 * full string authenticates as a Bearer token, but HTTP Basic auth — what a Git provider's push
 * mirror sends with the mirror credentials — takes only the part before `?expires=`. The mirror
 * setup this app shows asks for a username and password, so it must show that part, never the
 * whole token (which would reach the repository as an invalid password).
 *
 * See the Cloudflare Artifacts Git protocol reference ("Authentication").
 */
export const gitBasicPassword = (token: string): string => token.split("?")[0] ?? token;
