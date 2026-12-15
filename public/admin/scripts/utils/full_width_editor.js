/**
 * Full width editor
 * A switch in the inspector of the block view stretching a block (a [div], a [row]) across the whole width
 * of the viewport, shown under the block's other fields. Like the typography panel (typography_editor.js),
 * it's another view of the block's class editor (UTILS.CssClassEditor): the switch adds or removes a class.
 *
 * Whether the web's layout can do it and by which class is the project's configuration:
 * window.mdBlockEditorConfig.full_width = { enabled, class } (the setting MD_BLOCK_EDITOR_CONFIG,
 * rendered in app/views/admin/shared/layout/_md_block_editor_config.tpl). When it's not enabled, nothing is shown.
 *
 * Usage (in an inserter's inspect()):
 *
 *   let classEditor = new UTILS.CssClassEditor( ..., { onChange: ... } );
 *   UTILS.FullWidthEditor.attach( container, classEditor ); // appended to container
 *
 * The switch calls the class editor's own onChange after changing its value, so the inserter applies the change as usual
 * (the common base UTILS.InspectorPanel, inspector_panel.js).
 * Without the template (#full_width_editor) nothing is shown.
 *
 * Reading and changing the class don't need DOM (testable in Node.js):
 *
 *   UTILS.FullWidthEditor.has( "card fullwidth", "fullwidth" ); // true
 *   UTILS.FullWidthEditor.apply( "card", "fullwidth", true ); // "card fullwidth"
 *
 * Dependencies:
 *
 * inspector_panel.js (the base: attach(), the connection with the editors), css_class_editor.js (parse())
 * _full_width_editor.tpl (the switch), _md_block_editor.scss (.md-inspector__section)
 */
( function( root ) {

  let CssClassEditor = ( typeof module !== "undefined" && module.exports ) ? require( "./css_class_editor.js" ) : root.UTILS.CssClassEditor;
  let InspectorPanel = ( typeof module !== "undefined" && module.exports ) ? require( "./inspector_panel.js" ) : root.UTILS.InspectorPanel;

  class FullWidthEditor extends InspectorPanel {

    static get templateId() {
      return "full_width_editor";
    }

    /**
     * The class stretching a block across the viewport; null when the web's layout can't do it
     * @param {Object} config - window.mdBlockEditorConfig
     * @returns {String|null}
     */
    static className( config ) {
      config = config === undefined ? root.mdBlockEditorConfig : config;
      let fullWidth = config && config.full_width;
      return fullWidth && fullWidth.enabled && fullWidth.class ? String( fullWidth.class ).trim() || null : null;
    }

    /**
     * True when the class attribute contains the class
     * @param {String} classValue
     * @param {String} cls
     * @returns {Boolean}
     */
    static has( classValue, cls ) {
      return CssClassEditor.parse( classValue ).indexOf( cls ) >= 0;
    }

    /**
     * The class attribute with the class added (on) or removed; unchanged when there is nothing to do
     * @param {String} classValue
     * @param {String} cls
     * @param {Boolean} on
     * @returns {String}
     */
    static apply( classValue, cls, on ) {
      let classes = CssClassEditor.parse( classValue );
      if ( on === ( classes.indexOf( cls ) >= 0 ) ) {
        return classValue;
      }
      return ( on ? classes.concat( [ cls ] ) : classes.filter( c => c !== cls ) ).join( " " );
    }

    /**
     * Appends the switch to the container and connects it with the class editor
     * @param {Element} container
     * @param {CssClassEditor} classEditor
     * @returns {FullWidthEditor|null} null when not enabled or without the template
     */
    static attach( container, classEditor ) {
      if ( !FullWidthEditor.className() ) {
        return null;
      }
      return super.attach( container, classEditor );
    }

    constructor( container, template, classEditor ) {
      super( template, classEditor, null, FullWidthEditor.className() ); // context: the class
      this.cls = this.context;
      let fields = this.fields;
      this.checkbox = fields.querySelector( ".js--full-width" );
      this.checkbox.id = this.id;
      fields.querySelector( "label.js--full-width-label" ).htmlFor = this.checkbox.id;
      let hint = fields.querySelector( ".js--full-width-class" );
      if ( hint ) {
        hint.textContent = this.cls;
      }

      this.checkbox.addEventListener( "change", () => this.change( this.checkbox.checked ) );

      this.mount( container );
    }

    render() {
      this.checkbox.checked = FullWidthEditor.has( this.classEditor.getValue(), this.cls );
    }

    /**
     * Writes the change into the class editor and calls its onChange (the inserter applies it)
     * @param {Boolean} on
     */
    change( on ) {
      this.write( { class: FullWidthEditor.apply( this.classValue(), this.cls, on ) } );
    }
  }

  if ( typeof module !== "undefined" && module.exports ) {
    module.exports = FullWidthEditor;
  } else {
    root.UTILS = root.UTILS || { };
    root.UTILS.FullWidthEditor = FullWidthEditor;
  }

} )( typeof window !== "undefined" ? window : this );
