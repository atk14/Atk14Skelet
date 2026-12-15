{*
 * Background and text color of a block in the inspector of the block view,
 * see public/admin/scripts/utils/color_editor.js
 *
 * The palette is white, black (extra) and the web's $theme-colors (read from
 * public/admin/styles/md_preview_content.scss). A color is written as a utility class made by classes
 * ({name} is the color's name); an extra color with null instead of a class is written as an inline style
 * (background-color, color) with its value, with false it isn't offered. A project with other utility classes
 * (e.g. Bootstrap 5: bg-black, text-black) overrides this template. Custom colors are written as an inline style.
 * The project's own colors are configured in MD_BLOCK_EDITOR_CONFIG["colors"] (config/settings.php), not here.
 *}
<script>
  window.colorEditorConfig = {
    classes: { background: "bg-{ldelim}name{rdelim}", text: "text-{ldelim}name{rdelim}" },
    extra: [
      { name: "white", value: "#fff", background: "bg-white", text: "text-white" },
      { name: "black", value: "#000", background: null, text: null }
    ]
  };
</script>

<template id="color_editor">
  <div class="md-inspector__section color-editor">
    <div class="md-inspector__section-title">{t}Colors{/t}</div>
    <div class="form-label js--background-label">{t}Background{/t}</div>
    <div class="color-editor__colors mb-2 js--background" role="group">
      <button type="button" class="color-editor__swatch color-editor__swatch--none js--none" data-color="" title="{t}No color{/t}" aria-label="{t}No color{/t}" aria-pressed="false"></button>
      <div class="clr-field color-editor__custom js--custom">
        <button type="button" tabindex="-1" aria-hidden="true"></button>
        <input type="text" class="form-control form-control-sm" data-coloris spellcheck="false" autocomplete="off" placeholder="{t}Custom{/t}" aria-label="{t}Custom background color{/t}">
      </div>
    </div>
    <div class="form-label js--text-label">{t}Text{/t}</div>
    <div class="color-editor__colors js--text" role="group">
      <button type="button" class="color-editor__swatch color-editor__swatch--none js--none" data-color="" title="{t}No color{/t}" aria-label="{t}No color{/t}" aria-pressed="false"></button>
      <div class="clr-field color-editor__custom js--custom">
        <button type="button" tabindex="-1" aria-hidden="true"></button>
        <input type="text" class="form-control form-control-sm" data-coloris spellcheck="false" autocomplete="off" placeholder="{t}Custom{/t}" aria-label="{t}Custom text color{/t}">
      </div>
    </div>
  </div>
</template>
