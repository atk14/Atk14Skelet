{*
 * Configuration of the Markdown block editor for this project, from MD_BLOCK_EDITOR_CONFIG (config/settings.php):
 *   window.mdBlockEditorConfig = { breakpoints: { sm: 576, md: 768, lg: 992, xl: 1200 } }
 * Read by md_row_layout.js and layout_designer.js (widths of columns per breakpoint) and css_designer.js (@media tabs).
 * Translations of the UI are elsewhere (_md_block_editor_texts.tpl, the editor_modals templates).
 *}
<script>
	window.mdBlockEditorConfig = {!$smarty.const.MD_BLOCK_EDITOR_CONFIG|to_json};
</script>
