/**
 * Registry of things insertable into MD editors (tabs, link lists...), usually built in a modal by a designer.
 * Every item is registered once and appears in:
 *
 * - the "Insert" dropdown of every MD editor toolbar: the code is inserted at the cursor
 *   ("Code" view), into the edited block or as a new block (block view, see md_block_editor.js),
 * - the "Add block" menu of the block view (items with inline: false),
 * - the block view's edit button of a block the item can edit (items with parse and shortcode, or blockType).
 *
 * Usage:
 *
 *   UTILS.MDEditorInserts.register( {
 *     name: "tabs",                                 // unique id
 *     text: "<span class=\"fas fa-folder\"></span> Tabs", // menu item innerHTML
 *     title: "Tabs",
 *     modal: "#tabdesigner_modal",                  // a <dialog> (or a Bootstrap modal) shown by run(), closing it without saving cancels
 *     inline: false,                                // true: a piece of text (e.g. an icon), not a block
 *     block: "tabs",                                // the block's name in MD_BLOCK_EDITOR_CONFIG["blocks"]; a block switched off
 *                                                   // there isn't offered (Insert, "Add block"), existing ones stay editable
 *     shortcode: "tabs",                            // optional, blocks of this shortcode can be edited (or blockType: "iobject")...
 *     parse: raw => model || null,                  // ...when parse() understands them
 *     open: ( { raw, save } ) => { ... save( code ); }, // fills the modal; raw is null when inserting
 *     inspect: ( container, { raw, change } ) => true,   // optional: settings of the block in the block view's inspector,
 *                                                       // calls change( code ) on every change (change( code, { immediate: true } )
 *                                                       // for a step applied at once, e.g. a removed item; with render: true
 *                                                       // the inspector is rendered again from the new source), returns false when it can't;
 *                                                       // options have edit() (opens the dialog) and selectPart( index ) too
 *     inspectChild: ( container, { raw, index, change } ) => true, // optional: settings of a part of a container block
 *                                                       // (e.g. a column of [row]), raw is the container's source
 *   } );
 *
 *   UTILS.MDEditorInserts.run( item, { raw: null, onSave: code => { ... }, onCancel: () => { ... } } );
 *
 * Dependencies: md_editor_toolbar_helper.js, dialog.js, Ace (via bootstrap-markdown-editor)
 */
window.UTILS = window.UTILS || { };

window.UTILS.MDEditorInserts = class {

  static registeredItems = [];

  /**
   * Registers an item (replaces an item of the same name) and adds it to the "Insert" dropdown
   * of every MD editor toolbar. Safe to call again, e.g. after a form is replaced.
   * @param {Object} item
   */
  static register( item ) {
    let items = window.UTILS.MDEditorInserts.registeredItems;
    let i = items.findIndex( it => it.name === item.name );
    if ( i >= 0 ) {
      items[ i ] = item;
    } else {
      items.push( item );
    }
    // the block view marks the blocks the item edits (see MDBlockEditor.markInspectable())
    document.dispatchEvent( new CustomEvent( "mdeditorinserts:register", { detail: item } ) );
    if ( !window.UTILS.MDEditorInserts.blockAllowed( item.block ) ) {
      return;
    }
    window.UTILS.MDEditorToolbarHelper.addToolbarDropdownItem( "insert_dropdown", {
      name: item.name,
      text: item.text,
      title: item.title,
      className: "",
      onClick: e => {
        window.UTILS.MDEditorInserts.insertInto( e.currentTarget.closest( ".md-container" ), item.name );
      },
    } );
  }

  /**
   * Whether a block is offered by the editor: MD_BLOCK_EDITOR_CONFIG["blocks"] (window.mdBlockEditorConfig.blocks),
   * a missing name is allowed, a paragraph always; only offering is affected, existing blocks stay editable
   * @param {String} name - e.g. "heading", "list", "div", "custom_css"; empty for an item that isn't a block (allowed)
   * @param {Object} config - optional, window.mdBlockEditorConfig by default
   * @returns {Boolean}
   */
  static blockAllowed( name, config ) {
    if ( !name || name === "paragraph" ) {
      return true;
    }
    config = config === undefined ? window.mdBlockEditorConfig : config;
    let blocks = config && config.blocks;
    return !blocks || Array.isArray( blocks ) || blocks[ name ] !== false;
  }

  static items() {
    return window.UTILS.MDEditorInserts.registeredItems.slice();
  }

  static get( name ) {
    return window.UTILS.MDEditorInserts.registeredItems.find( item => item.name === name ) || null;
  }

  /**
   * An item able to edit the given block: a shortcode block by an item with the same shortcode,
   * another block by an item with the same blockType (e.g. "iobject", see md_block_tokenizer.js)
   * @param {Object} block - { type, name, raw }
   * @returns {Object|null}
   */
  static editorFor( block ) {
    return window.UTILS.MDEditorInserts.registeredItems.find( item => {
      let matches = item.shortcode ? block.type === "shortcode" && item.shortcode === block.name : !!item.blockType && item.blockType === block.type;
      return matches && item.parse && item.parse( block.raw );
    } ) || null;
  }

  /**
   * Opens the item's modal; onSave gets the code once the modal is closed (so that the focus is back),
   * closing the modal without saving calls onCancel
   * @param {Object} item
   * @param {Object} options - { raw, onSave, onCancel }
   */
  static run( item, options ) {
    let modal = document.querySelector( item.modal );
    let code = null;
    window.UTILS.MDEditorInserts.onModalHidden( modal, () => {
      if ( code !== null ) {
        options.onSave( code );
      } else if ( options.onCancel ) {
        options.onCancel();
      }
    } );
    item.open( {
      raw: options.raw || null,
      save: c => {
        code = c;
        window.UTILS.MDEditorInserts.hideModal( modal );
      },
    } );
    window.UTILS.MDEditorInserts.showModal( modal );
  }

  /**
   * Inserts the item into the given MD editor: the block view handles it on its own,
   * the "Code" view gets the code at the cursor
   * @param {Element} container - .md-container
   * @param {String} name - item name
   */
  static insertInto( container, name ) {
    let item = window.UTILS.MDEditorInserts.get( name );
    if ( !item ) {
      return;
    }
    let blockEditor = container.mdBlockEditor;
    if ( blockEditor && blockEditor.visible ) {
      blockEditor.insertItem( item );
      return;
    }
    let editor = window.ace.edit( container.querySelector( ".md-editor" ) );
    window.UTILS.MDEditorInserts.run( item, {
      onSave: code => {
        editor.focus();
        editor.insert( item.inline ? code : window.UTILS.MDEditorInserts.asBlock( code, editor ) );
      },
      onCancel: () => {
        editor.focus();
      },
    } );
  }

  /**
   * Surrounds block code with blank lines, unless the cursor is already at the beginning of an empty line
   * @param {String} code
   * @param {Object} editor - Ace
   * @returns {String}
   */
  static asBlock( code, editor ) {
    let pos = editor.getCursorPosition();
    let session = editor.getSession();
    let line = session.getLine( pos.row );
    let before = line.slice( 0, pos.column ).trim() ? "\n\n" : ( pos.row > 0 && session.getLine( pos.row - 1 ).trim() ? "\n" : "" );
    let after = line.slice( pos.column ).trim() || pos.row < session.getLength() - 1 ? "\n\n" : "";
    return before + code + after;
  }

  // The designers' dialogs are native <dialog> elements (see dialog.js);
  // a Bootstrap modal (4 or 5) still works for an item registered with one

  // Bootstrap 5 has bootstrap.Modal.getOrCreateInstance(), Bootstrap 4 works through jQuery
  static get bootstrap5() {
    return !!( window.bootstrap && window.bootstrap.Modal && window.bootstrap.Modal.getOrCreateInstance );
  }

  static isDialog( modal ) {
    return modal.tagName === "DIALOG";
  }

  static showModal( modal ) {
    if ( window.UTILS.MDEditorInserts.isDialog( modal ) ) {
      window.UTILS.Dialog.show( modal );
    } else if ( window.UTILS.MDEditorInserts.bootstrap5 ) {
      window.bootstrap.Modal.getOrCreateInstance( modal ).show();
    } else {
      window.jQuery( modal ).modal( "show" );
    }
  }

  static hideModal( modal ) {
    if ( window.UTILS.MDEditorInserts.isDialog( modal ) ) {
      window.UTILS.Dialog.close( modal );
    } else if ( window.UTILS.MDEditorInserts.bootstrap5 ) {
      window.bootstrap.Modal.getOrCreateInstance( modal ).hide();
    } else {
      window.jQuery( modal ).modal( "hide" );
    }
  }

  static onModalHidden( modal, callback ) {
    if ( window.UTILS.MDEditorInserts.isDialog( modal ) ) {
      window.UTILS.Dialog.onClose( modal, callback );
    } else if ( window.UTILS.MDEditorInserts.bootstrap5 ) {
      modal.addEventListener( "hidden.bs.modal", callback, { once: true } );
    } else {
      window.jQuery( modal ).one( "hidden.bs.modal", callback );
    }
  }
};
