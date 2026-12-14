/** MIME type for dragging a {{path}} token from the Input JSON tree into a field. */
export const VARIABLE_DRAG_MIME = "application/x-ember-variable";

export const variableToken = (path: string) => `{{${path}}}`;
