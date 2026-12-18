/**
 * Markdown block editor
 * Adds a "Blocks" view mode to every MD editor, as the first and default one (the editor's "Edit" is renamed to "Code").
 * The Markdown source is split into blocks (see md_block_tokenizer.js) and every block
 * is rendered separately by the API (markdown/transform_batch), so it looks like on the web.
 *
 * A click selects a block (Up / Down move the selection, Esc cancels it); the selected block can be edited
 * (a click into it again, double-click, Enter or the pencil button), deleted, added (the "+" buttons)
 * and moved (dragging the handle by SortableJS, or Alt+Up / Alt+Down).
 * A wide block view (e.g. in fullscreen) shows the inspector of the selected block beside the blocks.
 * The source in the Ace editor stays the only source of truth: every change is written into it
 * (and so into the textarea), then the source is tokenized and the blocks are rendered again.
 * Undo/redo uses Ace's undo manager, so the history is shared with the "Code" view.
 *
 * Container blocks ([row], [tabs], [div]) show their children ([col], [tab]; the content of [div]) as nested lists of blocks:
 * the container itself is rendered with empty slots in place of the children's content
 * (so it looks exactly as on the web) and the nested lists are put into the slots.
 * Blocks are addressed by paths: "3" is the 4th top-level block, "3/1/0" the 1st block in the 2nd child of it;
 * a list is addressed by the path of its container block and the child index ("3/1"), the top-level list by "".
 *
 * Things registered in UTILS.MDEditorInserts (designers in modals: tabs, link lists...) are offered
 * in the "Add block" menu and in the "Insert" dropdown (inserted into the edited block, or as a new block);
 * a block an inserter can parse is edited by it (e.g. [tabs] by the tab designer, an iobject by the iobject inserter),
 * other blocks are edited inline as source.
 *
 * Usage:
 *
 *   UTILS.MDBlockEditor.init(); // after UTILS.initializeMarkdonEditors()
 *
 * Dependencies:
 *
 * md_shortcodes.js, md_block_tokenizer.js, md_editor_toolbar_helper.js, md_editor_inserts.js, preview_mode_toggle.js, SortableJS
 * _md_block_editor.scss, _md_preview.scss
 * app/views/admin/shared/layout/_md_block_editor_texts.tpl
 * Ace (via bootstrap-markdown-editor)
 */
window.UTILS = window.UTILS || { };

window.UTILS.MDBlockEditor = class {

  // Rendered HTML by request payload (source + base_href); shared by all editors in the page
  static renderCache = new Map();

  // Max number of sources in one request (see TransformBatchForm::MAX_SOURCES)
  static batchSize = 500;

  // Formatting buttons of the editor's toolbar (data-btn) working on the edited block
  static formatButtons = [ "h1", "h2", "h3", "bold", "italic", "ul", "ol", "link", "image" ];

  // Marks the cursor position in a block template (not "|", tables are written with it)
  static cursorMark = "{|}";

  // Blocks offered by the "+" buttons, see cursorMark
  static newBlockTemplates = [
    { type: "paragraph", template: "{|}" },
    { type: "heading", template: "## {|}" },
    { type: "list", template: "- {|}" },
    { type: "quote", template: "> {|}" },
    { type: "table", template: "| {|} | |\n|---|---|\n| | |" },
    { type: "code", template: "```\n{|}\n```" },
    { type: "hr", template: "---" },
  ];

  // Instance counter, Sortable groups are per editor (blocks can't be dragged into another editor)
  static instances = 0;

  // The inspector is shown beside the blocks when the block view is at least this wide (px), see layoutInspector()
  static inspectorMinWidth = 1000;

  // Changes typed in the inspector are applied after this pause (ms), see flushInspector()
  static inspectorDelay = 400;

  /**
   * Adds "Blocks" button as the first view mode of every MD editor in the page,
   * renames the editor's "Edit" to "Code" and switches new editors to the block view.
   * Safe to call again, e.g. after a form is replaced: editors already set up are left as they are.
   */
  static init() {
    let texts = window.UTILS.MDBlockEditor.texts();
    window.UTILS.MDEditorToolbarHelper.addViewModeButton( {
      name: "blocks",
      text: "<span class=\"fa-solid fa-table-cells-large\"></span> " + texts.btnBlocks,
      title: texts.btnBlocksTitle,
      className: "btn-blocks",
      prepend: true,
      onClick: e => {
        window.UTILS.MDBlockEditor.forContainer( e.currentTarget.closest( ".md-container" ) ).show();
      },
    } );

    [ ...document.querySelectorAll( ".md-container" ) ].forEach( container => {
      if ( !container.querySelector( "[data-btnname='blocks']" ) || container.mdBlockEditor ) {
        return;
      }
      window.UTILS.MDBlockEditor.hideFormatButtons( container );
      let editButton = container.querySelector( ".md-toolbar .btn-edit" );
      editButton.innerHTML = "<span class=\"fa-solid fa-code\"></span> ";
      editButton.appendChild( document.createTextNode( texts.btnCode ) );
      editButton.title = texts.btnCodeTitle;

      window.UTILS.MDBlockEditor.forContainer( container ).show();
    } );
  }


  /**
   * Returns the block editor of the given MD editor container, creates it when needed
   * @param {Element} container - .md-container
   * @returns {MDBlockEditor}
   */
  static forContainer( container ) {
    if ( !container.mdBlockEditor ) {
      container.mdBlockEditor = new window.UTILS.MDBlockEditor( container );
    }
    return container.mdBlockEditor;
  }

  // UI strings (rendered in template), with English fallbacks
  static texts() {
    let texts = Object.assign( {
      btnBlocks: "Blocks",
      btnBlocksTitle: "Block view",
      btnCode: "Code",
      btnCodeTitle: "Markdown source",
      edit: "Edit",
      editTitle: "Edit this block (or double-click it)",
      moveTitle: "Drag to move the block (or Alt+Up / Alt+Down)",
      selectParentTitle: "Select the outer block (or Left arrow)",
      editHint: "Ctrl+Enter or clicking outside saves, Esc cancels",
      showSource: "Source",
      showSourceTitle: "Show the source of this block in the editor",
      moreTitle: "More actions",
      cut: "Cut",
      copy: "Copy",
      paste: "Paste",
      editObject: "Edit object",
      editObjectTitle: "Edit the object in a new tab",
      remove: "Delete",
      removeTitle: "Delete this block",
      add: "Add block",
      addTitle: "Add a block below",
      undo: "Undo",
      redo: "Redo",
      loading: "Loading",
      empty: "The text is empty, click here to start writing",
      error: "The preview could not be loaded",
      retry: "Try again",
      unclosed: "The shortcode is not closed",
      headingClass: "CSS class",
      headingId: "Anchor (id)",
      headingIdHint: "A link to the heading: #anchor",
      inspectorEmpty: "Select a block to see it here",
      inspectorEditedInDialog: "Its settings are edited in a dialog.",
      inspectorEditedAsText: "It is edited as Markdown text: double-click it, press Enter, or click it once more.",
      blockType: "Block type",
      convertTo: "Convert to",
      wrapInDiv: "Wrap in [div]",
      convertParagraph: "Paragraph",
      convertHeading: "Heading %s",
      convertQuote: "Quote",
      convertBulletList: "Bulleted list",
      convertOrderedList: "Numbered list",
      convertCode: "Code block",
      convertOneLine: "A heading is one line: the block has more lines, paragraphs or items",
      convertAttributes: "The heading's anchor (id) and classes would be lost; remove them first",
      convertComplex: "It contains other blocks (nested lists, headings…) that can't be converted",
      convertInvalid: "This block can't be converted to it",
      types: {},
      childNames: {},
    }, window.mdBlockEditorTexts );
    texts.types = Object.assign( {
      heading: "Heading",
      paragraph: "Paragraph",
      list: "List",
      quote: "Quote",
      table: "Table",
      code: "Code",
      hr: "Divider",
      iobject: "Object",
      definitions: "Link definitions",
    }, texts.types );
    // parts of containers, see inspectorPath()
    texts.childNames = Object.assign( {
      col: "Column",
      tab: "Tab",
      collapse_content: "Content",
    }, texts.childNames );
    return texts;
  }

  // Path of a block in the list ("" is the top-level list)
  static pathOf( list, index ) {
    return list === "" ? String( index ) : list + "/" + index;
  }

  // { list, index } of a block path
  static splitPath( path ) {
    let i = path.lastIndexOf( "/" );
    return i < 0 ? { list: "", index: parseInt( path, 10 ) } : { list: path.slice( 0, i ), index: parseInt( path.slice( i + 1 ), 10 ) };
  }

  /**
   * @param {Element} container - .md-container created by bootstrap-markdown-editor after the textarea
   */
  constructor( container ) {
    this.container = container;
    // designers are registered after the blocks are shown first
    document.addEventListener( "mdeditorinserts:register", () => {
      if ( !this.element ) {
        return;
      }
      [ ...this.element.querySelectorAll( ".md-block" ) ].forEach( el => el.mdBlock && this.markInspectable( el ) );
    } );
    this.textarea = container.previousElementSibling;
    this.texts = window.UTILS.MDBlockEditor.texts();
    this.mdEditor = container.querySelector( ".md-editor" );
    this.mdPreview = container.querySelector( ".md-preview" );
    this.button = container.querySelector( "[data-btnname='blocks']" );
    this.doc = null;
    this.editing = null; // { list, index, isNew, element, input, original }
    this.menu = null;
    this.refreshIobjectsOnFocus = false;
    this.sortableGroup = "md-blocks-" + ( ++window.UTILS.MDBlockEditor.instances );

    // shortcodes known to DrInk Markdown (see app/fields/markdown_field.php); the tokenizer's default lists are used without them
    this.tokenizerOptions = {};
    [ [ "block_shortcodes", "blockShortcodes" ], [ "function_shortcodes", "functionShortcodes" ] ].forEach( ( [ attr, option ] ) => {
      try {
        let list = JSON.parse( this.textarea.dataset[ attr ] );
        if ( Array.isArray( list ) ) {
          this.tokenizerOptions[ option ] = list;
        }
      } catch ( e ) {
        // the default list is used
      }
    } );

    // the container is placed after .md-preview so that querySelector( ".md-preview" ) still finds the editor's own preview
    this.element = document.createElement( "div" );
    this.element.className = "md-blocks";
    this.element.style.display = "none";
    this.element.innerHTML = "<div class=\"md-preview__viewport preview--desktop md-blocks-list\" data-list=\"\"></div>";
    this.mdPreview.after( this.element );
    this.viewport = this.element.querySelector( ".md-preview__viewport" );
    window.UTILS.MDPreviewStyles.applyBackground( this.viewport ); // the configured background of the web's content
    window.UTILS.PreviewModeToggle.init( this.element );
    // layouts of nested lists depend on the preview width (see adaptLayouts())
    this.element.querySelector( ".preview-mode-toggler" ).addEventListener( "click", () => {
      window.setTimeout( () => this.adaptLayouts(), 0 );
    } );
    this.addHistoryButtons();

    this.appendButton = document.createElement( "button" );
    this.appendButton.type = "button";
    this.appendButton.className = "md-blocks__append js--add-block";
    this.appendButton.innerHTML = "<span class=\"fa-solid fa-circle-plus\"></span> ";
    this.appendButton.appendChild( document.createTextNode( this.texts.add ) );
    this.viewport.appendChild( this.appendButton );
    this.viewport.mdAppend = this.appendButton;
    this.makeSortable( this.viewport );

    // leaving the block view by the editor's own buttons
    [ ...container.querySelectorAll( ".md-toolbar .btn-edit, .md-toolbar .btn-preview" ) ].forEach( btn => {
      btn.addEventListener( "mousedown", () => {
        this.commitEdit(); // before the editor's own handler reads the source
      } );
      btn.addEventListener( "click", () => {
        this.hide();
        if ( btn.classList.contains( "btn-edit" ) ) {
          // Ace doesn't redraw changes made while it was hidden; this handler runs after the editor's own one shows it
          this.redrawAce();
        }
      } );
    } );

    // while a block is edited, the formatting buttons work on its textarea instead of the hidden Ace;
    // capturing listeners run before the editor's own handlers on the buttons
    let toolbar = container.querySelector( ".md-toolbar" );
    toolbar.addEventListener( "mousedown", e => {
      if ( this.editing && ( this.formatButton( e.target ) || e.target.closest( "[data-btnname='insert_dropdown'], .dropdown-menu" ) ) ) {
        e.preventDefault(); // keeps the focus (and so the edit) in the textarea
      }
    }, true );
    toolbar.addEventListener( "focusout", () => {
      if ( this.editing ) {
        let editing = this.editing;
        window.setTimeout( () => this.commitEditOnFocusLoss( editing ), 0 );
      }
    } );
    toolbar.addEventListener( "click", e => {
      let btn = this.formatButton( e.target );
      if ( this.editing && btn ) {
        e.preventDefault();
        e.stopPropagation();
        this.applyFormat( btn.dataset.btn );
      }
    }, true );

    // The selected block: the focused one, kept while the focus is elsewhere (the inspector, the "Insert" dropdown...);
    // the "Insert" dropdown puts a new block after it, the inspector shows it
    this.selected = null; // path
    this.selectedElement = null;
    this.selectedPart = null; // index of a selected part of the selected container (a column), see selectPart()
    this.spacingHighlight = null; // { property, side } of the selected block highlighted by the inspector, see drawSpacingHighlight()
    this.spacingOverlay = null;
    this.viewport.addEventListener( "focusin", e => {
      let blockEl = e.target.closest( ".md-block" );
      if ( blockEl && blockEl.dataset.path !== undefined && blockEl.dataset.path !== this.selected ) {
        this.select( blockEl.dataset.path );
      }
    } );

    this.createInspector();

    // a click finishing an edit (or closing the menu) must not start a new block, see onClick();
    // a click into the selected block starts editing it
    this.viewport.addEventListener( "mousedown", e => {
      this.busyAtMousedown = !!( this.editing || this.menu );
      let blockEl = e.target.closest( ".md-block" );
      this.selectedAtMousedown = blockEl && blockEl.dataset.path === this.selected ? this.selected : null;
    }, true );
    this.viewport.addEventListener( "click", this.onClick.bind( this ) );
    // tabs of containers are shown while hovered or focused, see placeTabs()
    [ "mouseover", "focusin", "focusout" ].forEach( type => this.viewport.addEventListener( type, () => this.schedulePlaceTabs() ) );
    this.viewport.addEventListener( "dblclick", this.onDblClick.bind( this ) );
    this.element.addEventListener( "keydown", this.onKeyDown.bind( this ) );
    document.addEventListener( "mousedown", e => {
      if ( this.menu && !this.menu.contains( e.target ) ) {
        this.closeMenu();
      }
    } );
    // the menu (fixed in the top layer) follows its button when the block view or the page is scrolled
    let followMenu = e => {
      if ( this.menu && e.target !== this.menu ) {
        this.positionMenu();
      }
    };
    window.addEventListener( "scroll", followMenu, true );
    window.addEventListener( "resize", followMenu );

    // an object edited in another tab must be rendered again when coming back
    window.addEventListener( "focus", () => {
      if ( this.refreshIobjectsOnFocus && this.visible ) {
        this.refreshIobjectsOnFocus = false;
        this.forgetRendered( block => block.type === "iobject" );
        this.refresh();
      }
    } );
  }

  get visible() {
    return this.element.style.display !== "none";
  }

  get aceEditor() {
    return window.ace.edit( this.mdEditor );
  }

  redrawAce() {
    let editor = this.aceEditor;
    editor.resize( true );
    editor.renderer.updateFull( true );
  }

  /**
   * Switches the MD editor to the block view
   */
  show() {
    if ( !this.visible ) {
      // the height is kept on the editor (see md_editor_resizer.js);
      // a hidden editor has no offsetHeight, its style height is used then
      let height = this.mdEditor.offsetHeight || parseFloat( this.mdEditor.style.height ) || 400;
      this.element.style.height = height + "px";
      this.mdEditor.style.display = "none";
      this.mdPreview.style.display = "none";
      this.element.style.display = "";
      this.container.querySelector( ".btn-edit" ).classList.remove( "active" );
      this.container.querySelector( ".btn-preview" ).classList.remove( "active" );
      this.button.classList.add( "active" );
      this.setToolbarDisabled( true );
    }
    this.refresh();
  }

  /**
   * Leaves the block view; showing another panel is up to bootstrap-markdown-editor
   */
  hide() {
    if ( !this.visible ) {
      return;
    }
    this.flushInspector();
    this.commitEdit();
    this.closeMenu();
    this.element.style.display = "none";
    this.button.classList.remove( "active" );
    this.setToolbarDisabled( false );
  }

  /**
   * Toolbar buttons editing the source (formatting, Insert...) are disabled in the block view,
   * only switching the view, fullscreen and the form's save buttons (md_editor_save_buttons.js) are left;
   * formatting buttons are enabled while a block is edited
   * @param {Boolean} disabled
   */
  setToolbarDisabled( disabled ) {
    let keep = [ "edit", "preview", "fullscreen" ];
    [ ...this.container.querySelectorAll( ".md-toolbar button, .md-toolbar .md-btn-file" ) ].forEach( el => {
      if ( keep.indexOf( el.dataset.btn ) >= 0 || el === this.button || el.closest( ".dropdown-menu, .md-save-buttons" ) || el.dataset.btnname === "insert_dropdown" ) {
        return;
      }
      el.classList.toggle( "disabled", disabled );
      if ( el.tagName === "BUTTON" ) {
        el.disabled = disabled;
      }
    } );
  }

  /**
   * Enables the formatting buttons while a block is edited
   * @param {Boolean} enabled
   */
  setFormattingEnabled( enabled ) {
    [ ...this.container.querySelectorAll( ".md-toolbar .md-btn[data-btn]" ) ].forEach( el => {
      if ( this.formatButton( el ) ) {
        el.classList.toggle( "disabled", !enabled );
        el.disabled = !enabled;
      }
    } );
  }

  /**
   * Whether a block is offered (MD_BLOCK_EDITOR_CONFIG["blocks"], see MDEditorInserts.blockAllowed())
   * @param {String} name - a block type ("heading", "list", "table"...) or a designer's block ("div", "row"...)
   * @returns {Boolean}
   */
  blockAllowed( name ) {
    return window.UTILS.MDEditorInserts.blockAllowed( name );
  }

  /**
   * Hides the toolbar's buttons writing blocks that aren't offered (H1–H3 for headings, lists), in both views;
   * a group left without buttons is hidden too
   * @param {Element} container - .md-container
   */
  static hideFormatButtons( container ) {
    let blocks = { h1: "heading", h2: "heading", h3: "heading", ul: "list", ol: "list" };
    Object.keys( blocks ).forEach( btn => {
      if ( window.UTILS.MDEditorInserts.blockAllowed( blocks[ btn ] ) ) {
        return;
      }
      [ ...container.querySelectorAll( ".md-toolbar [data-btn='" + btn + "']" ) ].forEach( el => {
        el.hidden = true;
        let group = el.closest( ".btn-group" );
        if ( group && ![ ...group.children ].some( child => !child.hidden ) ) {
          group.hidden = true;
        }
      } );
    } );
  }

  formatButton( target ) {
    let btn = target.closest( ".md-btn[data-btn]" );
    return btn && window.UTILS.MDBlockEditor.formatButtons.indexOf( btn.dataset.btn ) >= 0 ? btn : null;
  }

  // ---------------------------------------------------------------- the document tree

  /**
   * Finds a block by its path
   * @param {String} path - e.g. "3" or "3/1/0"
   * @returns {Object|null} { doc, index, block, list }
   */
  resolve( path ) {
    let { list, index } = window.UTILS.MDBlockEditor.splitPath( String( path ) );
    let doc = this.resolveList( list );
    if ( !doc || !doc.blocks[ index ] ) {
      return null;
    }
    return { doc: doc, index: index, block: doc.blocks[ index ], list: list };
  }

  /**
   * Finds the doc of a list by its path ("" for the top-level list, "3/1" for the 2nd child of the block "3")
   * @param {String} list
   * @returns {Object|null} doc
   */
  resolveList( list ) {
    if ( list === "" ) {
      return this.doc;
    }
    let i = list.lastIndexOf( "/" );
    let parent = this.resolve( list.slice( 0, i ) );
    let child = parent && parent.block.container && parent.block.container.children[ parseInt( list.slice( i + 1 ), 10 ) ];
    return child ? child.doc : null;
  }

  // Calls the callback for every block in the tree: callback( block, path )
  walkBlocks( callback, doc, list ) {
    doc = doc || this.doc;
    list = list || "";
    doc.blocks.forEach( ( block, index ) => {
      let path = window.UTILS.MDBlockEditor.pathOf( list, index );
      callback( block, path );
      if ( block.container ) {
        block.container.children.forEach( ( child, i ) => this.walkBlocks( callback, child.doc, path + "/" + i ) );
      }
    } );
  }

  blockElement( path ) {
    return this.viewport.querySelector( ".md-block[data-path='" + path + "']" );
  }

  // ---------------------------------------------------------------- rendering

  /**
   * Tokenizes the current source and updates the blocks.
   * Blocks already rendered are shown at once, the others are rendered by the API meanwhile.
   */
  refresh() {
    this.closeMenu();
    let source = this.aceEditor.getSession().getValue();
    this.doc = window.UTILS.MDBlockTokenizer.tokenize( source, this.tokenizerOptions );
    this.updateHistoryButtons();

    let pending = [];
    this.renderList( this.viewport, this.doc, "", pending );

    let message = this.viewport.querySelector( ":scope > .md-blocks__message" );
    if ( !this.doc.blocks.length && !this.editing ) {
      if ( !message ) {
        message = document.createElement( "p" );
        message.className = "md-blocks__message";
        message.textContent = this.texts.empty;
        this.viewport.insertBefore( message, this.appendButton );
      }
    } else if ( message ) {
      message.remove();
    }

    this.adaptLayouts();
    this.updateSelection();
    if ( !pending.length ) {
      return;
    }
    let cache = window.UTILS.MDBlockEditor.renderCache;
    this.fetchRendered( pending.map( el => el.mdSource ) ).then( () => {
      this.fillElements( pending );
      this.drawSpacingHighlight(); // the selected block's content is there now
    } ).catch( () => {
      pending.forEach( el => {
        if ( !cache.has( el.mdKey ) ) {
          this.setElementError( el );
        }
      } );
    } );
  }

  /**
   * Shows the blocks of the doc in the list element (and nested lists of container blocks)
   * @param {Element} listEl
   * @param {Object} doc
   * @param {String} list - path of the list
   * @param {Array} pending - elements waiting for rendering are added
   */
  renderList( listEl, doc, list, pending ) {
    listEl.dataset.list = list;
    let elements = doc.blocks.map( ( block, index ) => this.elementFor( listEl, block, window.UTILS.MDBlockEditor.pathOf( list, index ), pending ) );
    this.placeElements( listEl, elements, list );
  }

  /**
   * Returns an element showing the block: an existing one when the block didn't change
   * (so the state of interactive components and loaded media is kept), or a new one
   */
  elementFor( listEl, block, path, pending ) {
    let source = this.renderSource( block );
    let key = this.cacheKey( source ) + ( block.unclosed ? "\n#unclosed" : "" ) + ( block.container ? "\n#container" : "" );
    // the element at the same place first: more blocks may have the same key (e.g. containers with the same tags,
    // their content is not in the key), so a changed block's old element mustn't be taken by another one
    // (the selection would move with it)
    let candidates = [ ...listEl.children ].filter( child => child.mdKey === key && !child.mdUsed );
    let el = candidates.find( child => child.dataset.path === path ) || candidates[ 0 ];
    if ( !el ) {
      // the element replacing the block's previous one shows the same tab ([tabs] renamed, a tab added...)
      let previous = [ ...listEl.children ].find( child => child.dataset.path === path && !child.mdUsed && child.mdBlock && child.mdBlock.name === block.name );
      el = this.createBlockElement( block );
      el.mdKey = key;
      el.mdSource = source;
      el.mdActiveTab = previous ? window.UTILS.MDBlockEditor.activeTab( previous ) : -1;
      if ( block.container ) {
        el.mdLists = block.container.children.map( () => this.createListElement() );
      }
      let html = window.UTILS.MDBlockEditor.renderCache.get( this.cacheKey( source ) );
      if ( html !== undefined ) {
        this.setElementContent( el, block, html );
      } else if ( !block.container && window.UTILS.MDBlockEditor.isRendered( previous, block ) ) {
        // the block changed (e.g. by the inspector): its previous look is shown until the new one is rendered,
        // so it doesn't blink with its source on every change
        el.querySelector( ":scope > .md-block__content" ).innerHTML = previous.querySelector( ":scope > .md-block__content" ).innerHTML;
        pending.push( el );
      } else {
        this.setElementPending( el, block );
        pending.push( el );
      }
    }
    el.mdUsed = true;
    el.mdBlock = block;
    el.dataset.path = path;
    this.markInspectable( el );
    if ( block.container ) {
      block.container.children.forEach( ( child, i ) => {
        el.mdLists[ i ].dataset.container = block.name; // see onMove in makeSortable()
        this.renderList( el.mdLists[ i ], child.doc, path + "/" + i, pending );
      } );
    }
    return el;
  }

  /**
   * Is the element a rendered block of the same kind as the block (to be shown until the block is rendered)?
   * @param {Element|undefined} el
   * @param {Object} block
   * @returns {Boolean}
   */
  static isRendered( el, block ) {
    return !!( el && el.mdBlock && el.mdBlock.type === block.type && !el.mdBlock.container &&
      !el.classList.contains( "md-block--pending" ) && !el.classList.contains( "md-block--error" ) && !el.classList.contains( "md-block--empty" ) );
  }

  /**
   * The inserter editing the block in the inspector (its inspect()), null for a block edited otherwise
   * @param {Object} block
   * @returns {Object|null}
   */
  static inspectorEditor( block ) {
    let inserter = window.UTILS.MDEditorInserts.editorFor( block );
    return inserter && inserter.inspect ? inserter : null;
  }

  /**
   * A block edited in the inspector has no "Edit" button while the inspector is shown (see _md_block_editor.scss)
   * @param {Element} el - .md-block
   */
  markInspectable( el ) {
    el.classList.toggle( "md-block--inspectable", !!window.UTILS.MDBlockEditor.inspectorEditor( el.mdBlock ) );
  }

  /**
   * Puts the elements into the list element in the given order, moving as few nodes as possible
   * (moving a node reloads its iframes, e.g. embedded videos)
   */
  placeElements( listEl, elements, list ) {
    let editingNew = this.editing && this.editing.isNew && this.editing.list === list ? this.editing.element : null;
    let editingExisting = this.editing && !this.editing.isNew ? this.editing.element : null;
    let wanted = elements.slice();
    if ( editingNew ) {
      wanted.splice( this.editing.index, 0, editingNew );
    }
    [ ...listEl.querySelectorAll( ":scope > .md-block" ) ].forEach( el => {
      if ( wanted.indexOf( el ) < 0 && el !== editingExisting ) {
        el.remove();
      }
    } );
    let ref = listEl.querySelector( ":scope > .md-block" );
    wanted.forEach( el => {
      if ( el === ref ) {
        ref = ref.nextElementSibling;
        return;
      }
      listEl.insertBefore( el, ref && ref.classList.contains( "md-block" ) ? ref : listEl.mdAppend );
    } );
    // the append button stays last (e.g. after a block was dropped behind it)
    listEl.appendChild( listEl.mdAppend );
    elements.forEach( el => {
      el.mdUsed = false;
    } );
  }

  fillElements( elements ) {
    let cache = window.UTILS.MDBlockEditor.renderCache;
    let swiper = false;
    elements.forEach( el => {
      if ( el.isConnected && cache.has( this.cacheKey( el.mdSource ) ) ) {
        this.setElementContent( el, el.mdBlock, cache.get( this.cacheKey( el.mdSource ) ) );
        swiper = swiper || !!el.querySelector( ".swiper" );
      }
    } );
    if ( swiper && window.UTILS.initSwiper ) {
      window.UTILS.initSwiper();
    }
    this.adaptLayouts();
  }

  /**
   * A nested list put into a flex or grid element (e.g. [div class="card-deck"]) stands between the element
   * and its items, so the layout would break. The list takes over the layout of the element then,
   * and every block takes over the flex properties of its rendered content (e.g. a card).
   * Computed styles depend on the preview width, so it's done again on every change of the view.
   */
  adaptLayouts() {
    let layoutProps = [ "display", "flexDirection", "flexWrap", "justifyContent", "alignItems", "alignContent", "rowGap", "columnGap", "gridTemplateColumns", "gridTemplateRows", "gridAutoFlow", "gridAutoColumns", "gridAutoRows" ];
    let itemProps = [ "flexGrow", "flexShrink", "flexBasis", "gridColumn", "gridRow" ];
    [ ...this.viewport.querySelectorAll( ".md-blocks-list--nested" ) ].forEach( listEl => {
      let blocks = [ ...listEl.querySelectorAll( ":scope > .md-block" ) ];
      listEl.classList.remove( "md-blocks-list--layout" );
      listEl.style.cssText = "";
      blocks.forEach( el => {
        el.style.cssText = "";
      } );
      let parent = listEl.parentElement;
      if ( !parent || parent.children.length !== 1 ) {
        return;
      }
      let parentStyle = window.getComputedStyle( parent );
      if ( !/flex|grid/.test( parentStyle.display ) ) {
        return;
      }
      // the items' own styles are read before the layout class, which makes them fill their blocks, is set
      let itemStyles = blocks.map( el => {
        let item = el.querySelector( ":scope > .md-block__content > *" );
        if ( !item ) {
          return null;
        }
        let itemStyle = window.getComputedStyle( item );
        let values = {};
        itemProps.forEach( prop => {
          values[ prop ] = itemStyle[ prop ];
        } );
        return values;
      } );
      listEl.classList.add( "md-blocks-list--layout" );
      layoutProps.forEach( prop => {
        listEl.style[ prop ] = parentStyle[ prop ];
      } );
      listEl.style.flex = "1 1 100%";
      blocks.forEach( ( el, i ) => {
        if ( itemStyles[ i ] ) {
          Object.assign( el.style, itemStyles[ i ] );
          el.style.minWidth = "0";
        }
      } );
    } );
  }

  /**
   * A nested list of blocks (content of a container child, e.g. a column)
   * @returns {Element}
   */
  createListElement() {
    let listEl = document.createElement( "div" );
    listEl.className = "md-blocks-list md-blocks-list--nested";
    let append = document.createElement( "button" );
    append.type = "button";
    append.className = "md-blocks__append md-blocks__append--nested js--add-block";
    append.title = this.texts.add;
    append.innerHTML = "<span class=\"fa-solid fa-circle-plus\"></span>";
    listEl.appendChild( append );
    listEl.mdAppend = append;
    this.makeSortable( listEl );
    return listEl;
  }

  /**
   * Dragging blocks by their handle, between all lists of this editor; the fallback mode keeps the dragged clone
   * inside .md-blocks, so it is styled as the content (a native drag image of a big block is hardly visible)
   * @param {Element} listEl
   */
  makeSortable( listEl ) {
    window.Sortable.create( listEl, {
      group: this.sortableGroup,
      handle: ".md-block__handle",
      draggable: ".md-block:not(.md-block--new)",
      filter: ".md-block--editing",
      preventOnFilter: false,
      forceFallback: true,
      fallbackOnBody: false,
      animation: 150,
      swapThreshold: 0.65,
      scrollSensitivity: 100, // the upper ~55px are covered by the sticky preview mode toolbar
      ghostClass: "md-block--ghost",
      chosenClass: "md-block--chosen",
      fallbackClass: "md-block--dragged",
      onChoose: () => {
        // an edited block is saved before dragging; it only re-renders the edited block, the dragged one stays
        this.commitEdit();
        this.closeMenu();
      },
      onMove: evt => {
        // a block can't get into itself; a container can't get into a child of its own kind (no [row] in a column,
        // no [tabs] in a tab) unless it's nestable (a [div] in a [div] is fine)
        if ( evt.dragged.contains( evt.to ) ) {
          return false;
        }
        let block = evt.dragged.mdBlock;
        let containers = this.tokenizerOptions.containers || window.UTILS.MDBlockTokenizer.defaultContainers;
        let config = block && containers[ block.name ];
        if ( block && block.container && evt.to.dataset.container === block.name && !( config && config.nestable ) ) {
          return false;
        }
        return true;
      },
      onEnd: evt => {
        this.onSortEnd( evt );
      },
    } );
  }

  /**
   * Builds the element of a block, without its rendered content
   * @param {Object} block
   * @returns {Element}
   */
  createBlockElement( block ) {
    let el = document.createElement( "div" );
    el.className = "md-block md-block--" + block.type;
    el.tabIndex = 0;
    if ( block.unclosed ) {
      el.classList.add( "md-block--unclosed" );
    }
    if ( block.container ) {
      el.classList.add( "md-block--container" );
    }

    let toolbar = document.createElement( "div" );
    toolbar.className = "md-block__toolbar";
    let handle = document.createElement( "span" );
    handle.className = "md-block__handle";
    handle.title = this.texts.moveTitle;
    handle.innerHTML = "<span class=\"fa-solid fa-grip-vertical\"></span>";
    toolbar.appendChild( handle );
    let label = document.createElement( "span" );
    label.className = "md-block__label";
    label.textContent = this.blockLabel( block );
    if ( block.unclosed ) {
      label.innerHTML += " <span class=\"fa-solid fa-triangle-exclamation\"></span>";
      label.title = this.texts.unclosed;
    }
    toolbar.appendChild( label );
    // shown in nested blocks only (see _md_block_editor.scss); the element may move to any list
    toolbar.appendChild( this.toolbarButton( "js--select-parent", "fa-turn-up", "", this.texts.selectParentTitle ) );
    toolbar.appendChild( this.toolbarButton( "js--edit-block", "fa-pen", this.texts.edit, this.texts.editTitle ) );
    if ( block.type === "iobject" ) {
      let link = this.toolbarButton( "js--edit-object", "fa-arrow-up-right-from-square", this.texts.editObject, this.texts.editObjectTitle, "a" );
      link.href = "/admin/" + document.documentElement.getAttribute( "lang" ) + "/iobjects/edit/?id=" + block.id;
      link.target = "_blank";
      toolbar.appendChild( link );
    }
    toolbar.appendChild( this.toolbarButton( "js--block-menu", "fa-ellipsis-vertical", "", this.texts.moreTitle ) );
    if ( block.container ) {
      // its bottom "+" is hidden while blocks inside are hovered
      toolbar.appendChild( this.toolbarButton( "js--add-block", "fa-circle-plus", "", this.texts.addTitle ) );
    }
    toolbar.appendChild( this.toolbarButton( "js--remove-block", "fa-trash-can", "", this.texts.removeTitle ) );

    let content = document.createElement( "div" );
    content.className = "md-block__content";

    let add = document.createElement( "button" );
    add.type = "button";
    add.className = "md-block__add js--add-block";
    add.title = this.texts.addTitle;
    add.innerHTML = "<span class=\"fa-solid fa-circle-plus\"></span>";

    // the toolbar is positioned in a zero-height bar, so showing it doesn't move anything
    // (an element appearing at the top of the block would stop margins of its content from collapsing)
    let bar = document.createElement( "div" );
    bar.className = "md-block__bar";
    bar.appendChild( toolbar );
    el.appendChild( bar );
    el.appendChild( content );
    el.appendChild( add );
    return el;
  }

  // px between tabs of containers put side by side, see placeTabs()
  static tabGap = 3;

  schedulePlaceTabs() {
    if ( !this.placeTabsRequested ) {
      this.placeTabsRequested = true;
      window.requestAnimationFrame( () => {
        this.placeTabsRequested = false;
        this.placeTabs();
      } );
    }
  }

  /**
   * Puts the shown tabs (toolbars) of containers side by side: a tab of a nested container starting
   * at the same place as its outer container ([div] right in a [div]) would cover the outer one's tab,
   * so it's moved to the right of it: [div] [div]. Outer containers first, each tab is moved past the tabs placed before.
   */
  placeTabs() {
    let toolbars = [ ...this.viewport.querySelectorAll( ".md-block--container > .md-block__bar > .md-block__toolbar" ) ];
    toolbars.forEach( toolbar => {
      toolbar.style.left = "";
    } );
    let placed = [];
    toolbars.forEach( toolbar => {
      let rect = toolbar.getBoundingClientRect();
      if ( !rect.width ) {
        return; // not shown
      }
      let shift = 0;
      let moved = true;
      while ( moved ) {
        moved = false;
        placed.forEach( other => {
          let overlaps = rect.left + shift < other.right && rect.left + shift + rect.width > other.left && rect.top < other.bottom && rect.bottom > other.top;
          if ( overlaps ) {
            shift = other.right + window.UTILS.MDBlockEditor.tabGap - rect.left;
            moved = true;
          }
        } );
      }
      if ( shift ) {
        toolbar.style.left = shift + "px";
      }
      placed.push( { left: rect.left + shift, right: rect.left + shift + rect.width, top: rect.top, bottom: rect.bottom } );
    } );
  }

  toolbarButton( className, icon, text, title, tagName ) {
    let btn = document.createElement( tagName || "button" );
    if ( !tagName ) {
      btn.type = "button";
    }
    btn.className = "md-block__btn " + className;
    btn.title = title;
    btn.innerHTML = "<span class=\"fa-solid " + icon + "\"></span>";
    if ( text ) {
      // the text in its own element, so the space after the icon is up to CSS
      let span = document.createElement( "span" );
      span.className = "md-block__btn-text";
      span.textContent = text;
      btn.appendChild( span );
    }
    return btn;
  }

  setElementContent( el, block, html ) {
    let content = el.querySelector( ":scope > .md-block__content" );
    el.classList.remove( "md-block--pending", "md-block--error", "md-block--empty" );
    content.innerHTML = html || "";
    // custom CSS applies to the preview only (see md_preview_styles.js)
    window.UTILS.MDPreviewStyles.apply( content );
    if ( el.mdActiveTab > 0 ) {
      window.UTILS.MDBlockEditor.showTab( el, el.mdActiveTab );
    }
    if ( block.container ) {
      this.mountLists( el, content );
      return;
    }
    if ( !window.UTILS.MDBlockEditor.visibleText( content ) && !content.querySelector( window.UTILS.MDBlockEditor.visibleElements ) ) {
      // nothing visible, e.g. link reference definitions or an HTML comment;
      // the CSS of a Custom CSS block keeps applying to the other blocks
      let styles = [ ...content.querySelectorAll( "style" ) ];
      el.classList.add( "md-block--empty" );
      this.setContentSource( content, block );
      styles.forEach( style => content.appendChild( style ) );
    }
  }

  // elements visible without any text: media, and elements styled by a class or a style attribute
  // (an icon like <i class="fa-solid fa-star"></i> alone in a paragraph)
  static visibleElements = "img, iframe, video, audio, svg, canvas, object, embed, picture, hr, table, input, button, [class]:not(style, script), [style]:not(style, script)";

  /**
   * Text of the element without the content of its <style> and <script> elements
   * @param {Element} element
   * @returns {String}
   */
  static visibleText( element ) {
    let clone = element.cloneNode( true );
    clone.querySelectorAll( "style, script" ).forEach( node => node.remove() );
    return clone.textContent.trim();
  }

  /**
   * Puts the nested lists of a container into the slots of its rendered HTML;
   * without slots (not rendered yet, or a template not keeping them) the lists are shown side by side
   */
  mountLists( el, content ) {
    let slots = [ ...content.querySelectorAll( ".md-slot" ) ];
    if ( slots.length === el.mdLists.length ) {
      slots.forEach( ( slot, i ) => slot.replaceWith( el.mdLists[ i ] ) );
      return;
    }
    let columns = document.createElement( "div" );
    columns.className = "md-block__columns";
    el.mdLists.forEach( listEl => columns.appendChild( listEl ) );
    content.innerHTML = "";
    content.appendChild( columns );
  }

  /**
   * Index of the shown tab of a [tabs] block (see shared/helpers/drink_shortcodes/_tabs.tpl), -1 when it's not one
   * @param {Element} el - .md-block
   * @returns {Number}
   */
  static activeTab( el ) {
    let tabs = el.querySelector( ":scope > .md-block__content > .content-tabs" );
    return tabs ? [ ...tabs.querySelectorAll( ":scope > .nav .nav-link" ) ].findIndex( link => link.classList.contains( "active" ) ) : -1;
  }

  /**
   * Shows the tab of a [tabs] block, as clicking on it would (without the fading)
   * @param {Element} el - .md-block
   * @param {Number} index
   */
  static showTab( el, index ) {
    let tabs = el.querySelector( ":scope > .md-block__content > .content-tabs" );
    let links = tabs ? [ ...tabs.querySelectorAll( ":scope > .nav .nav-link" ) ] : [];
    let panes = tabs ? [ ...tabs.querySelectorAll( ":scope > .tab-content > .tab-pane" ) ] : [];
    if ( index >= links.length || links.length !== panes.length ) {
      return;
    }
    links.forEach( ( link, i ) => {
      link.classList.toggle( "active", i === index );
      link.setAttribute( "aria-selected", i === index ? "true" : "false" );
    } );
    panes.forEach( ( pane, i ) => {
      pane.classList.toggle( "active", i === index );
      pane.classList.toggle( "show", i === index );
    } );
  }

  setElementPending( el, block ) {
    el.classList.add( "md-block--pending" );
    let content = el.querySelector( ":scope > .md-block__content" );
    if ( block.container ) {
      this.mountLists( el, content );
      return;
    }
    this.setContentSource( content, block );
  }

  setElementError( el ) {
    el.classList.remove( "md-block--pending" );
    el.classList.add( "md-block--error" );
    let content = el.querySelector( ":scope > .md-block__content" );
    let p = document.createElement( "p" );
    p.className = "md-blocks__message";
    p.textContent = this.texts.error + " ";
    let retry = document.createElement( "button" );
    retry.type = "button";
    retry.className = "btn btn-sm btn-outline-secondary js--retry";
    retry.textContent = this.texts.retry;
    p.appendChild( retry );
    content.insertBefore( p, content.firstChild );
  }

  setContentSource( content, block ) {
    if ( block.type === "html" && block.tag === "style" ) {
      // a Custom CSS block is just a low strip to select it by; its CSS is edited in the inspector or the dialog
      let strip = document.createElement( "div" );
      strip.className = "md-block__placeholder";
      strip.innerHTML = "<span class=\"fa-solid fa-paintbrush\" aria-hidden=\"true\"></span>";
      strip.title = this.blockLabel( block );
      content.innerHTML = "";
      content.appendChild( strip );
      return;
    }
    let code = document.createElement( "code" );
    code.className = "md-block__source";
    code.textContent = block.raw;
    content.innerHTML = "";
    content.appendChild( code );
  }

  /**
   * Human readable name of the block, e.g. "Heading 2", "[tabs]", "Object #123"
   * @param {Object} block
   * @returns {String}
   */
  blockLabel( block ) {
    let types = this.texts.types;
    switch ( block.type ) {
      case "shortcode":
        return "[" + block.name + "]";
      case "heading":
        return types.heading + " " + block.level;
      case "iobject":
        return types.iobject + " #" + block.id;
      case "html":
        return block.tag === "style" ? types.css : "<" + block.tag + ">";
      default:
        return types[ block.type ] || block.type;
    }
  }

  /**
   * Source sent for rendering: a block lifted out of its document doesn't see
   * link reference definitions placed elsewhere, so they are appended to it;
   * a container is rendered with empty slots in place of its children's content
   * @param {Object} block
   * @returns {String}
   */
  renderSource( block ) {
    if ( block.container ) {
      let c = block.container;
      return c.head + c.children.map( ( child, i ) => child.open + "<div class=\"md-slot\" data-slot=\"" + i + "\"></div>" + child.close + child.after ).join( "" ) + c.tail;
    }
    if ( block.type === "definitions" || !this.doc.definitions.length ) {
      return block.raw;
    }
    return block.raw + "\n\n" + this.doc.definitions.join( "\n" );
  }

  cacheKey( source ) {
    return ( this.textarea.dataset.base_href || "" ) + "\n" + source;
  }

  // Removes rendered HTML of the matching blocks (nested ones included) from the cache
  forgetRendered( filter ) {
    let cache = window.UTILS.MDBlockEditor.renderCache;
    this.walkBlocks( block => {
      if ( filter( block ) ) {
        cache.delete( this.cacheKey( this.renderSource( block ) ) );
      }
    } );
    [ ...this.viewport.querySelectorAll( ".md-block" ) ].forEach( el => {
      if ( el.mdBlock && filter( el.mdBlock ) ) {
        el.mdKey = null; // never reused
      }
    } );
  }

  /**
   * Renders the given sources by the API and stores the results in the cache
   * @param {Array} sources
   * @returns {Promise}
   */
  fetchRendered( sources ) {
    let cache = window.UTILS.MDBlockEditor.renderCache;
    let unique = sources.filter( ( s, i ) => sources.indexOf( s ) === i );
    let batches = [];
    for ( let i = 0; i < unique.length; i += window.UTILS.MDBlockEditor.batchSize ) {
      batches.push( unique.slice( i, i + window.UTILS.MDBlockEditor.batchSize ) );
    }
    let lang = document.documentElement.getAttribute( "lang" );
    return Promise.all( batches.map( batch => {
      let body = new URLSearchParams();
      body.append( "sources", JSON.stringify( batch ) );
      body.append( "base_href", this.textarea.dataset.base_href || "" );
      body.append( "editor_preview", "1" );
      body.append( "format", "json" );
      return fetch( "/api/" + lang + "/markdown/transform_batch/", {
        method: "POST",
        body: body,
        credentials: "same-origin",
      } ).then( response => {
        if ( !response.ok ) {
          throw new Error( "HTTP " + response.status );
        }
        return response.json();
      } ).then( contents => {
        batch.forEach( ( source, i ) => {
          cache.set( this.cacheKey( source ), contents[ i ] );
        } );
      } );
    } ) );
  }

  // ---------------------------------------------------------------- changing the source

  /**
   * Writes the document into the editor and refreshes the blocks
   */
  applyDoc() {
    this.setSource( window.UTILS.MDBlockTokenizer.join( this.doc ) );
    this.refresh();
  }

  /**
   * Replaces the source in Ace by the given text.
   * Only the changed part is replaced, so Ace's undo history gets a single, minimal change.
   * @param {String} text
   * @param {Boolean} merge - the change is merged into the last step of the undo history (see applyInspectorChange())
   */
  setSource( text, merge ) {
    let editor = this.aceEditor;
    let session = editor.getSession();
    let doc = session.getDocument();
    let old = session.getValue();
    if ( old === text ) {
      return;
    }
    let prefix = 0;
    let max = Math.min( old.length, text.length );
    while ( prefix < max && old[ prefix ] === text[ prefix ] ) {
      prefix++;
    }
    let suffix = 0;
    while ( suffix < max - prefix && old[ old.length - 1 - suffix ] === text[ text.length - 1 - suffix ] ) {
      suffix++;
    }
    let Range = window.ace.require( "ace/range" ).Range;
    let start = doc.indexToPosition( prefix );
    let end = doc.indexToPosition( old.length - suffix );
    if ( merge ) {
      session.mergeUndoDeltas = true;
    } else {
      session.markUndoGroup();
    }
    doc.replace( new Range( start.row, start.column, end.row, end.column ), text.slice( prefix, text.length - suffix ) );
    session.markUndoGroup();
  }

  // Source typed by the user: surrounding blank lines would end up as block separators
  static cleanRaw( raw ) {
    return raw.replace( /^(?:[ \t]*\r?\n)+/, "" ).replace( /\s+$/, "" );
  }

  undo() {
    this.flushInspector();
    this.commitEdit();
    let session = this.aceEditor.getSession();
    if ( session.getUndoManager().canUndo() ) {
      session.getUndoManager().undo( session );
      this.refresh();
    }
  }

  redo() {
    this.flushInspector();
    this.commitEdit();
    let session = this.aceEditor.getSession();
    if ( session.getUndoManager().canRedo() ) {
      session.getUndoManager().redo( session );
      this.refresh();
    }
  }

  addHistoryButtons() {
    let bar = this.element.querySelector( ".preview-mode-toggler" );
    let group = document.createElement( "div" );
    group.className = "btn-group md-blocks__history";
    group.innerHTML =
      "<button type=\"button\" class=\"btn btn-outline-light js--undo\"><span class=\"fa-solid fa-rotate-left\"></span></button>" +
      "<button type=\"button\" class=\"btn btn-outline-light js--redo\"><span class=\"fa-solid fa-rotate-right\"></span></button>";
    this.undoButton = group.querySelector( ".js--undo" );
    this.redoButton = group.querySelector( ".js--redo" );
    this.undoButton.title = this.texts.undo + " (Ctrl+Z)";
    this.redoButton.title = this.texts.redo + " (Ctrl+Shift+Z)";
    this.undoButton.addEventListener( "click", () => this.undo() );
    // mousedown would commit an edited block before the click
    this.undoButton.addEventListener( "mousedown", e => e.preventDefault() );
    this.redoButton.addEventListener( "click", () => this.redo() );
    this.redoButton.addEventListener( "mousedown", e => e.preventDefault() );
    bar.insertBefore( group, bar.firstChild );
  }

  updateHistoryButtons() {
    let undoManager = this.aceEditor.getSession().getUndoManager();
    this.undoButton.disabled = !undoManager.canUndo();
    this.redoButton.disabled = !undoManager.canRedo();
  }

  // ---------------------------------------------------------------- editing blocks

  /**
   * Edits the block by its dedicated editor (when registered) or inline
   * @param {String} path
   */
  /**
   * Edits the block: in the inspector when it's shown and edits the block (double-click, Enter...),
   * in the inserter's dialog, or as text in the block
   * @param {String} path
   * @param {Object} options - { dialog: true } opens the dialog even when the inspector is shown
   *   (a button of the inspector opening a dialog doing more, e.g. the layout of a [row])
   */
  editBlock( path, options ) {
    this.commitEdit();
    let r = this.resolve( path );
    if ( !r ) {
      return;
    }
    let block = r.block;
    if ( this.inspectorShown && !( options && options.dialog ) && window.UTILS.MDBlockEditor.inspectorEditor( block ) ) {
      this.focusInspector( path );
      return;
    }
    let inserter = window.UTILS.MDEditorInserts.editorFor( block );
    if ( inserter ) {
      let raw = block.raw;
      window.UTILS.MDEditorInserts.run( inserter, {
        raw: raw,
        onSave: newRaw => {
          // the document may have been changed meanwhile, so the block is looked up again
          let found = null;
          this.walkBlocks( ( b, p ) => {
            found = found || ( b.raw === raw ? p : null );
          } );
          newRaw = window.UTILS.MDBlockEditor.cleanRaw( newRaw );
          if ( found !== null && newRaw !== raw ) {
            this.replaceBlock( found, newRaw );
          } else if ( found !== null ) {
            this.focusBlock( found );
          }
        },
        onCancel: () => {
          this.focusBlock( path );
        },
      } );
      return;
    }
    this.startEdit( { list: r.list, index: r.index, isNew: false, element: this.blockElement( path ), original: block.raw, value: block.raw, cursor: block.raw.length } );
  }

  /**
   * Starts editing a new block placed at the given position
   * @param {String} list
   * @param {Number} index
   * @param {String} template - MDBlockEditor.cursorMark marks the cursor position
   */
  addBlock( list, index, template ) {
    this.commitEdit();
    let mark = window.UTILS.MDBlockEditor.cursorMark;
    let cursor = template.indexOf( mark );
    let value = template.replace( mark, "" );
    if ( cursor < 0 ) {
      // nothing to fill in (e.g. a divider)
      this.insertBlock( list, index, value );
      return;
    }
    let el = document.createElement( "div" );
    el.className = "md-block md-block--new";
    this.startEdit( { list: list, index: index, isNew: true, element: el, original: "", value: value, cursor: cursor } );
  }

  startEdit( editing ) {
    let el = editing.element;
    el.classList.add( "md-block--editing" );

    let input = document.createElement( "textarea" );
    input.className = "form-control md-block__input";
    input.value = editing.value;
    input.spellcheck = true;
    let hint = document.createElement( "div" );
    hint.className = "md-block__hint";
    hint.textContent = this.texts.editHint;
    let wrap = document.createElement( "div" );
    wrap.className = "md-block__editor";
    wrap.appendChild( input );
    wrap.appendChild( hint );
    el.appendChild( wrap );

    editing.input = input;
    editing.wrap = wrap;
    this.editing = editing;
    this.setFormattingEnabled( true );
    if ( editing.isNew ) {
      this.refresh(); // places the new element
    }

    let autosize = () => {
      input.style.height = "auto";
      input.style.height = ( input.scrollHeight + 2 ) + "px";
    };
    input.addEventListener( "input", autosize );
    editing.autosize = autosize;
    // the inspector shows the block as it's written, at once: its fields compute changes from the source
    // they were filled from, a click into them right after typing must not lose the text typed
    input.addEventListener( "input", () => {
      if ( this.editing === editing && !( this.inspector && this.inspector.contains( document.activeElement ) ) ) {
        this.updateInspector();
      }
    } );
    input.addEventListener( "keydown", e => {
      if ( e.key === "Escape" ) {
        e.preventDefault();
        e.stopPropagation();
        this.cancelEdit();
      } else if ( e.key === "Enter" && ( e.ctrlKey || e.metaKey ) ) {
        e.preventDefault();
        this.commitEdit();
      } else if ( ( e.ctrlKey || e.metaKey ) && !e.shiftKey && !e.altKey && { b: 1, i: 1, k: 1 }[ e.key.toLowerCase() ] ) {
        // the same shortcuts as in the "Code" view
        e.preventDefault();
        this.applyFormat( { b: "bold", i: "italic", k: "link" }[ e.key.toLowerCase() ] );
      }
    } );
    input.addEventListener( "blur", () => {
      // a click on another block's button commits first; the timeout lets focus settle
      window.setTimeout( () => this.commitEditOnFocusLoss( editing ), 0 );
    } );
    autosize();
    input.focus();
    input.setSelectionRange( editing.cursor, editing.cursor );
    this.updateInspector();
  }

  /**
   * Finishes the edited block: writes it into the source (an emptied block is removed)
   */
  commitEdit() {
    let editing = this.editing;
    if ( !editing ) {
      return;
    }
    this.editing = null;
    let raw = window.UTILS.MDBlockEditor.cleanRaw( editing.input.value );
    this.finishEditElement( editing );
    let element = editing.element;
    let path = window.UTILS.MDBlockEditor.pathOf( editing.list, editing.index );

    if ( editing.isNew ) {
      element.remove();
      if ( raw ) {
        this.insertBlock( editing.list, editing.index, raw );
      } else {
        this.refresh();
      }
    } else if ( raw === editing.original ) {
      this.focusBlock( path );
    } else if ( !raw ) {
      this.removeBlock( path );
    } else {
      this.replaceBlock( path, raw );
    }
  }

  /**
   * Commits the edit when the focus left the edited block, except for the editor's toolbar:
   * the "Insert" dropdown takes the focus (Bootstrap focuses its toggle) and inserts into the edited block
   * @param {Object} editing
   */
  commitEditOnFocusLoss( editing ) {
    let active = document.activeElement;
    if ( this.editing !== editing || editing.suspended || active === editing.input ) {
      return;
    }
    if ( active && active.closest( ".md-toolbar" ) && this.container.contains( active ) ) {
      return; // committed when the focus leaves the toolbar too (see the constructor)
    }
    if ( this.inspector && ( this.inspectorPointer || this.inspector.contains( active ) ) ) {
      return; // the inspector shows the edited block; committed when the focus leaves it (see createInspector())
    }
    this.commitEdit();
  }

  cancelEdit() {
    let editing = this.editing;
    if ( !editing ) {
      return;
    }
    this.editing = null;
    this.finishEditElement( editing );
    if ( editing.isNew ) {
      editing.element.remove();
      this.refresh();
      this.focusBlock( window.UTILS.MDBlockEditor.pathOf( editing.list, editing.index - 1 ) );
    } else {
      this.focusBlock( window.UTILS.MDBlockEditor.pathOf( editing.list, editing.index ) );
    }
  }

  finishEditElement( editing ) {
    editing.wrap.remove();
    editing.element.classList.remove( "md-block--editing" );
    this.setFormattingEnabled( false );
  }

  /**
   * Applies a formatting button to the edited block, the same way as bootstrap-markdown-editor does in Ace:
   * wraps the selection (or a placeholder, left selected) or prefixes the selected lines
   * @param {String} name - data-btn of the button: "bold", "italic", "link", "image", "h1", "h2", "h3", "ul", "ol"
   */
  applyFormat( name ) {
    let input = this.editing.input;
    let start = input.selectionStart;
    let end = input.selectionEnd;
    let selected = input.value.slice( start, end );

    let wrap = ( before, after, placeholder, cursorInAfter ) => {
      let inner = selected || placeholder;
      let text = before + inner + after;
      if ( selected ) {
        // the cursor goes after the whole text, or into its end part (e.g. the url of a link)
        let cursor = start + before.length + inner.length + ( cursorInAfter === undefined ? after.length : cursorInAfter );
        this.replaceInputRange( start, end, text, cursor, cursor );
      } else {
        this.replaceInputRange( start, end, text, start + before.length, start + before.length + inner.length );
      }
    };

    let prefixLines = prefix => {
      let lineStart = input.value.lastIndexOf( "\n", start - 1 ) + 1;
      let lineEnd = input.value.indexOf( "\n", Math.max( end - ( end > start && input.value[ end - 1 ] === "\n" ? 1 : 0 ), start ) );
      if ( lineEnd < 0 ) {
        lineEnd = input.value.length;
      }
      let text = input.value.slice( lineStart, lineEnd ).split( "\n" ).map( line => prefix + " " + line ).join( "\n" );
      this.replaceInputRange( lineStart, lineEnd, text, lineStart + text.length, lineStart + text.length );
    };

    switch ( name ) {
      case "bold": wrap( "**", "**", "text" ); break;
      case "italic": wrap( "*", "*", "text" ); break;
      case "link": wrap( "[", "](http://)", "text", 9 ); break;
      case "image": wrap( "![", "](http://)", "text", 9 ); break;
      case "h1": prefixLines( "#" ); break;
      case "h2": prefixLines( "##" ); break;
      case "h3": prefixLines( "###" ); break;
      case "ul": prefixLines( "*" ); break;
      case "ol": prefixLines( "1." ); break;
    }
  }

  /**
   * Replaces a part of the edited block's text; done by "insertText" so that the browser's own undo (Ctrl+Z) works
   */
  replaceInputRange( start, end, text, selectionStart, selectionEnd ) {
    let input = this.editing.input;
    input.focus();
    input.setSelectionRange( start, end );
    let done = false;
    try {
      done = document.execCommand( "insertText", false, text );
    } catch ( e ) {
      done = false;
    }
    if ( !done ) {
      input.setRangeText( text, start, end, "end" );
      input.dispatchEvent( new Event( "input" ) );
    }
    input.setSelectionRange( selectionStart, selectionEnd );
  }

  insertBlock( list, index, raw ) {
    let doc = this.resolveList( list );
    if ( !doc ) {
      return;
    }
    doc.blocks.splice( index, 0, { type: "paragraph", raw: raw } );
    window.UTILS.MDBlockTokenizer.normalize( doc, [ index - 1, index ] );
    this.applyDoc();
    this.focusBlock( window.UTILS.MDBlockEditor.pathOf( list, index ) );
  }

  replaceBlock( path, raw ) {
    let r = this.resolve( path );
    if ( !r ) {
      return;
    }
    r.block.raw = raw;
    delete r.block.container; // the raw is the source of the block now
    window.UTILS.MDBlockTokenizer.normalize( r.doc, [ r.index - 1, r.index ] );
    this.applyDoc();
    this.focusBlock( path );
  }

  removeBlock( path ) {
    let r = this.resolve( path );
    if ( !r ) {
      return;
    }
    r.doc.blocks.splice( r.index, 1 );
    window.UTILS.MDBlockTokenizer.normalize( r.doc, [ r.index - 1 ] );
    let focusIndex = Math.min( r.index, r.doc.blocks.length - 1 );
    this.applyDoc();
    if ( focusIndex >= 0 ) {
      this.focusBlock( window.UTILS.MDBlockEditor.pathOf( r.list, focusIndex ) );
    }
  }

  /**
   * Writes the order of block elements left by dragging into the source;
   * a block dropped into another list (e.g. another column) is moved there
   * @param {Object} evt - SortableJS onEnd event
   */
  onSortEnd( evt ) {
    let moved = evt.item;
    let from = evt.from.dataset.list;
    let to = evt.to.dataset.list;
    let blocksOf = listEl => [ ...listEl.querySelectorAll( ":scope > .md-block:not(.md-block--new):not(.md-block--dragged)" ) ];
    let source = window.UTILS.MDBlockEditor.splitPath( moved.dataset.path );
    let targetIndex = blocksOf( evt.to ).indexOf( moved );

    if ( from === to ) {
      let order = blocksOf( evt.to ).map( el => window.UTILS.MDBlockEditor.splitPath( el.dataset.path ).index );
      if ( order.every( ( index, i ) => index === i ) ) {
        return;
      }
      window.UTILS.MDBlockTokenizer.reorder( this.resolveList( from ), order );
    } else {
      // both docs are looked up before anything is moved, paths of later blocks would change
      let sourceDoc = this.resolveList( from );
      let targetDoc = this.resolveList( to );
      if ( !sourceDoc || !targetDoc ) {
        this.refresh();
        return;
      }
      let block = sourceDoc.blocks.splice( source.index, 1 )[ 0 ];
      window.UTILS.MDBlockTokenizer.normalize( sourceDoc, [ source.index - 1 ] );
      targetDoc.blocks.splice( targetIndex, 0, block );
      window.UTILS.MDBlockTokenizer.normalize( targetDoc, [ targetIndex - 1, targetIndex ] );
    }
    this.applyDoc();
    if ( moved.isConnected && moved.dataset.path !== undefined ) {
      this.select( moved.dataset.path );
    }
    moved.focus( { preventScroll: true } );
  }

  /**
   * Moves the block one position up or down within its list (Alt+Up / Alt+Down)
   * @param {String} path
   * @param {Number} delta - -1 or 1
   */
  moveBlock( path, delta ) {
    let r = this.resolve( path );
    if ( !r ) {
      return;
    }
    let target = r.index + delta;
    if ( target < 0 || target >= r.doc.blocks.length ) {
      return;
    }
    let order = r.doc.blocks.map( ( block, i ) => i );
    order[ r.index ] = target;
    order[ target ] = r.index;
    window.UTILS.MDBlockTokenizer.reorder( r.doc, order );
    this.applyDoc();
    let targetPath = window.UTILS.MDBlockEditor.pathOf( r.list, target );
    this.focusBlock( targetPath );
    let el = this.blockElement( targetPath );
    if ( el ) {
      el.scrollIntoView( { block: "nearest" } );
    }
  }

  focusBlock( path ) {
    let el = this.blockElement( path );
    if ( el ) {
      this.select( path );
      el.focus( { preventScroll: true } );
    }
  }

  /**
   * Selects the block and moves the focus to the first field of the inspector, which flashes briefly
   * @param {String} path
   */
  focusInspector( path ) {
    this.select( path );
    let fields = this.inspector.querySelector( ".md-inspector__fields" );
    let field = fields && fields.querySelector( "input:not([type=hidden]):not([disabled]), select, textarea, button:not([disabled])" );
    if ( !field ) {
      this.focusBlock( path );
      return;
    }
    field.focus();
    fields.classList.remove( "md-inspector__fields--flash" );
    void fields.offsetWidth; // restarts the animation
    fields.classList.add( "md-inspector__fields--flash" );
  }

  // ---------------------------------------------------------------- the selected block and the inspector

  /**
   * Selects the block (null deselects); the selection stays when the focus leaves the block
   * @param {String|null} path
   */
  select( path, part ) {
    part = part === undefined ? null : part;
    if ( path !== this.selected || part !== this.selectedPart ) {
      this.flushInspector(); // a pending change of the inspector belongs to the block selected so far
    }
    let el = path === null || path === undefined ? null : this.blockElement( path );
    this.selected = el ? path : null;
    this.selectedElement = el;
    this.selectedPart = el ? part : null;
    this.updateSelection();
  }

  /**
   * Selects a part of a container block (e.g. a column of a [row]): the inspector shows its settings
   * (see inspectChild in md_editor_inserts.js), the container stays the selected block
   * @param {String} path - the container
   * @param {Number} index - the part (child)
   */
  selectPart( path, index ) {
    this.select( path, index );
  }

  /**
   * Keeps the selection on its block after the blocks were rendered again: on the same element
   * (its path may have changed, e.g. a block was added above it), or on the same path when the element was replaced
   */
  updateSelection() {
    let el = this.selectedElement;
    if ( !( el && el.isConnected && el.dataset.path !== undefined && this.viewport.contains( el ) ) ) {
      el = this.selected === null ? null : this.blockElement( this.selected );
    }
    this.selectedElement = el;
    this.selected = el ? el.dataset.path : null;
    let parts = el && el.mdBlock && el.mdBlock.container ? el.mdBlock.container.children.length : 0;
    if ( this.selectedPart === undefined || this.selectedPart === null || this.selectedPart >= parts ) {
      this.selectedPart = null;
    }
    [ ...this.viewport.querySelectorAll( ".md-block--selected" ) ].forEach( other => {
      if ( other !== el ) {
        other.classList.remove( "md-block--selected" );
      }
    } );
    if ( el ) {
      el.classList.add( "md-block--selected" );
    }
    let partEl = this.selectedPart !== null && el.mdLists ? el.mdLists[ this.selectedPart ] : null;
    [ ...this.viewport.querySelectorAll( ".md-blocks-list--selected" ) ].forEach( other => {
      if ( other !== partEl ) {
        other.classList.remove( "md-blocks-list--selected" );
      }
    } );
    if ( partEl ) {
      partEl.classList.add( "md-blocks-list--selected" );
    }
    this.updateInspector();
    this.drawSpacingHighlight(); // the block may have been rendered again
  }

  /**
   * Margin and padding of the selected block (or of its selected part, a column) drawn over it like in the browser's
   * developer tools, while a field of the spacing panel is hovered or focused (this.spacingHighlight = { property, side },
   * see spacing_editor.js); the highlighted property and side are stronger. Drawn in the block's element (positioned),
   * so it scrolls with it; drawn again when the block is rendered again.
   */
  drawSpacingHighlight() {
    if ( this.spacingOverlay ) {
      this.spacingOverlay.remove();
      this.spacingOverlay = null;
    }
    let highlight = this.spacingHighlight;
    let block = this.selectedElement;
    if ( !highlight || !block || !block.isConnected || !this.viewport.contains( block ) ) {
      return;
    }
    let target;
    if ( this.selectedPart !== null && this.selectedPart !== undefined ) {
      let list = block.mdLists && block.mdLists[ this.selectedPart ];
      target = list && list.parentElement; // the column holding the list of its blocks
    } else {
      target = block.querySelector( ":scope > .md-block__content > *" );
    }
    if ( !target ) {
      return;
    }
    let css = window.getComputedStyle( target );
    let sides = [ "top", "right", "bottom", "left" ];
    let size = prefix => {
      let result = {};
      sides.forEach( side => {
        let name = prefix.replace( "%s", side.charAt( 0 ).toUpperCase() + side.slice( 1 ) );
        result[ side ] = Math.max( 0, parseFloat( css[ name ] ) || 0 ); // a negative margin isn't drawn
      } );
      return result;
    };
    let margin = size( "margin%s" );
    let padding = size( "padding%s" );
    let border = size( "border%sWidth" );
    let r = target.getBoundingClientRect();
    let b = block.getBoundingClientRect();
    let widths = s => sides.map( side => s[ side ] + "px" ).join( " " );

    let overlay = document.createElement( "div" );
    overlay.className = "md-spacing-highlight";
    overlay.dataset.property = highlight.property;
    overlay.dataset.side = highlight.side || "all";
    overlay.style.left = ( r.left - b.left - block.clientLeft - margin.left ) + "px";
    overlay.style.top = ( r.top - b.top - block.clientTop - margin.top ) + "px";
    overlay.style.width = ( r.width + margin.left + margin.right ) + "px";
    overlay.style.height = ( r.height + margin.top + margin.bottom ) + "px";
    let marginBox = document.createElement( "div" );
    marginBox.className = "md-spacing-highlight__margin";
    marginBox.style.borderWidth = widths( margin );
    let paddingBox = document.createElement( "div" );
    paddingBox.className = "md-spacing-highlight__padding";
    paddingBox.style.left = ( margin.left + border.left ) + "px";
    paddingBox.style.top = ( margin.top + border.top ) + "px";
    paddingBox.style.width = Math.max( 0, r.width - border.left - border.right ) + "px";
    paddingBox.style.height = Math.max( 0, r.height - border.top - border.bottom ) + "px";
    paddingBox.style.borderWidth = widths( padding );
    overlay.appendChild( marginBox );
    overlay.appendChild( paddingBox );
    block.appendChild( overlay );
    this.spacingOverlay = overlay;
  }

  /**
   * Moves the selection to the previous or next visible block (in the order of the page, nested blocks included)
   * @param {Number} delta - -1 or 1
   */
  selectSibling( delta ) {
    let blocks = [ ...this.viewport.querySelectorAll( ".md-block[data-path]" ) ].filter( el => el.getClientRects().length );
    let i = blocks.indexOf( this.selectedElement );
    let target = blocks[ i < 0 ? ( delta > 0 ? 0 : blocks.length - 1 ) : i + delta ];
    if ( target ) {
      this.focusBlock( target.dataset.path );
      target.scrollIntoView( { block: "nearest" } );
    }
  }

  /**
   * Selects what the block is in: the part of its container (a column of a [row], a tab), or the container itself
   * ([div]); a selected part selects its container. Nothing happens at the top level.
   * The way to a container whose tab is covered by the tab of a nested container (both starting at the same place).
   * @param {String} path
   */
  selectParent( path ) {
    if ( path === this.selected && this.selectedPart !== null ) {
      this.focusBlock( path );
      return;
    }
    let parts = path.split( "/" );
    if ( parts.length < 3 ) {
      return;
    }
    // a nested block's path is "<container path>/<child index>/<index>"
    let containerPath = parts.slice( 0, -2 ).join( "/" );
    let childIndex = parseInt( parts[ parts.length - 2 ], 10 );
    let r = this.resolve( containerPath );
    if ( !r || !r.block.container ) {
      return;
    }
    let child = r.block.container.children[ childIndex ];
    this.focusBlock( containerPath );
    // a part with a name of its own, as in the inspector's path (see inspectorPath())
    if ( child && child.name !== r.block.name ) {
      this.selectPart( containerPath, childIndex );
    }
    let el = this.blockElement( containerPath );
    if ( el ) {
      el.scrollIntoView( { block: "nearest" } );
    }
  }

  /**
   * The inspector beside the blocks, showing the selected block; it's there only when the block view is wide
   * enough (typically in fullscreen), otherwise the blocks are edited by dialogs as before
   */
  createInspector() {
    this.inspector = document.createElement( "div" );
    this.inspector.className = "md-blocks__inspector";
    this.element.appendChild( this.inspector );
    this.inspector.addEventListener( "click", e => {
      let target = e.target.closest( "[data-path]" );
      if ( !target ) {
        return;
      }
      if ( target.classList.contains( "js--inspector-edit" ) ) {
        this.editBlock( target.dataset.path );
      } else if ( target.dataset.part !== undefined ) {
        this.selectPart( target.dataset.path, parseInt( target.dataset.part, 10 ) );
      } else {
        this.focusBlock( target.dataset.path );
      }
    } );
    // a panel highlights a part of the selected block (spacing_editor.js: its margin or padding)
    this.inspector.addEventListener( "mdinspector:highlight", e => {
      this.spacingHighlight = e.detail || null;
      this.drawSpacingHighlight();
    } );
    // changes of the fields are applied a moment after typing stops, at once when a field is left or by Enter
    this.inspector.addEventListener( "focusout", () => {
      this.flushInspector();
      // a block edited as text is committed when the focus leaves the inspector too (but not back into the block)
      let editing = this.editing;
      if ( editing ) {
        window.setTimeout( () => this.commitEditOnFocusLoss( editing ), 0 );
      }
    } );
    // a click into the inspector keeps the edit of a block; a button not focused by a click (Safari) gets the focus
    this.inspector.addEventListener( "pointerdown", e => {
      if ( !this.editing ) {
        return;
      }
      this.inspectorPointer = true;
      let control = e.target.closest( "button, input, select, textarea, a[href], [tabindex]" );
      document.addEventListener( "pointerup", () => window.setTimeout( () => {
        this.inspectorPointer = false;
        let editing = this.editing;
        if ( !editing || this.inspector.contains( document.activeElement ) ) {
          return;
        }
        if ( control && this.inspector.contains( control ) ) {
          control.focus();
        } else {
          this.commitEditOnFocusLoss( editing );
        }
      }, 0 ), { once: true } );
    } );
    this.inspector.addEventListener( "keydown", e => {
      if ( e.key === "Enter" && e.target.matches( "input" ) ) {
        e.preventDefault();
        this.flushInspector();
      }
    } );
    if ( window.ResizeObserver ) {
      new window.ResizeObserver( () => this.layoutInspector() ).observe( this.element );
    }
    this.updateInspector();
  }

  get inspectorShown() {
    return this.element.classList.contains( "md-blocks--inspector" );
  }

  layoutInspector() {
    let width = this.element.clientWidth;
    if ( !width ) {
      return; // hidden
    }
    let shown = width >= window.UTILS.MDBlockEditor.inspectorMinWidth;
    if ( shown !== this.inspectorShown ) {
      this.element.classList.toggle( "md-blocks--inspector", shown );
      this.adaptLayouts(); // the content got narrower or wider
    }
    if ( shown ) {
      // sticky in the scrolled block view, under the preview mode toolbar
      let toolbar = this.element.querySelector( ".preview-mode-toggler" );
      this.inspector.style.top = toolbar.offsetHeight + "px";
      this.inspector.style.maxHeight = ( this.element.clientHeight - toolbar.offsetHeight ) + "px";
    }
  }

  updateInspector() {
    if ( !this.inspector ) {
      return;
    }
    let texts = this.texts;
    let inspector = this.inspector;
    // a block edited as text (a new one too) is shown as it is being written, its changes go into its textarea
    let editing = this.editing && !this.editing.suspended ? this.editing : null;
    let edited = editing ? this.editedBlock( editing ) : null;
    let selected = editing ? window.UTILS.MDBlockEditor.pathOf( editing.list, editing.index ) : this.selected;
    let r = editing ? edited : ( this.selected === null ? null : this.resolve( this.selected ) );
    let raw = editing ? ( edited && edited.raw ) : ( r ? window.UTILS.MDBlockTokenizer.blockRaw( r.block ) : null );
    // the fields are kept while the same block is shown (rendering it again after a change of the fields
    // would take the focus away from them)
    let part = r && !editing ? this.selectedPart : null;
    let state = this.inspectorState;
    if ( state && r && state.path === selected && state.part === part && state.raw === raw && ( state.editing || null ) === editing ) {
      return;
    }
    if ( this.inspectorPending ) {
      return; // the change is being typed; the block will be the shown one once it's applied
    }
    this.inspectorState = r ? { path: selected, part: part, raw: raw, editing: editing } : null;
    inspector.innerHTML = "";
    if ( this.spacingHighlight ) {
      this.spacingHighlight = null; // the panel highlighting it is gone
      this.drawSpacingHighlight();
    }
    let el = ( tagName, className, text ) => {
      let node = document.createElement( tagName );
      node.className = className;
      if ( text !== undefined ) {
        node.textContent = text;
      }
      return node;
    };

    if ( !r ) {
      inspector.appendChild( el( "p", "md-inspector__empty", texts.inspectorEmpty ) );
      return;
    }

    // where the block is: its containers (and their children, e.g. a column), each one selectable;
    // a selected part (a column) is shown under its container
    let crumbs = this.inspectorPath( selected );
    if ( part !== null ) {
      crumbs.push( { path: selected, label: this.blockLabel( r.block ), child: null } );
    }
    // a part is shown in one line with its containers: "[row] › [col] Column 2"
    let title = el( "h3", "md-inspector__title" );
    let nav = el( "nav", part !== null ? "md-inspector__path md-inspector__path--title" : "md-inspector__path" );
    if ( crumbs.length ) {
      crumbs.forEach( crumb => {
        let btn = el( "button", "md-inspector__crumb", crumb.label );
        btn.type = "button";
        btn.dataset.path = crumb.path;
        nav.appendChild( btn );
        if ( crumb.child ) {
          let child = el( "button", "md-inspector__crumb md-inspector__crumb--child", crumb.child );
          child.type = "button";
          child.dataset.path = crumb.path;
          child.dataset.part = crumb.childIndex;
          nav.appendChild( child );
        }
      } );
    }
    if ( part !== null ) {
      nav.appendChild( el( "span", "md-inspector__current", "[" + r.block.container.children[ part ].name + "] " + this.childLabel( r.block, part ) ) );
      title.appendChild( nav );
    } else {
      if ( crumbs.length ) {
        inspector.appendChild( nav );
      }
      title.textContent = this.blockLabel( r.block );
    }
    inspector.appendChild( title );

    if ( part === null && r.block.type === "heading" ) {
      this.headingInspector( inspector, selected, raw, r.block );
      return;
    }

    // the type of a text block (paragraph, quote, list)
    if ( part === null && window.UTILS.MDBlockConvert && window.UTILS.MDBlockConvert.supports( r.block ) ) {
      this.typeInspector( inspector, selected, r.block );
    }

    let inserter = window.UTILS.MDEditorInserts.editorFor( r.block );
    let inspectFn = inserter && ( part !== null ? inserter.inspectChild : inserter.inspect );
    if ( inspectFn ) {
      // the inserter's own fields, its changes are applied as they are typed
      let fields = el( "div", "md-inspector__fields" );
      let path = selected;
      let shown = inspectFn.call( inserter, fields, {
        raw: raw,
        index: part,
        change: ( code, changeOptions ) => this.inspectorChange( path, raw, code, changeOptions ),
        edit: () => this.editBlock( path, { dialog: true } ),
        selectPart: index => this.selectPart( path, index ),
      } );
      if ( shown !== false ) {
        inspector.appendChild( fields );
        return;
      }
    }
    if ( part !== null ) {
      return; // nothing to set for the part
    }
    if ( editing ) {
      return; // edited already
    }
    inspector.appendChild( el( "p", "md-inspector__note", inserter ? texts.inspectorEditedInDialog : texts.inspectorEditedAsText ) );

    let edit = el( "button", "btn btn-sm btn-outline-primary js--inspector-edit" );
    edit.type = "button";
    edit.dataset.path = selected;
    edit.innerHTML = "<span class=\"fa-solid fa-pen\"></span> ";
    edit.appendChild( document.createTextNode( texts.edit ) );
    inspector.appendChild( edit );
  }

  /**
   * The block being edited as text, as it is written in its textarea
   * @param {Object} editing
   * @returns {Object|null} { block, raw }; null when more blocks are written
   */
  editedBlock( editing ) {
    let raw = editing.input.value;
    let blocks = raw.trim() ? window.UTILS.MDBlockTokenizer.tokenize( raw, this.tokenizerOptions ).blocks : [];
    if ( blocks.length > 1 ) {
      return null;
    }
    return { block: blocks[ 0 ] || { type: "paragraph", raw: "" }, raw: raw };
  }

  /**
   * A change made in the inspector to the block being edited as text: written into its textarea,
   * the selection kept on the same text
   * @param {String} code
   * @param {Object} options - see inspectorChange()
   */
  changeEdited( code, options ) {
    let editing = this.editing;
    let input = editing.input;
    let old = input.value;
    let prefix = 0;
    while ( prefix < old.length && prefix < code.length && old[ prefix ] === code[ prefix ] ) {
      prefix++;
    }
    let move = pos => pos > prefix ? Math.max( prefix, pos + code.length - old.length ) : pos;
    let start = move( input.selectionStart );
    let end = move( input.selectionEnd );
    input.value = code;
    input.setSelectionRange( start, end );
    if ( editing.autosize ) {
      editing.autosize();
    }
    if ( options && options.render ) {
      this.inspectorState = null;
      this.updateInspector();
    } else if ( this.inspectorState ) {
      this.inspectorState.raw = code;
    }
  }

  /**
   * A heading in the inspector: its type and level (typeInspector(): H1 to H6, or another type), CSS classes and id
   * (special attributes of PHP Markdown Extra: "## Title {#anchor .lead}"); its text is edited in the block
   * @param {Element} inspector
   * @param {String} path
   * @param {String} raw
   * @param {Object} block
   */
  headingInspector( inspector, path, raw, block ) {
    this.typeInspector( inspector, path, block );
    let fields = document.createElement( "div" );
    fields.className = "md-inspector__fields";

    // classes and id; every change is computed from the source the fields were filled from
    let attrs = window.UTILS.MDBlockTokenizer.headingAttrs( raw );
    let id = "md_inspector_heading_" + ( ++window.UTILS.MDBlockEditor.inspectorCount );
    let classLabel = document.createElement( "div" );
    classLabel.className = "form-label mt-2";
    classLabel.id = id + "_class";
    classLabel.textContent = this.texts.headingClass;
    let classGroup = document.createElement( "div" );
    classGroup.className = "mb-2";
    classGroup.setAttribute( "role", "group" );
    classGroup.setAttribute( "aria-labelledby", classLabel.id );
    let idLabel = document.createElement( "label" );
    idLabel.className = "form-label";
    idLabel.htmlFor = id + "_id";
    idLabel.textContent = this.texts.headingId;
    let idInput = document.createElement( "input" );
    idInput.type = "text";
    idInput.className = "form-control form-control-sm";
    idInput.id = id + "_id";
    idInput.value = attrs.id;
    idInput.autocomplete = "off";
    idInput.spellcheck = false;
    let idHint = document.createElement( "div" );
    idHint.className = "form-text text-muted small";
    idHint.textContent = this.texts.headingIdHint;
    let classEditor;
    let changed = () => {
      let code = window.UTILS.MDBlockTokenizer.setHeadingAttrs( raw, { classes: classEditor.getValue(), id: idInput.value } );
      this.inspectorChange( path, raw, code );
    };
    classEditor = new window.UTILS.CssClassEditor( classGroup, { value: attrs.classes.join( " " ), onChange: changed } );
    idInput.addEventListener( "input", changed );
    // the id as written (only characters allowed by Markdown Extra) when the field is left
    idInput.addEventListener( "change", () => {
      idInput.value = window.UTILS.MDBlockTokenizer.headingAttrs( window.UTILS.MDBlockTokenizer.setHeadingAttrs( raw, { classes: [], id: idInput.value } ) ).id;
    } );
    fields.appendChild( classLabel );
    fields.appendChild( classGroup );
    fields.appendChild( idLabel );
    fields.appendChild( idInput );
    fields.appendChild( idHint );

    if ( !this.editing ) {
      let note = document.createElement( "p" );
      note.className = "md-inspector__note mt-2 mb-0";
      note.textContent = this.texts.inspectorEditedAsText;
      fields.appendChild( note );
    }
    inspector.appendChild( fields );
  }

  static inspectorCount = 0;

  /**
   * A change made in the inspector's fields; applied when typing stops (see flushInspector())
   * @param {String} path - the block shown in the inspector
   * @param {String} raw - its source the fields were filled from
   * @param {String} code - its new source
   * @param {Object} options - { immediate: true } for a change made at once (e.g. adding a tab):
   *   applied without waiting and never merged with other changes in the undo history;
   *   { render: true } renders the inspector again from the new source (the fields don't show the change themselves)
   */
  inspectorChange( path, raw, code, options ) {
    if ( this.editing && this.inspectorState && this.inspectorState.editing === this.editing ) {
      this.changeEdited( code, options );
      return;
    }
    let immediate = !!( options && options.immediate );
    let active = document.activeElement;
    this.inspectorPending = {
      path: path,
      raw: raw,
      code: code,
      field: !immediate && active && this.inspector.contains( active ) ? active : null,
      render: !!( options && options.render ),
    };
    window.clearTimeout( this.inspectorTimer );
    if ( immediate ) {
      this.flushInspector();
      return;
    }
    this.inspectorTimer = window.setTimeout( () => this.flushInspector(), window.UTILS.MDBlockEditor.inspectorDelay );
  }

  /**
   * Writes the pending change of the inspector into the source. Changes of one field in a row are merged
   * into one step of the undo history, unless something else was done meanwhile.
   */
  flushInspector() {
    window.clearTimeout( this.inspectorTimer );
    let pending = this.inspectorPending;
    if ( !pending ) {
      return;
    }
    this.inspectorPending = null;
    let state = this.inspectorState;
    let base = state && state.path === pending.path ? state.raw : pending.raw; // the source after the last applied change
    let code = window.UTILS.MDBlockEditor.cleanRaw( pending.code );

    // the block is found by its source, the path may lead to another block after other changes
    let path = pending.path;
    let r = this.resolve( path );
    if ( !r || window.UTILS.MDBlockTokenizer.blockRaw( r.block ) !== base ) {
      path = null;
      this.walkBlocks( ( b, p ) => {
        path = path || ( window.UTILS.MDBlockTokenizer.blockRaw( b ) === base ? p : null );
      } );
      r = path === null ? null : this.resolve( path );
    }
    if ( !r || code === base || !code ) {
      return;
    }

    let undoManager = this.aceEditor.getSession().getUndoManager();
    let last = this.lastInspectorChange;
    let merge = !!( last && pending.field && last.field === pending.field && last.revision === undoManager.getRevision() );

    r.block.raw = code;
    delete r.block.container; // the raw is the source of the block now
    window.UTILS.MDBlockTokenizer.normalize( r.doc, [ r.index - 1, r.index ] );
    this.setSource( window.UTILS.MDBlockTokenizer.join( this.doc ), merge );
    this.lastInspectorChange = { field: pending.field, revision: undoManager.getRevision() };
    if ( this.inspectorState && this.inspectorState.path === pending.path ) {
      // the fields show it already, unless they are to be rendered again
      this.inspectorState = pending.render ? null : { path: path, part: this.inspectorState.part, raw: code };
    }
    if ( path !== this.selected ) {
      this.selected = path;
      this.selectedElement = null;
    }
    this.refresh();
  }

  /**
   * Name of a part of a container: its name attribute (a tab), or its kind and number ("Column 2")
   * @param {Object} block - a container block
   * @param {Number} index
   * @returns {String}
   */
  childLabel( block, index ) {
    let child = block.container.children[ index ];
    let name = child.attrs && child.attrs.name;
    if ( name ) {
      return name;
    }
    // numbered when there are more of them ("Column 2"), not the only content of a [collapse]
    let label = this.texts.childNames[ child.name ] || child.name;
    return block.container.children.length > 1 ? label + " " + ( index + 1 ) : label;
  }

  /**
   * Containers of the block, the outermost first: [ { path, label, child } ], child names the part
   * of the container the block is in ("Column 2", a tab's name), null for a container with one part ([div])
   * @param {String} path
   * @returns {Array}
   */
  inspectorPath( path ) {
    let crumbs = [];
    let parts = path.split( "/" );
    // a nested block's path is "<container path>/<child index>/<index>"
    for ( let i = 1; i + 1 < parts.length; i += 2 ) {
      let containerPath = parts.slice( 0, i ).join( "/" );
      let r = this.resolve( containerPath );
      if ( !r || !r.block.container ) {
        break;
      }
      let childIndex = parseInt( parts[ i ], 10 );
      let child = r.block.container.children[ childIndex ];
      let childLabel = child && child.name !== r.block.name ? this.childLabel( r.block, childIndex ) : null;
      crumbs.push( { path: containerPath, label: this.blockLabel( r.block ), child: childLabel, childIndex: childIndex } );
    }
    return crumbs;
  }

  // ---------------------------------------------------------------- inserting registered things

  /**
   * Inserts a thing registered in UTILS.MDEditorInserts (called from the "Insert" dropdown):
   * into the edited block at the cursor, or as a new block after the last focused one
   * @param {Object} item
   */
  insertItem( item ) {
    let editing = this.editing;
    if ( !editing ) {
      let last = this.selected !== null && this.resolve( this.selected );
      if ( last ) {
        this.insertItemAsBlock( item, last.list, last.index + 1 );
      } else {
        this.insertItemAsBlock( item, "", this.doc.blocks.length );
      }
      return;
    }
    // the dialog takes the focus; the edit must not be committed by the textarea's blur meanwhile
    let input = editing.input;
    let start = input.selectionStart;
    let end = input.selectionEnd;
    editing.suspended = true;
    let resume = () => {
      editing.suspended = false;
      if ( this.editing === editing ) {
        input.focus();
        input.setSelectionRange( start, end );
      }
    };
    window.UTILS.MDEditorInserts.run( item, {
      onSave: code => {
        resume();
        if ( this.editing !== editing ) {
          return;
        }
        if ( !item.inline ) {
          // a block needs a blank line before and after it (unless it's at the beginning or the end)
          let before = input.value.slice( 0, start );
          let after = input.value.slice( end );
          let newlines = ( text, re ) => ( text.match( re ) || [ "" ] )[ 0 ].split( "\n" ).length - 1;
          if ( before.trim() ) {
            code = "\n".repeat( Math.max( 0, 2 - newlines( before, /(?:\n[ \t]*)*$/ ) ) ) + code;
          }
          if ( after.trim() ) {
            code = code + "\n".repeat( Math.max( 0, 2 - newlines( after, /^(?:[ \t]*\n)*/ ) ) );
          }
        }
        this.replaceInputRange( start, end, code, start + code.length, start + code.length );
      },
      onCancel: resume,
    } );
  }

  /**
   * Opens the registered thing and inserts the result as a new block at the given position
   * @param {Object} item
   * @param {String} list
   * @param {Number} index
   */
  insertItemAsBlock( item, list, index ) {
    window.UTILS.MDEditorInserts.run( item, {
      onSave: code => {
        code = window.UTILS.MDBlockEditor.cleanRaw( code );
        let doc = this.resolveList( list );
        if ( code && doc ) {
          this.insertBlock( list, Math.min( index, doc.blocks.length ), code );
        }
      },
      onCancel: () => {
        this.focusBlock( window.UTILS.MDBlockEditor.pathOf( list, index - 1 ) );
      },
    } );
  }

  // ---------------------------------------------------------------- copy, cut and paste

  // The copied block is kept in localStorage, so it can be pasted on another page too
  static clipboardKey = "md_block_editor_clipboard";
  static memoryClipboard = null;

  static readClipboard() {
    try {
      let raw = window.localStorage.getItem( window.UTILS.MDBlockEditor.clipboardKey );
      if ( raw !== null ) {
        return raw;
      }
    } catch ( e ) {
      // storage not available
    }
    return window.UTILS.MDBlockEditor.memoryClipboard;
  }

  /**
   * Stores the source of a block; it's put into the system clipboard too, so it can be pasted as text anywhere
   * @param {String} raw
   */
  static writeClipboard( raw ) {
    window.UTILS.MDBlockEditor.memoryClipboard = raw;
    try {
      window.localStorage.setItem( window.UTILS.MDBlockEditor.clipboardKey, raw );
    } catch ( e ) {
      // storage not available
    }
    if ( navigator.clipboard && navigator.clipboard.writeText ) {
      navigator.clipboard.writeText( raw ).catch( () => {} );
    }
  }

  copyBlock( path ) {
    let r = this.resolve( path );
    if ( r ) {
      window.UTILS.MDBlockEditor.writeClipboard( window.UTILS.MDBlockTokenizer.blockRaw( r.block ) );
      this.focusBlock( path );
    }
  }

  cutBlock( path ) {
    let r = this.resolve( path );
    if ( r ) {
      window.UTILS.MDBlockEditor.writeClipboard( window.UTILS.MDBlockTokenizer.blockRaw( r.block ) );
      this.removeBlock( path );
    }
  }

  /**
   * Pastes the copied block at the given position
   * @param {String} list
   * @param {Number} index
   */
  pasteBlock( list, index ) {
    let copied = window.UTILS.MDBlockEditor.readClipboard();
    if ( copied && this.canPasteInto( list, copied ) ) {
      this.insertBlock( list, index, copied );
    }
  }

  /**
   * A container can't get into a child of its own kind (no [row] in a column, no [tabs] in a tab), see makeSortable()
   * @param {String} list
   * @param {String} raw
   * @returns {Boolean}
   */
  canPasteInto( list, raw ) {
    if ( list === "" ) {
      return true;
    }
    let owner = this.resolve( list.slice( 0, list.lastIndexOf( "/" ) ) );
    if ( !owner ) {
      return false;
    }
    let containers = this.tokenizerOptions.containers || window.UTILS.MDBlockTokenizer.defaultContainers;
    let config = containers[ owner.block.name ];
    if ( !config || config.nestable ) {
      return true;
    }
    let tags = window.UTILS.MDShortcodes.scanTags( raw.trim(), [ owner.block.name ] );
    return !( tags.length && !tags[ 0 ].closing && tags[ 0 ].start === 0 );
  }

  // ---------------------------------------------------------------- menus

  /**
   * The "add block" menu: the copied block, new blocks and things registered in UTILS.MDEditorInserts
   * @param {Element} button
   * @param {String} list
   * @param {Number} index - position of the new block in the list
   */
  openMenu( button, list, index ) {
    let items = [];
    let copied = window.UTILS.MDBlockEditor.readClipboard();
    if ( copied ) {
      items.push( {
        icon: "fa-paste",
        label: this.texts.paste,
        title: copied.slice( 0, 200 ),
        disabled: !this.canPasteInto( list, copied ),
        onClick: () => this.insertBlock( list, index, copied ),
      } );
      items.push( { divider: true } );
    }
    window.UTILS.MDBlockEditor.newBlockTemplates.filter( item => this.blockAllowed( item.type ) ).forEach( item => {
      items.push( {
        label: this.texts.types[ item.type ] || item.type,
        onClick: () => this.addBlock( list, index, item.template ),
      } );
    } );
    let inserters = window.UTILS.MDEditorInserts.items().filter( item => !item.inline && this.blockAllowed( item.block ) );
    if ( inserters.length ) {
      items.push( { divider: true } );
    }
    inserters.forEach( item => {
      items.push( {
        html: item.text,
        title: item.title,
        onClick: () => this.insertItemAsBlock( item, list, index ),
      } );
    } );
    this.showMenu( button, items );
  }

  /**
   * The menu of a block (the "more" button on its toolbar)
   * @param {Element} button
   * @param {String} path
   */
  openBlockMenu( button, path ) {
    this.showMenu( button, [
      { icon: "fa-scissors", label: this.texts.cut, title: "Ctrl+X", onClick: () => this.cutBlock( path ) },
      { icon: "fa-copy", label: this.texts.copy, title: "Ctrl+C", onClick: () => this.copyBlock( path ) },
    ].concat( this.convertMenuItem( button, path ) ).concat( this.wrapMenuItem( path ) ).concat( [
      { divider: true },
      { icon: "fa-code", label: this.texts.showSource, title: this.texts.showSourceTitle, onClick: () => this.showSource( path ) },
    ] ) );
  }

  /**
   * "Convert to" of the block's menu: opens a menu of the types the block can be converted to (md_block_convert.js);
   * nothing for a block that isn't converted
   * @param {Element} button
   * @param {String} path
   * @returns {Array}
   */
  convertMenuItem( button, path ) {
    let r = this.resolve( path );
    let MDBlockConvert = window.UTILS.MDBlockConvert;
    if ( !MDBlockConvert || !r || !MDBlockConvert.supports( r.block ) || this.editing ) {
      return [];
    }
    return [ {
      icon: "fa-right-left",
      label: this.texts.convertTo + "…",
      onClick: () => {
        let targets = MDBlockConvert.targets( r.block, this.tokenizerOptions, type => this.blockAllowed( type ) );
        this.showMenu( button, targets.map( target => ( {
          html: this.convertLabelHtml( target ),
          title: target.disabled ? this.convertReason( target.disabled ) : "",
          disabled: !target.raw,
          onClick: () => this.convertBlock( path, target ),
        } ) ) );
      },
    } ];
  }

  /**
   * "Wrap in [div]" of the block's menu; nothing for a block that can't be wrapped (see MDBlockConvert.canWrap())
   * @param {String} path
   * @returns {Array}
   */
  wrapMenuItem( path ) {
    let r = this.resolve( path );
    let MDBlockConvert = window.UTILS.MDBlockConvert;
    if ( !MDBlockConvert || !r || this.editing || !this.blockAllowed( "div" ) || !MDBlockConvert.canWrap( r.block, "div", this.tokenizerOptions ) ) {
      return [];
    }
    return [ { icon: "fa-object-group", label: this.texts.wrapInDiv, onClick: () => this.wrapBlock( path, "div" ) } ];
  }

  /**
   * Wraps the block into a container (a [div]); one step of the undo history, the container is selected
   * (its inspector shows its fields)
   * @param {String} path
   * @param {String} name
   */
  wrapBlock( path, name ) {
    this.flushInspector();
    let r = this.resolve( path );
    if ( r && !this.editing && window.UTILS.MDBlockConvert.canWrap( r.block, name, this.tokenizerOptions ) ) {
      this.replaceBlock( path, window.UTILS.MDBlockConvert.wrap( r.block, name ) );
    }
  }

  // The name of a target type of a conversion; { icon, text }
  convertLabel( target ) {
    let t = this.texts;
    switch ( target.target ) {
      case "heading": return { icon: null, short: "H" + target.level, text: t.convertHeading.replace( "%s", target.level ) };
      case "quote": return { icon: "fa-quote-left", text: t.convertQuote };
      case "list": return target.ordered ? { icon: "fa-list-ol", text: t.convertOrderedList } : { icon: "fa-list-ul", text: t.convertBulletList };
      case "code": return { icon: "fa-code", text: t.convertCode };
      default: return { icon: "fa-paragraph", text: t.convertParagraph };
    }
  }

  convertLabelHtml( target ) {
    let label = this.convertLabel( target );
    let escape = s => String( s ).replace( /[&<>"]/g, c => ( { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[ c ] ) );
    let icon = label.icon ? "<span class=\"fa-solid " + label.icon + "\"></span>" : "<span class=\"md-blocks__menu-icon-text\">" + label.short + "</span>";
    let check = target.current ? " <span class=\"fa-solid fa-check ml-auto\" aria-hidden=\"true\"></span>" : "";
    return icon + "<span>" + escape( label.text ) + "</span>" + check;
  }

  // Why a conversion isn't possible (md_block_convert.js: oneLine, attributes, complex, invalid)
  convertReason( reason ) {
    let key = "convert" + reason.charAt( 0 ).toUpperCase() + reason.slice( 1 );
    return this.texts[ key ] || this.texts.convertInvalid;
  }

  /**
   * Converts the block to the target type (see md_block_convert.js); one step of the undo history.
   * The block edited as text is converted in its textarea; a conversion to more blocks (paragraphs) keeps
   * the first one selected.
   * @param {String} path
   * @param {Object} target - { target, level, ordered }
   * @returns {Boolean} converted
   */
  convertBlock( path, target ) {
    this.flushInspector();
    let editing = this.editing && this.inspectorState && this.inspectorState.editing === this.editing && this.inspectorState.path === path;
    let raw, block;
    if ( editing ) {
      let edited = this.editedBlock( this.editing );
      raw = edited && edited.raw;
      block = edited && edited.block;
    } else if ( !this.editing ) {
      let r = this.resolve( path );
      raw = r && window.UTILS.MDBlockTokenizer.blockRaw( r.block );
      block = r && r.block;
    }
    if ( !block ) {
      return false;
    }
    let result = window.UTILS.MDBlockConvert.convert( block, target, this.tokenizerOptions );
    if ( !result || !result.raw ) {
      return false;
    }
    if ( editing ) {
      this.inspectorChange( path, raw, result.raw, { immediate: true, render: true } );
    } else {
      this.replaceBlock( path, result.raw );
    }
    return true;
  }

  /**
   * The type of a text block in the inspector (paragraph, heading 1-6, quote, lists, code), see convertBlock()
   * @param {Element} container
   * @param {String} path
   * @param {Object} block
   */
  typeInspector( container, path, block ) {
    let targets = window.UTILS.MDBlockConvert.targets( block, this.tokenizerOptions, type => this.blockAllowed( type ) );
    let fields = document.createElement( "div" );
    fields.className = "md-inspector__fields md-inspector__types";
    let label = document.createElement( "div" );
    label.className = "form-label";
    label.id = "md_inspector_type_" + ( ++window.UTILS.MDBlockEditor.inspectorCount );
    label.textContent = this.texts.blockType;
    fields.appendChild( label );
    let rows = [ targets.filter( t => t.target === "paragraph" || t.target === "heading" ), targets.filter( t => t.target !== "paragraph" && t.target !== "heading" ) ]
      .filter( row => row.length );
    rows.forEach( ( row, rowIndex ) => {
      let group = document.createElement( "div" );
      group.className = "btn-group btn-group-sm md-inspector__type-group" + ( rowIndex ? " mt-1" : "" );
      group.setAttribute( "role", "group" );
      group.setAttribute( "aria-labelledby", label.id );
      row.forEach( target => {
        let name = this.convertLabel( target );
        let btn = document.createElement( "button" );
        btn.type = "button";
        btn.className = "btn " + ( target.current ? "btn-primary" : "btn-outline-secondary" );
        btn.dataset.target = target.target + ( target.level || "" ) + ( target.ordered ? "-ordered" : "" );
        if ( name.icon ) {
          btn.innerHTML = "<span class=\"fa-solid " + name.icon + "\" aria-hidden=\"true\"></span>";
        } else {
          btn.textContent = name.short;
        }
        btn.title = name.text + ( target.disabled ? " – " + this.convertReason( target.disabled ) : "" );
        btn.setAttribute( "aria-label", name.text );
        btn.setAttribute( "aria-pressed", target.current ? "true" : "false" );
        // a disabled button can't show its title in every browser: aria-disabled, the click does nothing
        if ( target.disabled ) {
          btn.setAttribute( "aria-disabled", "true" );
          btn.classList.add( "disabled" );
        }
        btn.addEventListener( "click", () => {
          if ( target.current || target.disabled || !this.convertBlock( path, target ) ) {
            return;
          }
          // the focus stays on the button of the type (the inspector is rendered again)
          let pressed = this.inspector && this.inspector.querySelector( ".md-inspector__types [data-target='" + btn.dataset.target + "']" );
          if ( pressed ) {
            pressed.focus();
          }
        } );
        group.appendChild( btn );
      } );
      fields.appendChild( group );
    } );
    container.appendChild( fields );
  }

  /**
   * Shows a menu under the button
   * @param {Element} button
   * @param {Array} items - [ { label or html, icon, title, disabled, onClick } or { divider: true } ]
   */
  showMenu( button, items ) {
    this.closeMenu();
    let menu = document.createElement( "div" );
    menu.className = "md-blocks__menu";
    items.forEach( item => {
      if ( item.divider ) {
        let divider = document.createElement( "div" );
        divider.className = "md-blocks__menu-divider";
        menu.appendChild( divider );
        return;
      }
      let btn = document.createElement( "button" );
      btn.type = "button";
      btn.className = "md-blocks__menu-item";
      if ( item.html ) {
        btn.innerHTML = item.html;
      } else {
        if ( item.icon ) {
          btn.innerHTML = "<span class=\"fa-solid " + item.icon + "\"></span>";
        }
        let label = document.createElement( "span" );
        label.textContent = item.label;
        btn.appendChild( label );
      }
      btn.title = item.title || "";
      btn.disabled = !!item.disabled;
      btn.addEventListener( "click", () => {
        this.closeMenu();
        item.onClick();
      } );
      menu.appendChild( btn );
    } );
    this.element.appendChild( menu );
    // a hidden button (shown on hover only, e.g. when triggered from keyboard) is replaced by its block
    this.menu = menu;
    this.menuAnchor = button.getClientRects().length ? button : ( button.closest( ".md-block" ) || this.appendButton );
    // in the top layer (Popover API), so the menu is not clipped by the scrolled block view
    // and doesn't stretch its scrolled area; it stays in its place in the DOM, so it keeps its styles and events
    if ( menu.showPopover ) {
      menu.popover = "manual";
      menu.showPopover();
    }
    this.positionMenu();
    let first = menu.querySelector( "button:not(:disabled)" );
    if ( first ) {
      first.focus( { preventScroll: true } );
    }
  }

  /**
   * Places the menu under its button (above it when there's no room below), within the window;
   * a menu whose button was scrolled out of the block view is closed
   */
  positionMenu() {
    let menu = this.menu;
    if ( !menu ) {
      return;
    }
    let rect = this.menuAnchor.getBoundingClientRect();
    let view = this.element.getBoundingClientRect();
    if ( !this.menuAnchor.isConnected || rect.bottom < view.top || rect.top > view.bottom ) {
      this.closeMenu();
      return;
    }
    let width = menu.offsetWidth;
    let height = menu.offsetHeight;
    let top = rect.bottom + 4;
    if ( top + height > window.innerHeight - 4 ) {
      let above = rect.top - 4 - height;
      top = above >= 4 ? above : Math.max( 4, window.innerHeight - 4 - height );
    }
    let left = rect.left + rect.width / 2 - width / 2;
    menu.style.top = top + "px";
    menu.style.left = Math.max( 4, Math.min( left, window.innerWidth - width - 4 ) ) + "px";
  }

  closeMenu() {
    if ( this.menu ) {
      this.menu.remove();
      this.menu = null;
      this.menuAnchor = null;
    }
  }

  // ---------------------------------------------------------------- events

  /**
   * Clicks inside rendered blocks must not leave the page (links in content, images opening in a gallery...),
   * interactive components (tabs, collapses, sliders) keep working
   */
  onClick( e ) {
    let target = e.target;
    if ( target.closest( ".md-block__editor" ) ) {
      return;
    }

    // a click into an empty editor, or below the last block of a list, starts writing a new paragraph there
    let listEl = target.classList.contains( "md-blocks-list" ) ? target : ( target.classList.contains( "md-blocks__message" ) ? target.parentElement : null );
    if ( listEl ) {
      let doc = this.resolveList( listEl.dataset.list );
      let blocks = listEl.querySelectorAll( ":scope > .md-block" );
      let last = blocks[ blocks.length - 1 ];
      if ( doc && !this.busyAtMousedown && ( !last || e.clientY > last.getBoundingClientRect().bottom ) ) {
        this.addBlock( listEl.dataset.list, doc.blocks.length, window.UTILS.MDBlockEditor.cursorMark );
      } else if ( !this.busyAtMousedown ) {
        this.select( null ); // a click between blocks
      }
      return;
    }

    if ( this.editing && target.closest( ".js--add-block, .js--select-parent, .js--edit-block, .js--block-menu, .js--remove-block, .js--retry" ) ) {
      // the edited block is saved first, it may change positions of the other blocks
      this.commitEdit();
      if ( !target.isConnected ) {
        e.preventDefault();
        return;
      }
    }
    let blockEl = target.closest( ".md-block" );
    let path = blockEl ? blockEl.dataset.path : null;

    let addButton = target.closest( ".js--add-block" );
    if ( addButton ) {
      if ( addButton.classList.contains( "md-blocks__append" ) ) {
        // at the end of the list the button belongs to
        let listEl = addButton.parentElement;
        let doc = this.resolveList( listEl.dataset.list );
        this.openMenu( addButton, listEl.dataset.list, doc ? doc.blocks.length : 0 );
      } else {
        let { list, index } = window.UTILS.MDBlockEditor.splitPath( path );
        this.openMenu( addButton, list, index + 1 );
      }
    } else if ( !blockEl ) {
      return;
    } else if ( target.closest( ".js--select-parent" ) ) {
      this.selectParent( path );
    } else if ( target.closest( ".js--edit-block" ) ) {
      this.editBlock( path );
    } else if ( target.closest( ".js--block-menu" ) ) {
      this.openBlockMenu( target.closest( ".js--block-menu" ), path );
    } else if ( target.closest( ".js--remove-block" ) ) {
      this.removeBlock( path );
    } else if ( target.closest( ".js--edit-object" ) ) {
      this.refreshIobjectsOnFocus = true;
      return; // the link opens in a new tab
    } else if ( target.closest( ".js--retry" ) ) {
      this.refresh();
    } else if ( !target.closest( "a[href]" ) ) {
      if ( this.isSecondClick( e, blockEl ) ) {
        this.editBlock( path );
      }
      return;
    }
    e.preventDefault();
  }

  /**
   * A click into the block that was already selected starts editing it (the first click only selects it),
   * when the block is edited inline (not by a dialog: a container or an inserter's block would open it by every click)
   * and the click was not meant for something in the content (a link, a tab, a slider...) or for selecting text
   * @param {MouseEvent} e
   * @param {Element} blockEl
   * @returns {Boolean}
   */
  isSecondClick( e, blockEl ) {
    if ( this.busyAtMousedown || this.selectedAtMousedown === null || this.selectedAtMousedown !== blockEl.dataset.path || e.detail > 1 ) {
      return false;
    }
    if ( blockEl.classList.contains( "md-block--editing" ) ) {
      return false;
    }
    if ( e.target.closest( "a, button, input, select, textarea, label, summary, video, audio, [role=tab], [data-toggle], [data-bs-toggle], .swiper, .md-block__bar, .md-block__add" ) ) {
      return false;
    }
    if ( !window.getSelection().isCollapsed ) {
      return false;
    }
    let r = this.resolve( blockEl.dataset.path );
    return !!r && !r.block.container && !window.UTILS.MDEditorInserts.editorFor( r.block );
  }

  onDblClick( e ) {
    let blockEl = e.target.closest( ".md-block" );
    if ( !blockEl || blockEl.classList.contains( "md-block--editing" ) || e.target.closest( ".md-block__toolbar, .md-block__add, .md-blocks__append" ) ) {
      return;
    }
    e.preventDefault();
    window.getSelection().removeAllRanges(); // a double-click selects a word
    this.editBlock( blockEl.dataset.path );
  }

  onKeyDown( e ) {
    if ( e.key === "Escape" && this.menu ) {
      e.preventDefault(); // handled, so it doesn't leave the fullscreen too (see md_editor_fullscreen.js)
      // the focus goes back to the block (or the button) the menu was opened from, not to the page,
      // so the next Esc deselects the block before leaving the fullscreen
      let anchor = this.menuAnchor;
      this.closeMenu();
      let back = anchor && anchor.isConnected ? ( anchor.closest( ".md-block[data-path]" ) || anchor ) : null;
      if ( back ) {
        back.focus( { preventScroll: true } );
      }
      return;
    }
    if ( e.target.closest( "textarea, input, select, [contenteditable]" ) ) {
      return;
    }
    let ctrl = e.ctrlKey || e.metaKey;
    let key = e.key.toLowerCase();
    if ( ctrl && key === "z" ) {
      e.preventDefault();
      if ( e.shiftKey ) {
        this.redo();
      } else {
        this.undo();
      }
    } else if ( ctrl && key === "y" ) {
      e.preventDefault();
      this.redo();
    } else if ( e.altKey && ( e.key === "ArrowUp" || e.key === "ArrowDown" ) && e.target.classList.contains( "md-block" ) ) {
      e.preventDefault();
      this.moveBlock( e.target.dataset.path, e.key === "ArrowUp" ? -1 : 1 );
    } else if ( !e.altKey && !ctrl && !e.shiftKey && ( e.key === "ArrowUp" || e.key === "ArrowDown" ) && e.target.classList.contains( "md-block" ) ) {
      e.preventDefault();
      this.selectSibling( e.key === "ArrowUp" ? -1 : 1 );
    } else if ( !e.altKey && !ctrl && !e.shiftKey && e.key === "ArrowLeft" && e.target.classList.contains( "md-block" ) ) {
      e.preventDefault();
      this.selectParent( e.target.dataset.path );
    } else if ( e.key === "Escape" && e.target.classList.contains( "md-block" ) ) {
      e.preventDefault();
      this.select( null );
      e.target.blur();
    } else if ( e.key === "Enter" && e.target.classList.contains( "md-block" ) ) {
      e.preventDefault();
      this.editBlock( e.target.dataset.path );
    } else if ( ctrl && ( key === "c" || key === "x" || key === "v" ) && e.target.classList.contains( "md-block" ) && window.getSelection().isCollapsed ) {
      // a focused block (with no text selected in it) is copied, cut, or the copied block is pasted after it
      e.preventDefault();
      let path = e.target.dataset.path;
      if ( key === "c" ) {
        this.copyBlock( path );
      } else if ( key === "x" ) {
        this.cutBlock( path );
      } else {
        let { list, index } = window.UTILS.MDBlockEditor.splitPath( path );
        this.pasteBlock( list, index + 1 );
      }
    }
  }

  /**
   * Switches to "Code" and selects the source of the given block
   * @param {String} path
   */
  showSource( path ) {
    let r = this.resolve( path );
    // clicking the editor's own button switches the view as the user would do it
    this.container.querySelector( ".btn-edit" ).click();
    if ( !r ) {
      return;
    }
    let block = r.block;
    let editor = this.aceEditor;
    let Range = window.ace.require( "ace/range" ).Range;
    let lastRow = block.line + window.UTILS.MDBlockTokenizer.blockRaw( block ).split( "\n" ).length - 1;
    editor.selection.setRange( new Range( block.line, 0, lastRow, editor.getSession().getLine( lastRow ).length ) );
    editor.scrollToLine( block.line, true, true );
    editor.focus();
  }
};
