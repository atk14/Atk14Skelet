{*
 * A switch stretching a block ([div], [row]) across the whole width of the viewport in the inspector of the block view,
 * see public/admin/scripts/utils/full_width_editor.js
 *
 * Shown only when the web's layout can do it: MD_BLOCK_EDITOR_CONFIG["full_width"] (config/settings.php).
 *}
<template id="full_width_editor">
  <div class="md-inspector__section full-width-editor">
    <div class="custom-control custom-switch">
      <input type="checkbox" class="custom-control-input js--full-width">
      <label class="custom-control-label js--full-width-label">{t}Full width of the screen{/t}</label>
    </div>
    <p class="md-inspector__note mt-1 mb-0">{t}Adds the class{/t} <code class="js--full-width-class"></code></p>
  </div>
</template>
