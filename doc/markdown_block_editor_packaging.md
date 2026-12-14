# Markdown block editor – packaging proposal

How to distribute the Markdown block editor (branch `feature/superedit_inspector`) to derived projects as a package, under one constraint: **a project without the package installed must work exactly like the current `develop`.**

What the branch changes is listed in [markdown_block_editor_changes.md](markdown_block_editor_changes.md); how the editor works is in [markdown_block_editor.md](markdown_block_editor.md). This document refers to the "Belongs to" column and the "Coupling points" of the former.

## The idea

The project keeps only **hooks**: small, conditional places that do nothing without the package and leave the behavior of `develop`. Installing the package is the only switch; there is no setting to forget.

The work splits into four parts:

1. Generic, backward-compatible changes go to `develop` directly (they make sense without the editor).
2. The editor itself goes to a Composer package.
3. The project gets hooks that activate the package when it is installed.
4. Project-specific add-ons (iobjects, link lists, preview styles) stay in the project and are built/rendered only with the package.

## Composer, not npm

Recommended: **one Composer package**, e.g. `atk14/markdown-block-editor`.

- The PHP/Smarty side (dialog templates, UI texts, the configuration of URLs, settings) can't go into an npm package, and the JS doesn't work without it. A Composer package can carry both, including JS and SCSS.
- One package means one version: the contract between JS and templates (ids of dialogs, `<template>`s, `window.*Texts`, the JSON of `transform_batch`) can't drift apart (coupling point 2).
- It's how ATK14 already ships front-end parts: `atk14/drink-markdown` has `src/app/helpers`, `src/app/views` and `src/public/styles`, `yarri/markdown-manual.mdbook` has `src/public`; projects link them by symlinks into `app/` and `public/`.
- Gulp reads files from `vendor/` as easily as from `node_modules/`; the editor's only npm dependency of its own is Coloris (`@melloware/coloris`, custom colors in the inspector), a devDependency in the project's `package.json` like the others (Sortable, Ace…), and the colors panel works without it as a plain text field.

npm would make sense only if the JS were ever used outside ATK14. Even then it would be a second package next to the Composer one, not a replacement.

## 1. Into `develop` directly

Changes that are harmless without the editor and remove hooks from the package. All of them keep `develop`'s behavior where nothing uses them.

| What | Why it can go to `develop` |
|---|---|
| `style` for `[tabs]` and `[collapse*]`, `class` for `[collapse]`, titles not wrapped in `<p>`, tab names parsed by `parseParams()` | Shortcode fixes, useful on their own. |
| Debug output removed from `_linklist.tpl` | A fix. |
| `admin_menu_disabled` in `function.admin_menu.php` | Does nothing unless set. |
| `transform_batch` in `api/markdown_controller.php` (+ `_transform()`, `editor_preview`, its forms) | A new endpoint; the existing `transform` is unchanged. Keeping it in the project avoids shipping a controller in the package. |
| `data-block_shortcodes`, `data-function_shortcodes` in `MarkdownField` | Extra data attributes, ignored without the editor. Requires `atk14/drink-markdown ^0.8.12` in `composer.json`. |
| `api/iobjects` (+ form) and the redirect in `admin/iobjects_controller.php`'s `edit` | A new endpoint and a fix of a broken link. |
| `md_editor_resizer.js`, `initialize_markdon_editors.js` | Backward compatible (skipping textareas that already have an editor, block view support that is a no-op without block views). |
| `edit_form_replacer.js` + the `edit.xhr.tpl` changes | Optional; keeps the Code view's cursor and undo on save even without the block view. If not taken, `edit.xhr.tpl` gets a hook instead (see below). |
| `[spacer]` (`function.drink_shortcode__spacer.php`, `_spacer.tpl`) | Better upstream in `atk14/drink-markdown`, like `style` for `[row]`/`[col]` was; until then in `develop`. |

## 2. The package

Layout follows `atk14/drink-markdown`:

```
markdown-block-editor/
  composer.json                 # requires atk14/drink-markdown ^0.8.12
  src/lib/md_block_editor.php   # class MdBlockEditor (detection, JS config)
  src/app/views/admin/shared/md_block_editor/
    _texts.tpl                  # window.mdBlockEditorTexts
                                # + window.mdBlockEditorConfig
    _modals.tpl                 # renders all generic dialogs below
    editor_modals/*.tpl         # dialogs and inspector <template>s
  src/public/admin/scripts/     # md_*.js, dialog.js, designers, editors
                                # (incl. the new layout_designer.js)
  src/public/admin/styles/      # _md_block_editor.scss, _dialog.scss,
                                # designers' partials, editor parts of
                                # _forms.scss, _dark_mode.scss, _nav-login.scss
  src/public/admin/images/icon-tabs.svg
  gulp/                         # file list in the right order, fa_icons.json task
  test/js/                      # Node.js tests (no dependencies)
  doc/                          # markdown_block_editor.md
```

`MdBlockEditor` (autoloaded by Composer's classmap) does two things:

- its existence is the switch: `class_exists("MdBlockEditor")`;
- it builds the configuration for JS, so no URL is hardcoded anymore (coupling point 1): `transform_batch`, `iobjects` API, the "Edit object" link, the icon, `fa_icons.json`, Ace's `basePath` – via `Atk14Url::BuildLink()` into `window.mdBlockEditorConfig`, rendered by `_texts.tpl`.

The SCSS is compiled by the project, not shipped as CSS: it needs the project's Bootstrap variables (`$modal-*`, colors) and dark mode.

## 3. Hooks in the project

All live in Atk14Skelet's `develop` and flow downstream. Without the package each of them falls back to what `develop` does today.

| Place | Hook |
|---|---|
| `config/settings.php` | `definedef("MD_BLOCK_EDITOR_ENABLED", class_exists("MdBlockEditor"));` – also lets a project turn the installed editor off. |
| `gulpfile-admin.js` | `fs.existsSync("vendor/atk14/markdown-block-editor")`: if yes, a separate bundle `public/admin/dist/scripts/md_block_editor.min.js` (package scripts + project add-ons) and `public/admin/dist/styles/md_block_editor.css` (from the project's entry SCSS), `fa_icons.json` generated, and `layout_designer.js` taken from the package instead of the project's old one. If not, the build is exactly `develop`'s. |
| `public/admin/styles/md_block_editor.scss` | Entry file in the project: the project's variables and Bootstrap mixins, then the package's partials, then the project's add-ons (`_iobject_inserter.scss`). Compiled only by the task above. |
| `app/layouts/admin/default.tpl` | `{if constant("MD_BLOCK_EDITOR_ENABLED")}`: the `<link>` and `<script>` of the bundle and `{render partial="admin/shared/md_block_editor/texts"}`. |
| `app/views/admin/shared/_editor_modals.tpl` | With the editor: the package's `_modals.tpl` plus the project's dialogs (object picker, link list). Without it: the old `{render partial="admin/shared/layout_designer"}`. Edit templates render this partial instead of the layout designer. |
| `public/admin/scripts/application.js` | `if ( UTILS.MDBlockEditor ) { /* editor init */ } else { /* develop's init */ }` |
| `app/views/admin/*/edit.xhr.tpl` | `UTILS.EditFormReplacer ? UTILS.EditFormReplacer.replace( … ) : $form.replaceWith( … )` – unless `edit_form_replacer.js` went to `develop` (part 1). |

A `{render partial}` inside a false `{if}` is never evaluated, so the missing package templates don't break anything.

Symlinks into `vendor/` (as with `slug-field` or `drink-markdown`) are needed only for the templates in `app/views/admin/shared/md_block_editor`. They are committed **only in projects that install the package**; Atk14Skelet's `develop` has none, so there are no dangling links without the package.

## 4. What stays in the project

Parts that depend on the project's models or web styles. They register themselves into the editor (`MDEditorInserts`), and the hooks above build or render them only with the package:

- the object picker: `iobject_inserter.js`, `_iobject_inserter.scss`, `_iobject_inserter_modal.tpl` (iobjects are an Atk14Skelet thing, not an editor thing);
- the link list dialog template (`LinkList::FindAll()`); its JS is generic and goes to the package;
- `md_preview_content.scss`, the content of previews compiled with the web's variables and styles (with `_md_preview.scss`, the frame of previews);
- `test/js/export_markdown_sources` and the PHP tests of the endpoints from part 1.

## Installing in a derived project

1. `composer require atk14/markdown-block-editor`
2. Create the symlink(s) for the package templates and commit them.
3. `gulp admin` (the bundle is built because the package is present).
4. Optionally add the project's own designers to `MDEditorInserts` and their dialogs to `_editor_modals.tpl`.

Upgrading is `composer update atk14/markdown-block-editor` + `gulp admin`. The JS and the templates always come in the same version.

## Verifying "works without the package"

This constraint breaks easily and silently, so it deserves an automated check:

- a run without the package (`composer remove` in a copy, or simply hiding `vendor/atk14/markdown-block-editor`): `gulp admin`, `./scripts/run_all_tests`, and a controller test opening `admin/articles/edit` that asserts the old layout designer is there and no block editor script is included;
- the same run with the package, asserting the opposite.

## Open questions

- **Where the editor is developed.** In the package's repository, tested in Atk14Skelet through a Composer path repository on the developer's machine (not committed to `develop`), or in a branch of Atk14Skelet that requires the package.
- **Who takes the package downstream.** If Atk14Catalog or Atk14Eshop should have the editor by default, they require the package and commit the symlinks; Atk14Skelet stays without it.
- **Translations.** The UI strings are `{t}` in the package's templates; the package needs its own locale files, or the strings move to JS with a project-provided translation table.
- **Browser support.** The editor needs native `<dialog>`, CSS `@scope` and ES2022 class fields; worth stating in the package's README.
