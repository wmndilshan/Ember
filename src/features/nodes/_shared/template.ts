import Handlebars from "handlebars";

const hbs = Handlebars.create();

hbs.registerHelper(
  "json",
  (value: unknown) => new hbs.SafeString(JSON.stringify(value, null, 2)),
);

/**
 * Render a Handlebars template. Output is not HTML-escaped because the result
 * goes to APIs, not browsers.
 */
export const renderTemplate = (
  template: string,
  scope: Record<string, unknown>,
) => hbs.compile(template, { noEscape: true })(scope);

/** Read a dotted path (`a.b.0.c`) from an object. */
export const getByPath = (source: unknown, path: string): unknown => {
  if (!path) return source;
  return path.split(".").reduce<unknown>((acc, key) => {
    if (acc === null || acc === undefined) return undefined;
    return (acc as Record<string, unknown>)[key];
  }, source);
};
