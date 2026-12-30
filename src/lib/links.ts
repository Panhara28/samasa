/**
 * Is this a link inside the app? Only a path on this site ("/cis/CI-0001") counts: never another
 * site ("https://…", "//host"), a "javascript:" link, or a backslash trick ("/\\host").
 */
export function isInternalHref(href: unknown): href is string {
  return typeof href === "string" && /^\/(?![/\\])/.test(href);
}
