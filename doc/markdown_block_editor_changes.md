# Markdown block editor – changes against `develop`

What the branch `feature/superedit_inspector` adds to Atk14Skelet compared to `develop` (`git diff develop feature/superedit_inspector`, as of commit `b788242`, after `develop` was merged in, so the difference is the editor only): 113 files, 75 added, 37 modified, 1 removed. It's meant as a base for deciding how to distribute the editor to derived projects (a Composer package, an npm package, or both).

How the editor works is described in [markdown_block_editor.md](markdown_block_editor.md); this document only lists what was changed and where.

The column **Belongs to** is a proposal for packaging:

- **editor** – generic, no knowledge of the project (a package candidate);
- **editor/PHP** – generic, but PHP or a Smarty template (can't be in an npm package);
- **project** – tied to Atk14Skelet's models or admin (iobjects, link lists, admin layout, the initialization), stays in the project or becomes a documented integration step;
- **fix** – an improvement of an existing skeleton file, useful regardless of the editor.

## In short

- The admin Markdown editor (`MarkdownField`, bootstrap-markdown-editor + Ace) gets a third view, **Blocks** (now the default): the text split into blocks rendered by the server, edited in place, moved by drag & drop, container shortcodes as nested blocks, undo/redo shared with the Code view, an **inspector** beside the blocks in wide/fullscreen layouts.
- **Designers** (dialogs and inspector panels) for shortcodes: `[row]`/`[col]`, `[tabs]`, `[div]`, `[collapse]`, `[linklist]`, `[spacer]`, Custom CSS blocks, iobjects, Font Awesome icons; a typography panel, a colors panel (web's palette as classes, custom colors via Coloris), a spacing panel (padding/margin box model per breakpoint); shared class/style editors.
- **Server side:** batch rendering of blocks (`api/markdown/transform_batch`), the shortcode lists for the tokenizer (`MarkdownField`), a new `[spacer]` shortcode, `style` for `[tabs]` and `[collapse*]`, an iobjects API for the object picker.
- Saving keeps the editors (view, cursor, undo history, fullscreen) instead of replacing the whole form; save buttons and Ctrl+S in the fullscreen; Esc leaves the fullscreen.
- Native `<dialog>` instead of Bootstrap modals for all designers.

## JavaScript – the block view and its models

All new, in `public/admin/scripts/utils/`. The models have no DOM and are tested in Node.js.

| File | Change | Belongs to |
|---|---|---|
| `md_block_editor.js` | The block view (`UTILS.MDBlockEditor`): rendering blocks via `transform_batch`, editing in place, block menu, drag & drop (SortableJS), clipboard, undo/redo through Ace, the inspector (incl. the block type of text blocks), selecting the outer block, tabs of nested containers side by side. Hardcoded URLs: `/api/<lang>/markdown/transform_batch/`, `/admin/<lang>/iobjects/edit/` (the "Edit object" link of iobject blocks). | editor |
| `md_block_convert.js` | **New.** Converting text blocks (paragraph, heading H1–H6, quote, bulleted/numbered list, code block) to another type without losing anything; used by "Block type" in the inspector and "Convert to…" of the block's menu. Wrapping a block in a `[div]` ("Wrap in [div]" of the block's menu; not Custom CSS and link definitions). | editor |
| `md_block_tokenizer.js` | Splits a source into blocks (incl. the tree of container shortcodes) and joins them back losslessly; heading levels and attributes. | editor |
| `md_shortcodes.js` | Finds shortcode tags, pairs them, parses params like DrInk Markdown, builds opening tags. | editor |
| `md_row_layout.js` | Column widths of `[row]`/`[col]` per breakpoint from Bootstrap classes and back. | editor |
| `md_tabs_model.js`, `md_collapse_model.js`, `md_css_model.js` | Models of `[tabs]`, `[collapse]` and a Custom CSS block (`<style>`) changed without touching the content. | editor |
| `md_preview_styles.js` | `<style>` in a preview scoped to the preview (`@scope`), so custom CSS doesn't leak into the admin; the configured background (`applyBackground()`); responsive classes of the rendered content renamed for the container queries of `md_preview_content.scss` (`adaptClasses()`, `pl-md-5` → `pl-cq-md-5`). | editor |
| `md_editor_inserts.js` | Registry of insertable things/designers: fills the "Insert" dropdown and the "Add block" menu (only blocks allowed by `MD_BLOCK_EDITOR_CONFIG["blocks"]`, `blockAllowed()`), finds the editor of a block. | editor |
| `md_editor_toolbar_helper.js` | Buttons, dropdowns and the "Blocks" view button in bootstrap-markdown-editor's toolbar. | editor |
| `md_editor_save_buttons.js` | The form's save buttons copied into the fullscreen toolbar, Ctrl+S. | editor |
| `md_editor_fullscreen.js` | Esc leaves the fullscreen (only when nothing else used the Esc). | editor |
| `edit_form_replacer.js` | `UTILS.EditFormReplacer.replace()`: an XHR response replaces the form around the MD editors, the editors are kept. | editor |
| `dialog.js` | `UTILS.Dialog`: native `<dialog>` helpers with fallbacks for Invoker Commands and `closedby`. | editor |
| `css_class_editor.js`, `inline_style_editor.js` | A class attribute as chips, a style attribute as rows of declarations (a property picked from the suggestions moves the focus to its value); used by all designers. | editor |
| `inspector_panel.js` | **New.** The common base of the inspector's panels (typography, colors, spacing, full width): the template lookup in `attach()`, the connection with the class/style editors (`onChange`), writing the result of the panel's static `apply()`. | editor |
| `typography_editor.js` | Typography panel (alignment, weight, italics) as classes; class map from `window.typographyEditorConfig`. | editor |
| `color_editor.js` | **New.** Colors panel (background, text) in the inspector of `[div]`, `[row]` and columns: swatches of the web's palette (white, black, `$theme-colors` read from `md_preview_content.scss`, the project's own colors from `MD_BLOCK_EDITOR_CONFIG["colors"]`) written as `bg-*`/`text-*` classes, custom colors (Coloris) as inline style; classes and extra colors from `window.colorEditorConfig`. Shows the contrast of text and background, a warning under 4.5:1 (WCAG AA). The swatch row is `ColorEditor.Swatches`, shared with the border panel. | editor |
| `spacing_editor.js` | **New.** Spacing panel in the inspector of `[div]`, `[row]` and columns: padding and margin as a box model per breakpoint; steps of the web's `$spacers` (read from `md_preview_content.scss`) written as Bootstrap utility classes (`pt-md-3`, fewest classes), custom values ("All" only) as inline style; class letters from `window.spacingEditorConfig`. A hovered or focused field highlights the block's margin/padding in the block view (event `mdinspector:highlight`, `MDBlockEditor.drawSpacingHighlight()`). | editor |
| `border_editor.js` | **New.** Border and shadow panel in the inspector of `[div]` and columns: sides (`border`, `border-top`…), color (the web's palette as `border-*`, custom as `border-color`), width (`border-width`; classes when the web has them), rounded corners, shadow; custom width/color as `!important` (Bootstrap's border classes are); classes from `window.borderEditorConfig`. | editor |
| `full_width_editor.js` | A switch "Full width of the screen" in the inspector of `[div]` and `[row]`, adds/removes the class from `MD_BLOCK_EDITOR_CONFIG["full_width"]`; shown only when enabled. | editor |

## JavaScript – designers

All new except `layout_designer.js`. Each registers itself in `MDEditorInserts`; most have an inspector (`inspect()`).

| File | Change | Belongs to |
|---|---|---|
| `layout_designer.js` | **Modified.** Converted to a native dialog and to the registry; edits an existing `[row]` keeping column content; inspector for the `[row]` and its columns (class, style, typography, colors, spacing). | editor |
| `tab_designer.js` | `[tabs]`: names, order, number of tabs. Hardcoded `/public/admin/dist/images/icon-tabs.svg`. | editor |
| `div_editor.js` | `[div]`: class and style (+ typography, colors, spacing). | editor |
| `collapse_designer.js` | `[collapse]`: title, link/button look, classes and style. | editor |
| `spacer_editor.js` | `[spacer]`: height as a slider and a unit (px, em, rem). | editor |
| `css_designer.js` | Custom CSS block: tabs per breakpoint or the whole CSS in Ace. | editor |
| `fa_iconpicker.js` | Font Awesome icon picker (inline insert). Reads `/public/admin/dist/data/fa_icons.json` generated by gulp. | editor |
| `linklist_inserter.js` | `[linklist]`: a link list, type, title, class, style. The JS is generic, the list of link lists comes from its template (`LinkList::FindAll()`). | editor + project template |
| `iobject_inserter.js` | Object picker: objects linked to the edited record (pictures, galleries, videos…), inserts their insert marks, swaps an object, updates outdated marks. Uses `/api/<lang>/iobjects/` and `/admin/<lang>/…`. | project |

## JavaScript – existing files changed

| File | Change | Belongs to |
|---|---|---|
| `public/admin/scripts/application.js` | `initializeEditors()`: the "Insert" dropdown, `MDBlockEditor.init()`, save buttons, Esc for the fullscreen, the resizer after the block views, construction of all designers (each only if its dialog is in the page). | project (integration) |
| `public/admin/scripts/utils/md_editor_resizer.js` | The block view shares the height of the editor; heights in the fullscreen are not remembered; the scroll position is restored after the fullscreen. | editor |
| `public/scripts/utils/initialize_markdon_editors.js` | Skips textareas that already have an editor (kept after a form replacement); the preview applies `MDPreviewStyles`. | editor (shared with the public site's script) |

## Styles

`public/admin/styles/`.

| File | Change | Belongs to |
|---|---|---|
| `_md_block_editor.scss` | **New.** The block view, toolbars and tabs of blocks, the inspector, nested lists, drag & drop. | editor |
| `_dialog.scss` | **New.** Native `<dialog>` styled like Bootstrap modals (`$modal-*` variables). | editor |
| `_css_class_editor.scss`, `_inline_style_editor.scss`, `_tabdesigner.scss`, `_css_designer.scss`, `_spacer_editor.scss`, `_fa_iconpicker.scss` | **New.** Styles of the designers. | editor |
| `_iobject_inserter.scss` | **New.** The object picker. | project |
| `_layout_designer.scss` | The designer as a dialog; columns in the inspector. | editor |
| `_md_preview.scss` | Applied to the block view too (`.md-preview, .md-blocks`); only the frame of previews now, the web's styles moved to `md_preview_content.scss`. | project |
| `_md_preview_grid.scss` | **Removed.** The grid emulated by container queries (hardcoded Bootstrap breakpoints) is replaced by the web's grid in `md_preview_content.scss`. | project |
| `md_preview_content.scss` | **New.** A stylesheet of its own (`md_preview_content.min.css`, linked in the admin layout) for the content of previews and the block view, compiled with the web's variables: Bootstrap (without root, reboot, forms) and the web's components nested under `.md-preview__viewport`, widths by container queries of the viewport (redefined breakpoint mixins; the grid and the utilities with marked responsive class names, `col-cq-md-6`), so colors, headings and links look like on the web; dark mode fixes of the content; the web's `$theme-colors` and `$spacers` as `:root` custom properties for the colors and spacing panels. It imports the web's styles, so it stays project-specific. | project |
| `_dark_mode.scss` | Dark mode for dialogs, the block view and Ace (selection, cursor). | editor (now inside the project's dark mode file) |
| `_forms.scss` | The save buttons in the fullscreen toolbar; the editor's sizing rules applied to the block view too. | editor |
| `_nav-login.scss` | Icons of dropdown items (`.dropdown-item__icon`, used by the "Insert" dropdown). | editor (placed in an unrelated file) |
| `application.scss` | Imports of the new partials. | project (integration) |

## PHP

| File | Change | Belongs to |
|---|---|---|
| `app/fields/markdown_field.php` | `data-block_shortcodes` and `data-function_shortcodes` on the textarea (from DrInk Markdown), the tokenizer needs them. | editor/PHP |
| `app/controllers/api/markdown_controller.php` | New `transform_batch` (many sources in one request); the rendering moved into `_transform()`; `editor_preview` disables admin menus in rendered objects. | editor/PHP |
| `app/forms/api/markdown/transform_batch_form.php` | **New.** Limits: max. 500 sources × 50,000 chars. | editor/PHP |
| `app/forms/api/markdown/transform_form.php` | New field `editor_preview`. | editor/PHP |
| `app/helpers/function.admin_menu.php` | Returns nothing while `admin_menu_disabled` is set (previews for the editor). | project (used by the controller above) |
| `app/helpers/function.drink_shortcode__spacer.php` + `app/views/shared/helpers/drink_shortcodes/_spacer.tpl` | **New** `[spacer height="2rem"]` → `div.spacer`; only px/em/rem numbers get into the style. | editor/PHP (a shortcode; could also go to drink-markdown) |
| `app/helpers/block.drink_shortcode__tabs.php` + `_tabs.tpl` | `style` param; tab names parsed by DrInk Markdown's `parseParams()` (escaped/single-quoted names work). | fix (upstream candidate) |
| `app/helpers/block.drink_shortcode__collapse*.php` + `_collapse*.tpl` | `style` (and `class` for `[collapse]`) params; the title is no longer wrapped in `<p>`. | fix (upstream candidate) |
| `app/helpers/block.drink_shortcode__linklist.php` + `_linklist.tpl` | Leftover debug output ("with images", "default") removed. | fix |
| `app/controllers/api/iobjects_controller.php` + `app/forms/api/iobjects/index_form.php` | **New.** `api/iobjects/?table_name=…&record_id=…`: objects linked to a record with insert marks and previews. Admin only. | project |
| `app/controllers/admin/iobjects_controller.php` | `edit` redirects to the iobject's own controller (`pictures/edit`, …). | project |

## Templates

| File | Change | Belongs to |
|---|---|---|
| `app/views/admin/shared/layout/_md_block_editor_texts.tpl` | **New.** UI strings of the block view (`window.mdBlockEditorTexts`). | editor/PHP |
| `app/views/admin/shared/editor_modals/*` | **New.** Dialogs and inspector `<template>`s of the designers, each with its `window.*Texts`; `_typography_editor.tpl`, `_color_editor.tpl`, `_spacing_editor.tpl` and `_border_editor.tpl` render their class maps. | editor/PHP |
| `editor_modals/_linklist_inserter_modal.tpl` | Lists link lists (`LinkList::FindAll()`). | project |
| `editor_modals/_iobject_inserter_modal.tpl` | Needs `iobjects_for` (the edited record). | project |
| `editor_modals/_layout_designer.tpl` | Moved from `app/views/admin/shared/_layout_designer.tpl` (**removed**), converted to a dialog. | editor/PHP |
| `app/views/admin/shared/_editor_modals.tpl` | **New.** Renders all dialogs; replaces `{render partial="admin/shared/layout_designer"}`. | project (integration) |
| `app/views/admin/{application,articles,pages}/edit.tpl`, `create_new.tpl` | Render `shared/editor_modals` (with `iobjects_for` where the record has iobjects; the generic `application/edit.tpl` decides by `$has_iobjects` from `TraitCrudActions`). | project (integration) |
| `app/views/admin/{articles,pages}/edit.xhr.tpl` | `UTILS.EditFormReplacer.replace()` instead of `$form.replaceWith()`. Every derived project's edit form with MD editors needs the same change. | project (integration) |
| `app/layouts/admin/default.tpl` | Renders `_md_block_editor_config.tpl` and `_md_block_editor_texts.tpl`; links `md_preview_content.min.css`. | project (integration) |

## Build, configuration, assets

| File | Change | Belongs to |
|---|---|---|
| `gulpfile-admin.js` | The new scripts in `applicationScripts` (order matters); task `generate-fa-icons-admin` (`fa_icons.json` from `@fortawesome/fontawesome-free` metadata) added to the build; `styles-admin` also compiles `md_preview_content.scss`; `scripts-admin` finishes when both bundles are written; Coloris (`@melloware/coloris`, a new devDependency in `package.json`) in `vendorScripts` and `vendorStyles`. | project (integration) |
| `config/settings.php` | `MD_BLOCK_EDITOR_CONFIG`: the project's configuration of the editor, `breakpoints` of the web's grid (the layout designer's widths per breakpoint, the Custom CSS block's tabs; keep them equal to the web's `$grid-breakpoints`) `full_width` (enabled, class name) and `background_color` (the background of the block view and the preview, an inline style; null = the web's `$body-bg`) and `colors` (the project's own colors for the colors and border panels, by name: a value, or with the web's utility classes) and `blocks` (the blocks the editor offers, `false` = not offered; existing blocks stay editable). Rendered as `window.mdBlockEditorConfig` by `app/views/admin/shared/layout/_md_block_editor_config.tpl` (**new**). | editor/PHP (setting) |
| `public/admin/images/icon-tabs.svg` | **New.** Icon of the tab designer. | editor |

## Tests and documentation

| File | Change | Belongs to |
|---|---|---|
| `test/js/run.js`, `test/js/tc_*.js` | **New.** Node.js tests (no dependencies) of the tokenizer, shortcodes, row layout, models, class/style editors, typography, colors, spacing, borders, full width, the panels' base, block conversions and wrapping; 117 tests. | editor |
| `test/js/check_tokenizer_roundtrip.js` | **New.** Checks that real texts survive `tokenize()` + `join()`. | editor |
| `test/js/export_markdown_sources` | **New.** Exports page/article texts from the database for the check above. | project |
| `test/controllers/api/tc_markdown.php`, `test/fields/tc_markdown_field.php`, `test/helpers/tc_drink_shortcode_{spacer,tabs,row,linklist}.php` | **New.** Tests of the PHP side. | editor/PHP (need a project's environment) |
| `test/controllers/api/tc_iobjects.php`, `test/controllers/admin/tc_iobjects.php` | **New.** Tests of the iobjects API. | project |
| `doc/markdown_block_editor.md`, `.pdf` | **New.** Documentation of the editor. | editor |
| `CLAUDE.md` | A pointer to the editor's documentation and to function shortcodes. | project |

## Outside the repository

- **atk14/drink-markdown ≥ 0.8.12:** `style` param of `[row]`/`[col]` (released upstream in 0.8.12; this repository uses 0.8.13 via symlinks `app/helpers/block.drink_shortcode__{row,col}.php` and their templates). `MarkdownField` calls `DrinkMarkdown::getBlockShortcodes()` and `getFunctionShortcodes()`. `composer.json` still requires `^0.8`; it should require `^0.8.12`.
- **npm:** no new dependencies; the editor uses what `develop` already has (`ace-builds`, `sortablejs`, `bootstrap-markdown-editor-4`, `swiper`, `@fortawesome/fontawesome-free` with its metadata, Bootstrap 4).
- **Browser:** native `<dialog>`, CSS `@scope` and container queries (widths of previews), ES2022 class fields (`static x = …`); `dialog.js` has fallbacks for Invoker Commands and `closedby`.

## Coupling points to solve when packaging

What ties the generic editor to this project today:

1. **Hardcoded URLs** in JS: `/api/<lang>/markdown/transform_batch/`, `/api/<lang>/markdown/transform/` (public `initialize_markdon_editors.js`), `/admin/<lang>/iobjects/edit/`, `/api/<lang>/iobjects/`, `/public/admin/dist/images/icon-tabs.svg`, `/public/admin/dist/data/fa_icons.json`, Ace's `basePath` `/public/dist/scripts/ace/`.
2. **The contract between JS and PHP/templates:** `data-block_shortcodes`/`data-function_shortcodes`, the JSON of `transform_batch`, ids and classes of dialogs and `<template>`s, `window.*Texts` and `window.*Config` objects. With JS in an npm package and templates in the project, these must be versioned together.
3. **The initialization** in `application.js` and the list of scripts in `gulpfile-admin.js` (order matters).
4. **Project-specific parts** that register into the editor: the object picker (iobjects), the link list template (`LinkList`), `admin_menu` disabling, `md_preview_content.scss`.
5. **`edit.xhr.tpl`** of every form with MD editors must use `UTILS.EditFormReplacer.replace()`.
6. **Translations:** new UI strings are in `{t}` in the templates; Czech translations haven't been added yet.
