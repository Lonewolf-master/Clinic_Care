// WHAT: Provides minimal string assertions for server-rendered HTML tests.
// COVERS: view output tests without an HTML parser dependency
// USES: strings
export const hasText = (html, text) => html.includes(text);
export const hasField = (html, name) => html.includes(`name="${name}"`);
export const textOf = (html) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
