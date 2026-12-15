/**
 * Inspector panel
 * The common base of the panels shown under a block's fields in the inspector of the block view
 * (typography_editor.js, color_editor.js, spacing_editor.js, full_width_editor.js). A panel isn't a storage
 * of its own, but another view of the block's class and style editors (UTILS.CssClassEditor, UTILS.InlineStyleEditor):
 * a choice changes their values and calls their onChange (the inserter applies the change as usual), changes made
 * in the editors are shown in the panel.
 *
 * The base does what all the panels do the same way:
 *
 * - attach(): the panel's <template> (templateId) is looked up, without it nothing is shown (null is returned);
 * - the template is cloned (this.fields, this.element = its first element), a unique id prefix is given (this.id);
 * - mount(): the editors' onChange are wrapped to render the panel, the fields are appended to the container, rendered;
 * - current() and change() go through the subclass's static state() and apply(), which need no DOM:
 *
 *     static state( classValue, styleValue, context )           // what the class and style say
 *     static apply( classValue, styleValue, changes, context )  // { class, style }, unchanged values as given
 *
 *   context is what the subclass gives to the constructor (classes, a palette...);
 * - write(): the result is written into the editors (the style first) and their onChange are called.
 *
 * A subclass:
 *
 *   class FooEditor extends InspectorPanel {
 *     static get templateId() { return "foo_editor"; }
 *     static state( classValue, styleValue, context ) { ... }
 *     static apply( classValue, styleValue, changes, context ) { ... }
 *     constructor( container, template, classEditor, styleEditor ) {
 *       super( template, classEditor, styleEditor, FooEditor.config() );
 *       // finds its fields in this.fields, listens to them, calls this.change( { ... } )
 *       this.mount( container );
 *     }
 *     render() { let state = this.current(); ... }
 *   }
 *
 *   FooEditor.attach( container, classEditor, styleEditor ); // in an inserter's inspect()
 *
 * Dependencies: none (the editors are given)
 */
( function( root ) {

  class InspectorPanel {

    // The id of the panel's <template> (app/views/admin/shared/editor_modals/_*.tpl); overridden
    static get templateId() {
      return null;
    }

    // The panel's <template>, null when it's not in the page
    static template() {
      return ( root.document && this.templateId && root.document.getElementById( this.templateId ) ) || null;
    }

    /**
     * Appends the panel to the container and connects it with the class and style editors
     * @param {Element} container
     * @param {CssClassEditor} classEditor
     * @param {InlineStyleEditor} styleEditor - optional for a panel of classes only
     * @returns {InspectorPanel|null} null without the template
     */
    static attach( container, classEditor, styleEditor ) {
      let template = this.template();
      if ( !template ) {
        return null;
      }
      return new this( container, template, classEditor, styleEditor );
    }

    // Marks a toggle button as pressed (or not)
    static press( button, pressed ) {
      button.classList.toggle( "active", !!pressed );
      button.setAttribute( "aria-pressed", pressed ? "true" : "false" );
    }

    constructor( template, classEditor, styleEditor, context ) {
      this.classEditor = classEditor;
      this.styleEditor = styleEditor || null;
      this.context = context;
      this.id = this.constructor.templateId + "_" + ( ++InspectorPanel.count );
      this.fields = template.content.cloneNode( true );
      this.element = this.fields.firstElementChild;
    }

    /**
     * Gives the label .js--<name>-label an id and labels the group .js--<name> by it
     * @param {String} name
     * @returns {Element} the group
     */
    labelGroup( name ) {
      let label = this.fields.querySelector( ".js--" + name + "-label" );
      let group = this.fields.querySelector( ".js--" + name );
      label.id = this.id + "_" + name + "_label";
      group.setAttribute( "aria-labelledby", label.id );
      return group;
    }

    // The class and style editors given
    editors() {
      return [ this.classEditor, this.styleEditor ].filter( editor => editor );
    }

    /**
     * Shows changes made in the editors in the panel, appends the fields to the container and renders them;
     * called at the end of the subclass's constructor
     * @param {Element} container
     */
    mount( container ) {
      this.editors().forEach( editor => {
        let onChange = editor.onChange;
        editor.onChange = value => {
          if ( onChange ) {
            onChange( value );
          }
          this.render();
        };
      } );
      container.appendChild( this.fields );
      this.render();
    }

    classValue() {
      return this.classEditor.getValue();
    }

    styleValue() {
      return this.styleEditor ? this.styleEditor.getValue() : "";
    }

    // What the class and style say, see the subclass's state()
    current() {
      return this.constructor.state( this.classValue(), this.styleValue(), this.context );
    }

    /**
     * Applies the change (the subclass's apply()) and writes it into the editors
     * @param {Object} changes
     */
    change( changes ) {
      this.write( this.constructor.apply( this.classValue(), this.styleValue(), changes, this.context ) );
    }

    /**
     * Writes new values into the editors and calls their onChange (the inserter applies it); an unchanged
     * or missing value is left alone. The style first: the class's onChange may re-render the block.
     * @param {Object} result - { class, style }
     */
    write( result ) {
      let pairs = [ [ this.styleEditor, result.style ], [ this.classEditor, result.class ] ];
      pairs.forEach( ( [ editor, value ] ) => {
        if ( !editor || value === undefined || value === editor.getValue() ) {
          return;
        }
        editor.setValue( value );
        if ( editor.onChange ) {
          editor.onChange( editor.getValue() );
        }
      } );
      this.render();
    }

    // Shows the current values; overridden
    render() {
    }
  }

  InspectorPanel.count = 0;

  if ( typeof module !== "undefined" && module.exports ) {
    module.exports = InspectorPanel;
  } else {
    root.UTILS = root.UTILS || { };
    root.UTILS.InspectorPanel = InspectorPanel;
  }

} )( typeof window !== "undefined" ? window : this );
