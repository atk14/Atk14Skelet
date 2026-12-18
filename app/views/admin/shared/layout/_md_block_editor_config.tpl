{*
 * Configuration of the Markdown block editor for this project, from MD_BLOCK_EDITOR_CONFIG (config/settings.php):
 *   window.mdBlockEditorConfig = {
 *     breakpoints: { sm: 576, md: 768, lg: 992, xl: 1200 },
 *     full_width: { enabled: false, class: "fullwidth" },
 *     background_color: null,
 *     colors: { cream: "#f5ecd7", "brand-light": { value: "#fde8ea", background: "bg-brand-light", text: false } },
 *     blocks: { heading: true, table: false, custom_css: false, ... }
 *   }
 * breakpoints are read by md_row_layout.js and layout_designer.js (widths of columns per breakpoint) and css_designer.js (@media tabs);
 * full_width says whether the web's layout can stretch a block across the whole viewport, and by which class;
 * background_color is the background of the block view and the preview (md_preview_styles.js, applyBackground());
 * colors are the project's own colors for backgrounds, texts and borders in the inspector (color_editor.js, colors()); an empty
 * PHP array is rendered as [] and taken as no colors;
 * blocks says which blocks are offered (MDEditorInserts.blockAllowed(): false = not offered, a missing one is).
 * Translations of the UI are elsewhere (_md_block_editor_texts.tpl, the editor_modals templates).
 *}
<script>
	window.mdBlockEditorConfig = {!$smarty.const.MD_BLOCK_EDITOR_CONFIG|to_json};
</script>
