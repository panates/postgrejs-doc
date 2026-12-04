// TypeDoc plugin for the generated API reference.
//
// Member order: in every group and category of every page, list members in
// three bands, keeping each band's own order:
//   1. ordinary members,
//   2. deprecated ones,
//   3. symbol-keyed ones ([asyncDispose], [captureRejectionSymbol], ...).
import { RendererEvent } from 'typedoc';
import { MarkdownPageEvent } from 'typedoc-plugin-markdown';

const isSymbolKey = (r) => r.name.startsWith('[');
const hasDeprecatedTag = (r) => Boolean(r?.comment?.getTag('@deprecated'));
const isDeprecated = (r) =>
  hasDeprecatedTag(r) ||
  (r.signatures ?? []).some(hasDeprecatedTag) ||
  hasDeprecatedTag(r.getSignature) ||
  hasDeprecatedTag(r.setSignature);

const band = (r) => (isSymbolKey(r) ? 2 : isDeprecated(r) ? 1 : 0);
const reorder = (list) => {
  if (!list) return;
  const sorted = [0, 1, 2].flatMap((b) => list.filter((r) => band(r) === b));
  list.splice(0, list.length, ...sorted);
};

/** @param {import('typedoc').Application} app */
export function load(app) {
  // Sidebar: a deprecated page is listed after the others in its folder, as
  // its name with a warning icon (CSS: .api-deprecated) instead of the struck-through "~~name~~" Markdown
  // that the sidebar shows literally. Every page gets a position, because
  // Docusaurus puts pages that have none after the ones that do.
  // The markdown theme writes no frontmatter of its own, so it is prepended
  // here. The page heading loses its ~~ too: the page opens with the
  // deprecation notice anyway.
  app.renderer.on(MarkdownPageEvent.END, (page) => {
    const model = page.model;
    if (!page.contents || !model || model.isProject?.()) return;
    const deprecated = isDeprecated(model);
    const frontmatter = [
      `sidebar_position: ${deprecated ? 2 : 1}`,
      ...(deprecated
        ? ['sidebar_class_name: api-deprecated']
        : []),
    ];
    page.contents =
      `---\n${frontmatter.join('\n')}\n---\n\n` +
      page.contents.replace(/^# ~~(.+?)~~$/m, '# $1');
  });

  app.renderer.on(RendererEvent.BEGIN, (event) => {
    for (const reflection of Object.values(event.project.reflections)) {
      reorder(reflection.children);
      for (const group of reflection.groups ?? []) {
        reorder(group.children);
        for (const category of group.categories ?? []) reorder(category.children);
      }
      for (const category of reflection.categories ?? []) reorder(category.children);
    }
  });
}
