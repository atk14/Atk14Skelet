/**
 * Layout designer
 * Editor for creating Boostrap 4+ responsive layout columns structures
 * Outputs DrInk shortcodes for Markdown or pure HTML code
 * Registered in UTILS.MDEditorInserts: offered in the "Insert" dropdown of MD editors, in the "Add block" menu
 * of the block view and as the editor of [row] blocks. When an existing [row] is edited, only widths of its columns
 * are changed (see md_row_layout.js): content of the columns and their other attributes are kept.
 * There is an editor for every breakpoint of the web's grid (UTILS.MDRowLayout.breakpoints, configured by
 * MD_BLOCK_EDITOR_CONFIG), the largest first; titles of the breakpoints are in window.layoutDesignerTexts.titles.
 * 
 * Usage:
 * 
 * if( document.getElementById( "layout-designer" ) ) {
 *  new UTILS.LayoutDesigner();
 * }
 * 
 * Dependencies:
 * 
 * md_row_layout.js, md_editor_inserts.js
 * _layout_designer.scss
 * _layout_designer.tpl
 * dialog.js (a native <dialog>), Bootstrap 4+ (styles)
 * css_class_editor.js, inline_style_editor.js, typography_editor.js, full_width_editor.js (optional; the inspector of the block view)
 * 
 */
window.UTILS = window.UTILS || { };

window.UTILS.LayoutDesigner = class {
  designer;                               // container
  countSelector;                          // HTML select element for number of columns
  breakpoints = [];                       // names of the breakpoints, xs first (UTILS.MDRowLayout.breakpoints)
  static inspectorCount = 0;
  designerModal;                          // modal selector
  columnCount = 0;                        // current number of columns
  rows = [];                              // editors of the breakpoints, the largest first
  rowsByBreakpoint = {};                  // the same by the breakpoint's name
  copyMDButton;                           // button to copy Markdown code
  copyHTMLButton;                         //  button to copy HTML code
  storage = sessionStorage;               // storage to use - sessionStorage or LocalStorage
  texts = window.layoutDesignerTexts;     // UI strings (rendered in template)

  /**
   * Constructor
   * The "#layout-designer" modal lives once in the admin layout and is not re-rendered
   * when a form is replaced (see "edit_form_replaced" in application.js), so this class
   * is a singleton: re-instantiating only (re-)attaches the toolbar button to any new
   * MD editors and reuses the already built row editors instead of duplicating them.
   */
  constructor() {
    if ( window.UTILS.LayoutDesigner.instance ) {
      window.UTILS.LayoutDesigner.instance.attachToolbarButtons();
      return window.UTILS.LayoutDesigner.instance;
    }
    window.UTILS.LayoutDesigner.instance = this;

    // assign UI controls
    this.designer = document.getElementById( "layout-designer" );
    this.designerModal = document.getElementById( "layout_designer_modal" );
    this.countSelector = this.designer.querySelector( "#layout_designer_column_count" );
    this.copyMDButton = this.designerModal.querySelector( "#copy_md_btn" );
    this.copyHTMLButton = this.designerModal.querySelector( "#copy_html_btn" );
    this.resetBtn = this.designerModal.querySelector( "#reset_btn" );
    this.saveBtn = this.designerModal.querySelector( "#layout_designer_save_btn" );
    this.note = this.designerModal.querySelector( ".js--layout-designer-note" );
    this.saveCode = null; // callback given by open()
    this.edited = null; // the edited [row] (UTILS.MDRowLayout.parse()), null when inserting a new one

    // create Layout button in toolbars of all MD editors
    this.attachToolbarButtons();

    // Create editors for each breakpoint, the largest first; columns are stacked on xs by default
    this.breakpoints = window.UTILS.MDRowLayout.breakpoints;
    this.rows = this.breakpoints.slice().reverse().map( bp => {
      let row = new window.UTILS.LayoutDesignerRow( "layout_designer_row_" + bp, this.breakpointTitle( bp ), bp === "xs" );
      this.rowsByBreakpoint[ bp ] = row;
      return row;
    } );

    // Handler for colummn count select
    this.countSelector.addEventListener( "change", () => {
      this.changeColumnCount();
      this.updateNote();
    } );

    // The layout is remembered however the dialog is closed (Close, Esc, the backdrop, Insert)
    this.designerModal.addEventListener( "close", () => {
      if ( !this.edited ) {
        this.save(); // a layout being edited is not remembered as the default one
      }
    } );

    // Handler for insert/save button
    this.saveBtn.addEventListener( "click", () => {
      let code;
      if ( this.edited ) {
        code = window.UTILS.MDRowLayout.serialize( this.edited, this.cellSizes() );
      } else {
        code = this.generateCode( "markdown", { emptyColumns: true } );
        this.save();
      }
      if ( this.saveCode ) {
        this.saveCode( code );
      }
    } );

    // Handler for copy Markdown button
    this.copyMDButton.addEventListener( "click", () => {
      this.codeToClipboard( "markdown" );
    } );

    // Handler for copy HTML button
    this.copyHTMLButton.addEventListener( "click", () => {
      this.codeToClipboard( "html" );
    } );

    // Handler for copy reset button
    this.resetBtn.addEventListener( "click", () => {
      this.reset();
    } )
  }

  /**
   * Title of the editor of a breakpoint (HTML): from the texts, or its name and minimal width
   * @param {String} bp - "md"
   * @returns {String}
   */
  breakpointTitle( bp ) {
    let titles = this.texts.titles || {};
    if ( titles[ bp ] ) {
      return titles[ bp ];
    }
    let config = window.mdBlockEditorConfig && window.mdBlockEditorConfig.breakpoints;
    let min = config && config[ bp ];
    let title = document.createElement( "span" );
    title.textContent = bp.toUpperCase() + ( min ? " – " + min + "px+" : "" );
    return title.outerHTML;
  }

  /**
   * Registers the designer in UTILS.MDEditorInserts (adds "Layout" to the "Insert" dropdown of every MD editor toolbar)
   */
  attachToolbarButtons() {
    window.UTILS.MDEditorInserts.register( {
      name: "layout_designer",
      block: "row",
      text: "<i class=\"fa-solid fa-table-columns\"></i> Layout",
      title: "Layout",
      modal: "#layout_designer_modal",
      inline: false,
      shortcode: "row",
      parse: raw => window.UTILS.MDRowLayout.parse( raw ),
      open: options => this.open( options ),
      inspect: ( container, options ) => this.inspect( container, options ),
      inspectChild: ( container, options ) => this.inspectChild( container, options ),
    } );
  }

  /**
   * The [row] in the inspector of the block view: a button opening the designer (column widths),
   * buttons selecting the columns (their settings, see inspectChild()), class and style of the [row]
   * @param {Element} container
   * @param {Object} options - { raw, change, edit, selectPart }
   * @returns {Boolean}
   */
  inspect( container, options ) {
    let tags = window.UTILS.MDRowLayout.tags( options.raw );
    let template = document.getElementById( "layout_designer_inspector" );
    if ( !tags || !template ) {
      return false;
    }
    let fields = template.content.cloneNode( true );
    this.labelInspectorFields( fields, [ "columns", "class", "style" ] );
    fields.querySelector( ".js--layout" ).addEventListener( "click", () => options.edit() );
    let columns = fields.querySelector( ".js--columns" );
    tags.cols.forEach( ( col, i ) => {
      let btn = document.createElement( "button" );
      btn.type = "button";
      btn.className = "btn btn-sm btn-outline-secondary";
      btn.textContent = ( this.texts.column || "Column" ) + " " + ( i + 1 );
      btn.addEventListener( "click", () => options.selectPart( i ) );
      columns.appendChild( btn );
    } );
    let editors = this.attrsInspector( fields, options, null, tags.row.attrs, false );
    container.appendChild( fields );
    this.typographyInspector( container, editors );
    if ( window.UTILS.FullWidthEditor ) {
      window.UTILS.FullWidthEditor.attach( container, editors.classEditor ); // only when the web's layout can do it
    }
    return true;
  }

  /**
   * A column of the [row] in the inspector: its widths (set in the designer), its own classes and style.
   * Width and visibility classes are not shown among the classes, they are kept as they are (see MDRowLayout.isLayoutClass()).
   * @param {Element} container
   * @param {Object} options - { raw, index, change, edit }
   * @returns {Boolean}
   */
  inspectChild( container, options ) {
    let tags = window.UTILS.MDRowLayout.tags( options.raw );
    let col = tags && tags.cols[ options.index ];
    let template = document.getElementById( "layout_designer_col_inspector" );
    if ( !col || !template ) {
      return false;
    }
    let fields = template.content.cloneNode( true );
    this.labelInspectorFields( fields, [ "class", "style" ] );
    let layout = window.UTILS.MDRowLayout.splitClasses( col.attrs.class ).layout;
    let defaults = !/^(0|false|)$/i.test( col.attrs.defaultclasses === undefined ? "1" : col.attrs.defaultclasses );
    fields.querySelector( ".js--widths" ).textContent = ( this.texts.widths || "Widths" ) + ": " +
      ( layout.length ? layout.join( " " ) : "" ) + ( defaults && !layout.length ? ( this.texts.defaultWidths || "default" ) : "" );
    fields.querySelector( ".js--layout" ).addEventListener( "click", () => options.edit() );
    let editors = this.attrsInspector( fields, options, options.index, col.attrs, true );
    container.appendChild( fields );
    this.typographyInspector( container, editors, { border: true } );
    return true;
  }

  // Ids of the labels of the inspector's groups of fields (more editors may be in the page)
  labelInspectorFields( fields, names ) {
    let id = "layout_designer_inspector_" + ( ++window.UTILS.LayoutDesigner.inspectorCount );
    names.forEach( name => {
      let label = fields.querySelector( ".js--" + name + "-label" );
      label.id = id + "_" + name + "_label";
      fields.querySelector( ".js--" + name ).setAttribute( "aria-labelledby", label.id );
    } );
  }

  // Text alignment, font weight and italics (see typography_editor.js), background and text color (color_editor.js),
  // padding and margin (spacing_editor.js) of the [row] or of a column, under the other fields; border, rounded corners
  // and shadow (border_editor.js) of a column only (options.border): a row's negative margins put its border off the content
  typographyInspector( container, editors, options ) {
    if ( window.UTILS.TypographyEditor ) {
      window.UTILS.TypographyEditor.attach( container, editors.classEditor, editors.styleEditor );
    }
    if ( window.UTILS.ColorEditor ) {
      window.UTILS.ColorEditor.attach( container, editors.classEditor, editors.styleEditor );
    }
    if ( window.UTILS.SpacingEditor ) {
      window.UTILS.SpacingEditor.attach( container, editors.classEditor, editors.styleEditor );
    }
    if ( window.UTILS.BorderEditor && options && options.border ) {
      window.UTILS.BorderEditor.attach( container, editors.classEditor, editors.styleEditor );
    }
  }

  /**
   * Class and style editors of the [row] (index null) or of a column; changes are written by MDRowLayout.setAttrs()
   * @param {Boolean} ownClassesOnly - layout classes of a column are kept aside, see inspectChild()
   * @returns {Object} { classEditor, styleEditor }
   */
  attrsInspector( fields, options, index, attrs, ownClassesOnly ) {
    let MDRowLayout = window.UTILS.MDRowLayout;
    let current = options.raw;
    let split = ownClassesOnly ? MDRowLayout.splitClasses( attrs.class ) : { layout: [], own: ( attrs.class || "" ).split( /\s+/ ).filter( c => c ) };
    let ownOriginal = split.own.join( " " );
    let set = values => {
      current = MDRowLayout.setAttrs( current, index, values );
      options.change( current );
    };
    let classEditor = new window.UTILS.CssClassEditor( fields.querySelector( ".js--class" ), {
      value: ownOriginal,
      onChange: value => {
        // unchanged own classes keep the attribute as it was
        let classes = window.UTILS.CssClassEditor.same( value, ownOriginal ) ? ( attrs.class || "" ) : split.layout.concat( window.UTILS.CssClassEditor.parse( value ) ).join( " " );
        set( { class: classes } );
      },
    } );
    let styleEditor = new window.UTILS.InlineStyleEditor( fields.querySelector( ".js--style" ), {
      value: attrs.style || "",
      onChange: value => set( { style: value } ),
    } );
    return { classEditor, styleEditor };
  }

  /**
   * Fills the designer with widths of columns of the given [row], or with the last used layout
   * @param {Object} options - { raw, save }
   */
  open( options ) {
    this.saveCode = options.save;
    this.edited = options.raw ? window.UTILS.MDRowLayout.parse( options.raw ) : null;
    if ( this.edited ) {
      let data = { cellsNumber: this.edited.cells.length };
      this.breakpoints.forEach( bp => {
        data[ bp ] = { sizes: this.edited.cells.map( cell => cell.sizes[ bp ] ), key: bp };
      } );
      this.importSizes( data );
    } else {
      this.initModal();
    }
    this.saveBtn.textContent = this.edited ? this.texts.save : this.texts.insert;
    this.updateNote();
  }

  /**
   * Widths of the columns per breakpoint
   * @returns {Array} [ { xs, sm, md, lg, xl } ] (the configured breakpoints)
   */
  cellSizes() {
    let data = this.exportSizes();
    let cells = [];
    for ( let i = 0; i < this.columnCount; i++ ) {
      let sizes = {};
      this.breakpoints.forEach( bp => {
        sizes[ bp ] = data[ bp ].sizes[ i ];
      } );
      cells.push( sizes );
    }
    return cells;
  }

  /**
   * When columns of an edited [row] are removed, their content is moved to the last column; the user is told so
   */
  updateNote() {
    let removed = this.edited ? this.edited.cells.slice( this.columnCount ) : [];
    this.note.classList.toggle( "d-none", !removed.some( cell => cell.content.trim() ) );
  }


  /**
   * Sets column count for editors
   */
  changeColumnCount() {
    let newCount = parseInt( this.countSelector.value, 10 );
    let span =  Math.floor( 12 / newCount );
    let colsToAdd = newCount - this.columnCount;
    if ( colsToAdd > 0) {
      for ( let i = 1; i <= colsToAdd; i++ ) {
        this.rows.forEach( (row)=> { row.addCell(span); } );
      }
    } else if ( colsToAdd < 0 ) {
      for ( let i = 1; i <= -colsToAdd; i++ ) {
        this.rows.forEach( (row)=> { row.removeLastCell(); } );
      }
    }
    this.rows.forEach( (row)=> { row.evenWidths(); } );
    this.columnCount = newCount;
  }

  /**
   * Initializer
   */
  initModal() {
    // If there is saved layout import it otherwise just reset
    if( this.storage.getItem( "layout_designer_layout" ) ) {
      this.importSizes( JSON.parse( this.storage.getItem( "layout_designer_layout" ) ) );
    } else {
      this.reset();
    }
  }

  /**
   * Creates object with layout description
   * @returns {Object} 
   */
  exportSizes() {
    let exportObject = {};
    this.breakpoints.forEach( bp => {
      exportObject[ bp ] = { sizes: this.rowsByBreakpoint[ bp ].sizes, key: bp };
    } );
    exportObject.cellsNumber = this.columnCount;
    return exportObject;
  }

  /**
   * Generates HTML or Markdown code
   * @param {*} style - "html"|"markdown"
   * @param {Object} options - { emptyColumns: false } columns are numbered by default
   * @returns {String} - generated code
   */
  generateCode( style, options ) {
    style = style || "markdown";
    options = Object.assign( { emptyColumns: false }, options );
    let cellCode = "";
    let prefix = "  ";
    let suffix = "\n";
    let output;
    this.cellSizes().forEach( ( sizes, i ) => {
      let cellClass = window.UTILS.MDRowLayout.classesFromSizes( sizes );
      let content = options.emptyColumns ? "" : i + 1;
      cellCode += prefix;
      if( style === "markdown" ) {
        cellCode += `[col class="${cellClass}" defaultclasses=0]${content}[/col]`;
      } else if ( style === "html" ) {
        cellCode += `<div class="${cellClass}">${content}</div>`;
      }
      cellCode += suffix;
    } );
    
    if( style === "markdown" ) {
      output = `[row]${suffix}${cellCode}[/row]`;
    } else if ( style === "html" ) {
      output = `<div class="row">${suffix}${cellCode}</div>`;
    }
    return output;
  }

  /**
   * Imports and displays data generated by exportSizes
   * Used when loading saved data from storage; a breakpoint missing in the data (saved with other breakpoints) keeps even widths
   * @param {Object} 
   */
  importSizes( data ) {
    this.reset();
    this.countSelector.selectedIndex = data.cellsNumber - 1;
    this.changeColumnCount();
    this.breakpoints.forEach( bp => {
      if ( data[ bp ] && data[ bp ].sizes.length === this.columnCount ) {
        this.rowsByBreakpoint[ bp ].sizes = data[ bp ].sizes;
      }
    } );
  }

  /**
   * Resets editor to default state
   */
  reset(){
    this.rows.forEach( (row)=> { row.clear(); } );
    this.columnCount = 0;
    this.countSelector.selectedIndex = 1; // Default to 2 columns
    this.changeColumnCount();
  }

  /**
   * Export code in html or markdown, copies to clipboard, saves layout to storage
   * @param {String} style - "html"|"markdown"
   */
  codeToClipboard( style ) {
    this.setClipboard( this.generateCode( style ) );
    this.save();
  }

  /**
   * Puts given text to clipboard
   * @param {String} text 
   */
  async setClipboard( text ) {
    const type = "text/plain";
    const clipboardItemData = {
      [ type ]: text,
    };
    // eslint-disable-next-line no-undef
    const clipboardItem = new ClipboardItem( clipboardItemData );
    await navigator.clipboard.write( [ clipboardItem ] );
  }
  
  /**
   * Save current layout to storage
   */
  save(){
    this.storage.setItem( "layout_designer_layout", JSON.stringify( this.exportSizes() ) );
  }

};





/**
 * Helper class for single breakpoint editor called row editor
 */
window.UTILS.LayoutDesignerRow = class {
  rowEditor;              // html of this class
  cellsContainer;         // html container for displaying cells
  cells = [];             // array to store cells
  hiddenCellsContainer;   // html container to display hidden cells
  stacked;                // if true all cells will span full width by default
  btnCopyUp;              // copy button
  btnCopyDown;            // paste button
  texts = window.layoutDesignerTexts; // UI strings (rendered in template)
  
  /**
   * 
   * @param {*} id - id attribute for editor
   * @param {*} title - html title for editor
   * @param {*} stacked - if true, all cells will span full width by default
   */
  constructor( id, title, stacked ) {
    // create row
    this.rowEditor = document.createElement( "div" );
    document.querySelector( "#layout_designer_modal .editor-container").appendChild( this.rowEditor );

    // editor content from html template tag
    let editorFragment = document.querySelector( "#layout_designer_row" ).content.cloneNode( true );
    this.rowEditor.appendChild( editorFragment );
    this.rowEditor.setAttribute( "id", id );

    // reference html nodes
    this.cellsContainer = this.rowEditor.querySelector( ".row-edit-area" );
    this.hiddenCellsContainer = this.rowEditor.querySelector( ".hidden-cells-container" );
    this.btnCopy = this.rowEditor.querySelector( ".js--btn-copy" );
    this.btnPaste = this.rowEditor.querySelector( ".js--btn-paste" );

    // set title
    this.rowEditor.querySelector( ".js--row-title" ).innerHTML = title;
   
    this.cells = [];
    this.stacked = stacked;
    this.copyPasteHandlers();
  }

  /**
   * Add new cell
   * @param {int} colspan 1-12
   * @returns {LayoutDesignerCell}
   */
  addCell( colspan ) {
    if( this.stacked ) {
      colspan = 12;
    }
    let cell = new window.UTILS.LayoutDesignerCell( this, colspan, this.cells.length + 1 );
    this.cells.push( cell );
    this.cellsContainer.appendChild( cell.element );
    return cell;
  }

  /**
   * Remove last cell
   */
  removeLastCell() {
    let lastCell = this.cells.pop();
    if ( lastCell ) {
      lastCell.destroy();
    }
  }

  /**
   * Remove all cells
   */
  clear() {
    this.cells.forEach( cell => cell.destroy() );
    this.cells = [];
    this.cellsContainer.innerHTML = "";
  }

  /**
   * Set even widths to cells to fit in one row
   */
  evenWidths() {
    let evenspan = Math.floor( 12 / this.cells.length );
    if( this.stacked ) {
      evenspan = 12;
    }
    this.cells.forEach( cell => {
      cell.span = evenspan;
    } );
  }

  /**
   * Getter to get all cells spans
   * @returns {Array}
   */
  get sizes(){
    let widths = []
    this.cells.forEach(
      ( cell ) => {
        widths.push( cell.span );
      }
    )
    return widths;
  }

  /**
   * Setter to set cell widths
   * @param {Array} newsizes 
   */
  set sizes ( newsizes ) {
    if( newsizes.length !== this.cells.length ) {
      alert( this.texts.wrongPaste );
      return;
    }
    for( let i=0; i < newsizes.length; i++ ) {
      this.cells[ i ].span = newsizes[ i ];
    }
  }

  /**
   * Handlers for copy/paste breakpoint layout
   */
  copyPasteHandlers() {
    this.btnCopy.addEventListener( "click", ()=>{
      window.copiedRow = this.sizes;
    } );
    this.btnPaste.addEventListener( "click", ()=>{
      this.sizes = window.copiedRow;
    } );
  }
};



/**
 * Helper class representing single cell (column)
 */
window.UTILS.LayoutDesignerCell = class {
  element;                    // this html 
  #span;                      // cell span 1-12 
  cellNumber;                 // order number of this cell
  hiddenCellAvatar = null;    // graphic representation of this cell when hidden
  previousSpan;

  /**
   * 
   * @param {LayoutDesignerRow} parent 
   * @param {int} colspan -  cell span 
   * @param {int} cellNumber - cell order number 
   */
  constructor( parent, colspan, cellNumber ) {
    this.parent = parent;
    this.cellNumber = cellNumber;
    this.element = document.createElement( "div" );
    // get UI controls from html template tag
    let controls = document.querySelector( "#layout_designer_cell_controls" ).content.cloneNode( true );
    this.element.appendChild( controls );

    // display cell number
    this.element.querySelector( ".cellnumber" ).innerHTML = cellNumber;

    // set UI handlers
    this.element.querySelector( ".js-span-plus" ).addEventListener( "click", () => {
      if ( this.#span < 12 ) {
        this.span += 1;
      }
    } );
    this.element.querySelector( ".js-span-minus" ).addEventListener( "click", () => {
      if ( this.#span > 1 ) {
        this.span -= 1;
      }
    } );
    this.element.querySelector( ".js-hide-cell" ).addEventListener( "click", () => {
        this.span =0;
    } );

    // set initial span
    this.span = colspan;
  }

  /**
   * Setter for cell span
   * @param {int} span - 1-12
   */
  set span ( n ) {
    this.previousSpan = this.#span;
    this.#span = n;
    this.element.setAttribute( "data-span", this.#span );
    this.element.className = "cellspan-" + this.#span;
    this.element.querySelector( ".js-span-display" ).innerHTML = this.#span;
    if( n === 0 ) {
      if( !this.hiddenCellAvatar ){
        this.createHiddenCellAvatar();
      }
    } else {
      if( this.hiddenCellAvatar ){
        this.destroyHiddenCellAvatar();
        this.hiddenCellAvatar = null;
      }
    }
  }

  /**
   * getter for cell span
   * @returns {int} - cell span
   */
  get span() {
    return this.#span;
  }

  /**
   * Create hidden cell graphics representation
   */
  createHiddenCellAvatar() {
    let hiddenCellAvatar = document.createElement( "div" );
    // get markup from html template
    let content = document.querySelector( "#hidden_cell_avatar" ).content.cloneNode( true );
    hiddenCellAvatar.className = "hidden_cell_avatar";
    hiddenCellAvatar.appendChild( content );
    hiddenCellAvatar.querySelector( ".cellnumber" ).innerHTML = this.cellNumber;
    hiddenCellAvatar.style.order = this.cellNumber;
    this.hiddenCellAvatar = hiddenCellAvatar;
    
    this.parent.hiddenCellsContainer.appendChild( hiddenCellAvatar );

    hiddenCellAvatar.querySelector( ".js-show-cell" ).addEventListener( "click", () => {
      this.span = this.previousSpan;
      this.destroyHiddenCellAvatar();
    } );

  }

  /**
   * Destroys hidden cell avatar (when cell is unhidden or is deleted)
   */
  destroyHiddenCellAvatar() {
    if( this.hiddenCellAvatar && this.parent.hiddenCellsContainer.contains( this.hiddenCellAvatar ) ) {
      this.parent.hiddenCellsContainer.removeChild( this.hiddenCellAvatar );
    }
    this.hiddenCellAvatar = null;
  }

  /**
   * Destroy this cell
   */
  destroy() {
    if( this.hiddenCellAvatar ){
      this.destroyHiddenCellAvatar( this.hiddenCellAvatar );
    }
    this.parent.cellsContainer.removeChild( this.element );
  }
};