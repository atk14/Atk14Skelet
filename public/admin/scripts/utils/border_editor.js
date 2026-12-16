/**
 * Border editor
 * Border, rounded corners and shadow of a block in the inspector of the block view (a [div], a column of a [row]),
 * shown under the block's other fields. Like the other panels (inspector_panel.js), it's not a storage of its own,
 * but another view of the block's class and style editors (UTILS.CssClassEditor, UTILS.InlineStyleEditor):
 *
 * - the sides of the border are Bootstrap's utility classes (border for all of them, border-top...);
 * - the color is a swatch of the web's palette (border-primary, border-white; the same palette as in the colors panel,
 *   color_editor.js) or a custom color written as border-color into the style;
 * - the width is a class when the web has one for the value (Bootstrap 5: border-1...), else border-width in the style
 *   (a plain number is taken as px); Bootstrap 4 has no width classes;
 * - rounded corners (rounded-0, rounded-sm, rounded, rounded-lg, rounded-pill, rounded-circle) and the shadow
 *   (shadow-none, shadow-sm, shadow, shadow-lg) are chosen from selects.
 *
 * Bootstrap's border classes are !important (.border-top { border-top: 1px solid ... !important }), so a custom width
 * and color are written as !important declarations (config.important), else the classes would win over them.
 *
 * Choosing a color or a width of a block without a border adds the border on all sides.
 * A border written in the style (border: 1px solid) isn't parsed, it stays as it is.
 *
 * The classes come from window.borderEditorConfig (app/views/admin/shared/editor_modals/_border_editor.tpl),
 * a project with other utility classes (Bootstrap 5: border-end, border-start, rounded-1...) overrides the template;
 * a choice without a class isn't offered.
 *
 * Usage (in an inserter's inspect()):
 *
 *   UTILS.BorderEditor.attach( container, classEditor, styleEditor ); // appended to container
 *
 * Reading and changing the values don't need DOM (testable in Node.js):
 *
 *   let ctx = UTILS.BorderEditor.context( { theme: [ { name: "primary", value: "#007bff" } ] } );
 *   UTILS.BorderEditor.state( "border-top border-primary rounded", "", ctx );
 *   // { sides: { top: true, right: false, bottom: false, left: false }, color: { name: "primary" }, width: null, radius: "default", shadow: null }
 *   UTILS.BorderEditor.apply( "p-3", "", { sides: { top: true, right: true, bottom: true, left: true }, width: "2px" }, ctx );
 *   // { class: "p-3 border", style: "border-width: 2px;" }
 *
 * Dependencies:
 *
 * inspector_panel.js, color_editor.js (the palette, the swatches, Coloris), css_class_editor.js, inline_style_editor.js
 * _border_editor.tpl (the panel, the classes), _md_block_editor.scss
 */
( function( root ) {

  let node = typeof module !== "undefined" && module.exports;
  let CssClassEditor = node ? require( "./css_class_editor.js" ) : root.UTILS.CssClassEditor;
  let InlineStyleEditor = node ? require( "./inline_style_editor.js" ) : root.UTILS.InlineStyleEditor;
  let InspectorPanel = node ? require( "./inspector_panel.js" ) : root.UTILS.InspectorPanel;
  let ColorEditor = node ? require( "./color_editor.js" ) : root.UTILS.ColorEditor;

  let SIDES = [ "top", "right", "bottom", "left" ];

  class BorderEditor extends InspectorPanel {

    static get templateId() {
      return "border_editor";
    }

    // The classes; overridden by window.borderEditorConfig (_border_editor.tpl)
    static config() {
      let defaults = {
        sides: { all: "border", top: "border-top", right: "border-right", bottom: "border-bottom", left: "border-left" },
        noSides: { all: "border-0", top: "border-top-0", right: "border-right-0", bottom: "border-bottom-0", left: "border-left-0" },
        color: "border-{name}",
        // colors outside $theme-colors, see ColorEditor.config(); a class: written as the class, null: as border-color, false: not offered
        extra: [
          { name: "white", value: "#fff", border: "border-white" },
          { name: "black", value: "#000", border: null },
        ],
        widths: {}, // { value: class }, e.g. Bootstrap 5: { 1: "border-1", ..., 5: "border-5" }
        radius: { none: "rounded-0", sm: "rounded-sm", default: "rounded", lg: "rounded-lg", pill: "rounded-pill", circle: "rounded-circle" },
        shadow: { none: "shadow-none", sm: "shadow-sm", default: "shadow", lg: "shadow-lg" },
        important: true, // border-width and border-color written as !important, see above
      };
      return Object.assign( defaults, root.borderEditorConfig || {} );
    }

    /**
     * Everything the static methods need; given values are taken instead of the page's ones (tests)
     * @param {Object} options - { config, theme (the web's $theme-colors), colors (the project's own colors) }
     * @returns {Object} { config, palettes: { border: [...] } }
     */
    static context( options ) {
      options = options || {};
      let config = options.config || BorderEditor.config();
      let palettes = ColorEditor.palettes( {
        classes: { border: config.color },
        extra: config.extra,
        theme: options.theme || null,
        colors: options.colors || null,
      } );
      return { config: config, palettes: palettes };
    }

    /**
     * What the class and style say
     * @param {String} classValue
     * @param {String} styleValue
     * @param {Object} ctx - see context()
     * @returns {Object} { sides: { top: Boolean... }, color: { name }|{ custom }|null, width: String|null, radius: String|null, shadow: String|null }
     */
    static state( classValue, styleValue, ctx ) {
      ctx = ctx || BorderEditor.context();
      let config = ctx.config;
      let classes = CssClassEditor.parse( classValue );
      let has = cls => !!cls && classes.indexOf( cls ) >= 0;
      let sides = {};
      SIDES.forEach( side => {
        sides[ side ] = ( has( config.sides.all ) || has( config.sides[ side ] ) ) && !has( config.noSides.all ) && !has( config.noSides[ side ] );
      } );
      let key = map => Object.keys( map || {} ).find( k => has( map[ k ] ) ) || null;
      let width = key( config.widths );
      if ( width === null ) {
        InlineStyleEditor.parse( styleValue ).forEach( d => {
          if ( d.property.trim().toLowerCase() === "border-width" && d.value.trim() ) {
            width = BorderEditor.withoutImportant( d.value );
          }
        } );
      }
      let color = ColorEditor.state( classValue, styleValue, ctx.palettes ).border;
      if ( color && color.custom ) {
        color = { custom: BorderEditor.withoutImportant( color.custom ) };
      }
      return {
        sides: sides,
        color: color,
        width: width,
        radius: key( config.radius ),
        shadow: key( config.shadow ),
      };
    }

    /**
     * Applies changes: { sides: { top: Boolean... }, color: { name }|{ custom }|null, width, radius, shadow };
     * a key not given is left as it is. The classes of a changed property are replaced (added at the end),
     * unchanged values are returned as they were given (the same strings).
     * @param {String} classValue
     * @param {String} styleValue
     * @param {Object} changes
     * @param {Object} ctx - see context()
     * @returns {Object} { class, style }
     */
    static apply( classValue, styleValue, changes, ctx ) {
      ctx = ctx || BorderEditor.context();
      let config = ctx.config;
      let classes = CssClassEditor.parse( classValue );
      let declarations = InlineStyleEditor.parse( styleValue );
      let originalClasses = classes.join( " " );
      let originalStyle = InlineStyleEditor.serialize( declarations );
      let values = map => Object.keys( map || {} ).map( k => map[ k ] ).filter( c => c );
      let replace = ( all, wanted ) => {
        classes = classes.filter( c => all.indexOf( c ) < 0 ).concat( wanted.filter( c => c ) );
      };

      if ( "sides" in changes ) {
        let sides = changes.sides || {};
        let on = SIDES.filter( side => sides[ side ] );
        let wanted = on.length === 4 && config.sides.all ? [ config.sides.all ] : on.map( side => config.sides[ side ] );
        replace( values( config.sides ).concat( values( config.noSides ) ), wanted );
      }
      if ( "width" in changes ) {
        let width = changes.width === null || changes.width === undefined ? "" : String( changes.width ).trim();
        let cls = width && config.widths ? config.widths[ width ] : null;
        replace( values( config.widths ), [ cls ] );
        declarations = declarations.filter( d => d.property.trim().toLowerCase() !== "border-width" );
        if ( width && !cls ) {
          declarations.push( { property: "border-width", value: width + ( config.important ? " !important" : "" ) } );
        }
      }
      [ "radius", "shadow" ].forEach( name => {
        if ( name in changes ) {
          replace( values( config[ name ] ), [ changes[ name ] ? config[ name ][ changes[ name ] ] : null ] );
        }
      } );

      let result = {
        class: classes.join( " " ) === originalClasses ? classValue : classes.join( " " ),
        style: InlineStyleEditor.serialize( declarations ) === originalStyle ? styleValue : InlineStyleEditor.serialize( declarations ),
      };
      if ( "color" in changes ) {
        let change = changes.color && changes.color.custom ? { custom: BorderEditor.withoutImportant( changes.color.custom ) } : changes.color;
        let colored = ColorEditor.apply( result.class, result.style, { border: change }, ctx.palettes );
        if ( config.important && colored.style !== result.style ) {
          let declarations = InlineStyleEditor.parse( colored.style ).map( d => d.property.trim().toLowerCase() === "border-color" ?
            { property: d.property, value: BorderEditor.withoutImportant( d.value ) + " !important" } : d );
          colored.style = InlineStyleEditor.serialize( declarations );
        }
        result = colored;
      }
      return result;
    }

    static withoutImportant( value ) {
      return String( value ).trim().replace( /\s*!important$/i, "" );
    }

    /**
     * A width typed into the field: a plain number is px, unless the web has a class for it; null when it's not a width
     * @param {String} value
     * @param {Object} config - see config()
     * @returns {String|null} "" for no width
     */
    static parseWidth( value, config ) {
      value = String( value || "" ).trim();
      if ( !value || ( config.widths && config.widths[ value ] ) ) {
        return value;
      }
      if ( /^\d+(\.\d+)?$/.test( value ) ) {
        value += "px";
      }
      let valid = !( root.CSS && root.CSS.supports ) || root.CSS.supports( "border-width", value );
      return valid && !/^-/.test( value ) ? value : null;
    }

    static attach( container, classEditor, styleEditor ) {
      if ( !this.template() ) {
        return null;
      }
      ColorEditor.setUpColoris();
      return super.attach( container, classEditor, styleEditor );
    }

    constructor( container, template, classEditor, styleEditor ) {
      super( template, classEditor, styleEditor, BorderEditor.context() );
      let config = this.context.config;
      let fields = this.fields;

      // sides: a click on a side toggles it, "all" sets all of them (or none, when all are set)
      this.sideButtons = [ ...fields.querySelectorAll( ".js--sides [data-side]" ) ];
      this.labelGroup( "sides" );
      this.sideButtons.forEach( btn => btn.addEventListener( "click", () => {
        let sides = Object.assign( {}, this.current().sides );
        if ( btn.dataset.side === "all" ) {
          let all = SIDES.every( side => sides[ side ] );
          SIDES.forEach( side => { sides[ side ] = !all; } );
        } else {
          sides[ btn.dataset.side ] = !sides[ btn.dataset.side ];
        }
        this.change( { sides: sides } );
      } ) );

      this.swatches = new ColorEditor.Swatches( this.labelGroup( "color" ), this.context.palettes.border, "border-color", {
        current: () => this.current().color,
        change: color => this.change( this.withBorder( { color: color }, color ) ),
      } );

      this.widthInput = fields.querySelector( ".js--width-input" );
      this.labelGroup( "width" );
      let commitWidth = () => {
        let width = BorderEditor.parseWidth( this.widthInput.value, config );
        if ( width === null ) {
          this.widthInput.classList.add( "is-invalid" );
          return;
        }
        this.change( this.withBorder( { width: width || null }, width ) );
      };
      this.widthInput.addEventListener( "change", commitWidth );
      this.widthInput.addEventListener( "keydown", e => {
        if ( e.key === "Enter" ) {
          commitWidth();
        }
      } );

      this.selects = {};
      [ "radius", "shadow" ].forEach( name => {
        this.labelGroup( name );
        let select = fields.querySelector( ".js--" + name + "-select" );
        [ ...select.options ].forEach( option => {
          if ( option.value && !( config[ name ] || {} )[ option.value ] ) {
            option.remove(); // no class for it
          }
        } );
        select.addEventListener( "change", () => this.change( { [ name ]: select.value || null } ) );
        this.selects[ name ] = select;
      } );

      this.mount( container );
    }

    // A color or a width of a block without a border adds the border on all sides
    withBorder( changes, value ) {
      if ( value && !SIDES.some( side => this.current().sides[ side ] ) ) {
        changes.sides = { top: true, right: true, bottom: true, left: true };
      }
      return changes;
    }

    render() {
      let state = this.current();
      this.sideButtons.forEach( btn => {
        let side = btn.dataset.side;
        InspectorPanel.press( btn, side === "all" ? SIDES.every( s => state.sides[ s ] ) : state.sides[ side ] );
      } );
      this.swatches.render( state.color );
      if ( root.document.activeElement !== this.widthInput ) {
        this.widthInput.value = state.width || "";
      }
      this.widthInput.classList.remove( "is-invalid" );
      Object.keys( this.selects ).forEach( name => { this.selects[ name ].value = state[ name ] || ""; } );
    }
  }

  if ( node ) {
    module.exports = BorderEditor;
  } else {
    root.UTILS = root.UTILS || { };
    root.UTILS.BorderEditor = BorderEditor;
  }

} )( typeof window !== "undefined" ? window : this );
