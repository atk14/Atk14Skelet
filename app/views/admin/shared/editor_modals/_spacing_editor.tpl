{*
 * Padding and margin of a block in the inspector of the block view (a box model),
 * see public/admin/scripts/utils/spacing_editor.js
 *
 * The letters of the classes written by the panel (property, side, breakpoint, step, e.g. pt-md-3):
 * a project with other utility classes overrides this template, e.g. Bootstrap 5:
 * sides: { top: "t", right: "e", bottom: "b", left: "s", x: "x", y: "y" }, and negative: null
 * unless $enable-negative-margins is on. The steps come from the web's $spacers
 * (public/admin/styles/md_preview_content.scss), the breakpoints from MD_BLOCK_EDITOR_CONFIG.
 *}
<script>
  window.spacingEditorConfig = {
    properties: { padding: "p", margin: "m" },
    sides: { top: "t", right: "r", bottom: "b", left: "l", x: "x", y: "y" },
    negative: "n",
    auto: true
  };
  window.spacingEditorTexts = {
    allWidths: "{t escape=javascript}All{/t}",
    fromWidth: "{t escape=javascript}from %s px{/t}",
    inherited: "{t escape=javascript}Inherited from %s{/t}",
    inline: "{t escape=javascript}A custom value (an inline style) applies at all widths, set it in All{/t}",
    none: "{t escape=javascript}None{/t}",
    invalid: "{t escape=javascript}Not a valid value: a step, or a custom value (e.g. 12px) in All{/t}"
  };
</script>

<template id="spacing_editor">
  <div class="md-inspector__section spacing-editor">
    <div class="md-inspector__section-title">{t}Spacing{/t}</div>
    <div class="btn-group btn-group-sm spacing-editor__breakpoints js--breakpoints" role="group" aria-label="{t}Width of the screen{/t}"></div>
    <div class="spacing-editor__box spacing-editor__box--margin">
      <div class="spacing-editor__label">
        <span class="js--margin-label">{t}Margin{/t}</span>
        <button type="button" class="spacing-editor__lock js--lock" data-property="margin" title="{t}The same on all sides{/t}" aria-label="{t}The same margin on all sides{/t}" aria-pressed="false"><span class="fa-solid fa-link" aria-hidden="true"></span></button>
      </div>
      <div class="spacing-editor__top"><input type="text" class="spacing-editor__input" data-property="margin" data-side="top" autocomplete="off" spellcheck="false"></div>
      <div class="spacing-editor__left"><input type="text" class="spacing-editor__input" data-property="margin" data-side="left" autocomplete="off" spellcheck="false"></div>
      <div class="spacing-editor__box spacing-editor__box--padding">
        <div class="spacing-editor__label">
          <span class="js--padding-label">{t}Padding{/t}</span>
          <button type="button" class="spacing-editor__lock js--lock" data-property="padding" title="{t}The same on all sides{/t}" aria-label="{t}The same padding on all sides{/t}" aria-pressed="false"><span class="fa-solid fa-link" aria-hidden="true"></span></button>
        </div>
        <div class="spacing-editor__top"><input type="text" class="spacing-editor__input" data-property="padding" data-side="top" autocomplete="off" spellcheck="false"></div>
        <div class="spacing-editor__left"><input type="text" class="spacing-editor__input" data-property="padding" data-side="left" autocomplete="off" spellcheck="false"></div>
        <div class="spacing-editor__content"></div>
        <div class="spacing-editor__right"><input type="text" class="spacing-editor__input" data-property="padding" data-side="right" autocomplete="off" spellcheck="false"></div>
        <div class="spacing-editor__bottom"><input type="text" class="spacing-editor__input" data-property="padding" data-side="bottom" autocomplete="off" spellcheck="false"></div>
      </div>
      <div class="spacing-editor__right"><input type="text" class="spacing-editor__input" data-property="margin" data-side="right" autocomplete="off" spellcheck="false"></div>
      <div class="spacing-editor__bottom"><input type="text" class="spacing-editor__input" data-property="margin" data-side="bottom" autocomplete="off" spellcheck="false"></div>
    </div>
    <div class="spacing-editor__menu js--menu" role="listbox"></div>
  </div>
</template>
