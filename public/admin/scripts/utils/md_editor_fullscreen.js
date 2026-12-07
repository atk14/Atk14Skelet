/**
 * Esc leaves the fullscreen of a Markdown editor (bootstrap-markdown-editor's "Fullscreen" button).
 *
 * Esc means "leave the fullscreen" only when nothing else in the page wants it, so the inner things are closed first
 * and the fullscreen is left by the next Esc:
 * - an Esc handled by something else is skipped (preventDefault(): cancelling the edit of a block, deselecting
 *   a block, closing a menu of the block view, a Bootstrap dropdown, Ace's search box...);
 * - nothing happens while a dialog (<dialog open>, see dialog.js) or a Bootstrap modal is open, or a dropdown menu is shown;
 * - nothing happens in a form field (an inspector's input, a select...) except Ace's text input (the "Code" view);
 * - nor while an IME composition is in progress, or when the key is held down.
 *
 * The fullscreen is left by a click on the editor's "Fullscreen" button, so bootstrap-markdown-editor's state stays right
 * and the page scrolls back to where it was (see md_editor_resizer.js).
 *
 *   UTILS.MDEditorFullscreen.init(); // once per page, safe to call again
 */
window.UTILS = window.UTILS || { };

window.UTILS.MDEditorFullscreen = class {

  static init() {
    let self = window.UTILS.MDEditorFullscreen;
    if ( self.initialized ) {
      return;
    }
    self.initialized = true;
    // bubbling at the document: handlers inside the editor (and Bootstrap's dropdowns, bound earlier) come first
    document.addEventListener( "keydown", e => self.onKeyDown( e ) );
  }

  static onKeyDown( e ) {
    if ( e.key !== "Escape" || e.defaultPrevented || e.repeat || e.isComposing || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey ) {
      return;
    }
    let container = document.querySelector( ".md-container.md-fullscreen" );
    if ( !container || window.UTILS.MDEditorFullscreen.isBusy( e.target ) ) {
      return;
    }
    let button = container.querySelector( ".md-toolbar [data-btn='fullscreen']" );
    if ( button ) {
      e.preventDefault();
      button.click();
    }
  }

  /**
   * Something else owns the Esc: an open dialog or modal, a shown dropdown, a form field
   * @param {EventTarget} target
   * @returns {Boolean}
   */
  static isBusy( target ) {
    if ( document.querySelector( "dialog[open], .modal.show, .dropdown-menu.show" ) ) {
      return true;
    }
    let el = target instanceof Element ? target : null;
    if ( el && el.closest( "input, select, textarea, [contenteditable]:not([contenteditable=false])" ) && !el.closest( ".ace_editor" ) ) {
      return true;
    }
    return false;
  }
};
