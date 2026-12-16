{*
 * Border, rounded corners and shadow of a block in the inspector of the block view,
 * see public/admin/scripts/utils/border_editor.js
 *
 * The classes written by the panel: a project with other utility classes overrides this template, e.g. Bootstrap 5:
 *   sides: { all: "border", top: "border-top", right: "border-end", bottom: "border-bottom", left: "border-start" },
 *   noSides: { all: "border-0", top: "border-top-0", right: "border-end-0", bottom: "border-bottom-0", left: "border-start-0" },
 *   extra: [ { name: "white", value: "#fff", border: "border-white" }, { name: "black", value: "#000", border: "border-black" } ],
 *   widths: { 1: "border-1", 2: "border-2", 3: "border-3", 4: "border-4", 5: "border-5" },
 *   radius: { none: "rounded-0", sm: "rounded-1", default: "rounded", lg: "rounded-3", pill: "rounded-pill", circle: "rounded-circle" }
 * A choice without a class (left out of a map) isn't offered. The colors are the palette of the colors panel
 * (_color_editor.tpl): the web's $theme-colors as border-{name}, the extra colors and MD_BLOCK_EDITOR_CONFIG["colors"]
 * (their "border" class; a color without it is written as border-color).
 *}
<script>
  window.borderEditorConfig = {
    sides: { all: "border", top: "border-top", right: "border-right", bottom: "border-bottom", left: "border-left" },
    noSides: { all: "border-0", top: "border-top-0", right: "border-right-0", bottom: "border-bottom-0", left: "border-left-0" },
    color: "border-{ldelim}name{rdelim}",
    extra: [
      { name: "white", value: "#fff", border: "border-white" },
      { name: "black", value: "#000", border: null }
    ],
    widths: {},
    radius: { none: "rounded-0", sm: "rounded-sm", default: "rounded", lg: "rounded-lg", pill: "rounded-pill", circle: "rounded-circle" },
    shadow: { none: "shadow-none", sm: "shadow-sm", default: "shadow", lg: "shadow-lg" }
  };
</script>

<template id="border_editor">
  <div class="md-inspector__section border-editor">
    <div class="md-inspector__section-title">{t}Border and shadow{/t}</div>
    <div class="border-editor__line mb-2">
      <div>
        <div class="form-label js--sides-label">{t}Border{/t}</div>
        <div class="btn-group btn-group-sm js--sides" role="group">
          <button type="button" class="btn btn-outline-secondary" data-side="all" title="{t}All sides{/t}" aria-label="{t}All sides{/t}" aria-pressed="false"><span class="border-editor__icon border-editor__icon--all" aria-hidden="true"></span></button>
          <button type="button" class="btn btn-outline-secondary" data-side="top" title="{t}Top{/t}" aria-label="{t}Top{/t}" aria-pressed="false"><span class="border-editor__icon border-editor__icon--top" aria-hidden="true"></span></button>
          <button type="button" class="btn btn-outline-secondary" data-side="right" title="{t}Right{/t}" aria-label="{t}Right{/t}" aria-pressed="false"><span class="border-editor__icon border-editor__icon--right" aria-hidden="true"></span></button>
          <button type="button" class="btn btn-outline-secondary" data-side="bottom" title="{t}Bottom{/t}" aria-label="{t}Bottom{/t}" aria-pressed="false"><span class="border-editor__icon border-editor__icon--bottom" aria-hidden="true"></span></button>
          <button type="button" class="btn btn-outline-secondary" data-side="left" title="{t}Left{/t}" aria-label="{t}Left{/t}" aria-pressed="false"><span class="border-editor__icon border-editor__icon--left" aria-hidden="true"></span></button>
        </div>
      </div>
      <div>
        <div class="form-label js--width-label">{t}Width{/t}</div>
        <div class="js--width" role="group">
          <input type="text" class="form-control form-control-sm border-editor__width js--width-input" placeholder="1px" autocomplete="off" spellcheck="false" aria-label="{t}Border width{/t}" title="{t}E.g. 2px; a number is in pixels{/t}">
        </div>
      </div>
    </div>
    <div class="form-label js--color-label">{t}Border color{/t}</div>
    <div class="color-editor__colors mb-2 js--color" role="group">
      <button type="button" class="color-editor__swatch color-editor__swatch--none js--none" data-color="" title="{t}No color{/t}" aria-label="{t}No color{/t}" aria-pressed="false"></button>
      <div class="clr-field color-editor__custom js--custom">
        <button type="button" tabindex="-1" aria-hidden="true"></button>
        <input type="text" class="form-control form-control-sm" data-coloris spellcheck="false" autocomplete="off" placeholder="{t}Custom{/t}" aria-label="{t}Custom border color{/t}">
      </div>
    </div>
    <div class="border-editor__selects">
      <div>
        <div class="form-label js--radius-label">{t}Rounded corners{/t}</div>
        <div class="js--radius" role="group">
          <select class="custom-select custom-select-sm js--radius-select" aria-label="{t}Rounded corners{/t}">
            <option value="">{t}Inherited{/t}</option>
            <option value="none">{t}None{/t}</option>
            <option value="sm">{t}Small{/t}</option>
            <option value="default">{t}Normal{/t}</option>
            <option value="lg">{t}Large{/t}</option>
            <option value="pill">{t}Pill{/t}</option>
            <option value="circle">{t}Circle{/t}</option>
          </select>
        </div>
      </div>
      <div>
        <div class="form-label js--shadow-label">{t}Shadow{/t}</div>
        <div class="js--shadow" role="group">
          <select class="custom-select custom-select-sm js--shadow-select" aria-label="{t}Shadow{/t}">
            <option value="">{t}Inherited{/t}</option>
            <option value="none">{t}None{/t}</option>
            <option value="sm">{t}Small{/t}</option>
            <option value="default">{t}Normal{/t}</option>
            <option value="lg">{t}Large{/t}</option>
          </select>
        </div>
      </div>
    </div>
  </div>
</template>
