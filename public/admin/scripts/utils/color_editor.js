/**
 * Color editor
 * Background and text color of a block in the inspector of the block view (a [div], a [row], a column...),
 * shown under the block's other fields. Like the typography panel (typography_editor.js), it's not a storage
 * of its own, but another view of the block's class and style editors (UTILS.CssClassEditor, UTILS.InlineStyleEditor):
 *
 * - a color of the web's palette is written as a utility class (bg-primary, text-white...), so the content follows
 *   the web's colors; a declaration of the same property (background-color, color) is removed from the style;
 * - a custom color (chosen by Coloris, https://github.com/mdbassit/Coloris) is written as a declaration
 *   into the style, and the palette's classes of the property are removed;
 * - a color of the palette without a utility class (in Bootstrap 4 black) is written as a declaration too.
 *
 * The palette: white, black, the web's $theme-colors, including the colors a project adds to the map,
 * and the project's own colors from window.mdBlockEditorConfig.colors (the setting MD_BLOCK_EDITOR_CONFIG, see colors()). Their names and values come from CSS custom properties written by
 * public/admin/styles/md_preview_content.scss (--frontend-theme-colors, --frontend-theme-color-<name>), compiled with the web's
 * variables. The classes and the other colors come from window.colorEditorConfig
 * (app/views/admin/shared/editor_modals/_color_editor.tpl), a project with other utility classes overrides the template.
 *
 * Usage (in an inserter's inspect()):
 *
 *   let classEditor = new UTILS.CssClassEditor( ..., { onChange: ... } );
 *   let styleEditor = new UTILS.InlineStyleEditor( ..., { onChange: ... } );
 *   UTILS.ColorEditor.attach( container, classEditor, styleEditor ); // appended to container
 *
 * The panel calls the editors' own onChange after changing their values, so the inserter applies the change as usual.
 * Without the template (#color_editor) nothing is shown; without Coloris the custom color is a plain text field.
 *
 * Reading and changing the values don't need DOM (testable in Node.js):
 *
 *   let palettes = UTILS.ColorEditor.palettes( { theme: [ { name: "primary", value: "#007bff" } ] } );
 *   UTILS.ColorEditor.state( "card bg-primary", "color: #333;", palettes );
 *   // { background: { name: "primary" }, text: { custom: "#333" } }
 *   UTILS.ColorEditor.apply( "card bg-primary", "", { background: { custom: "#fafafa" } }, palettes );
 *   // { class: "card", style: "background-color: #fafafa;" }
 *
 * Dependencies:
 *
 * css_class_editor.js, inline_style_editor.js (parse() and serialize())
 * _color_editor.tpl (the panel, the classes and the colors), _md_block_editor.scss,
 * md_preview_content.scss (the web's palette), Coloris (vendor.js, vendor.css; optional)
 */
( function( root ) {

  let CssClassEditor = ( typeof module !== "undefined" && module.exports ) ? require( "./css_class_editor.js" ) : root.UTILS.CssClassEditor;
  let InlineStyleEditor = ( typeof module !== "undefined" && module.exports ) ? require( "./inline_style_editor.js" ) : root.UTILS.InlineStyleEditor;

  let PROPERTIES = { background: "background-color", text: "color" };

  // Bootstrap 4 defaults, when the web's palette is not found in the page
  let DEFAULT_THEME = [ "primary", "secondary", "success", "info", "warning", "danger", "light", "dark" ];

  class ColorEditor {

    // The classes and the colors outside $theme-colors; overridden by window.colorEditorConfig (_color_editor.tpl)
    static config() {
      let defaults = {
        classes: { background: "bg-{name}", text: "text-{name}" },
        // a class: the color is written as the class; null: as a declaration with the value; false: not offered
        extra: [
          { name: "white", value: "#fff", background: "bg-white", text: "text-white" },
          { name: "black", value: "#000", background: null, text: null },
        ],
        theme: null, // [ { name, value } ]; null = from md_preview_content.scss, see themeColors()
        colors: null, // the project's own colors, [ { name, value, background, text } ]; null = see colors()
      };
      return Object.assign( defaults, root.colorEditorConfig || {} );
    }

    /**
     * The project's own colors, offered after the web's $theme-colors: window.mdBlockEditorConfig.colors
     * (MD_BLOCK_EDITOR_CONFIG["colors"] in config/settings.php), given by name, either by a value only
     * (written as an inline style) or with the web's utility classes (a property without a class is written
     * as an inline style, false = not offered for it):
     *
     *   { cream: "#f5ecd7", "brand-light": { value: "#fde8ea", background: "bg-brand-light", text: false } }
     *
     * @param {Object|Array} colors - optional, window.mdBlockEditorConfig.colors by default; an array of { name, ... } is taken too
     * @returns {Array} [ { name, value, background, text } ]
     */
    static colors( colors ) {
      if ( colors === undefined ) {
        colors = root.mdBlockEditorConfig && root.mdBlockEditorConfig.colors;
      }
      if ( !colors ) {
        return [];
      }
      let entries = Array.isArray( colors ) ? colors.map( c => [ c && c.name, c ] ) : Object.keys( colors ).map( name => [ name, colors[ name ] ] );
      return entries
        .map( ( [ name, c ] ) => {
          c = typeof c === "string" ? { value: c } : ( c || {} );
          return {
            name: String( name || "" ).trim(),
            value: String( c.value || "" ).trim(),
            background: c.background === undefined ? null : c.background,
            text: c.text === undefined ? null : c.text,
          };
        } )
        .filter( c => c.name && c.value );
    }

    /**
     * The web's $theme-colors, read from the custom properties written by md_preview_content.scss
     * @returns {Array} [ { name, value } ]
     */
    static themeColors() {
      if ( !root.document || !root.getComputedStyle ) {
        return [];
      }
      let css = root.getComputedStyle( root.document.documentElement );
      let names = css.getPropertyValue( "--frontend-theme-colors" ).trim().split( /\s+/ ).filter( n => n );
      let prefix = "--frontend-theme-color-";
      if ( !names.length ) {
        // the content stylesheet is not linked: Bootstrap's names with the admin's own colors
        names = DEFAULT_THEME;
        prefix = "--";
      }
      return names.map( name => ( { name: name, value: css.getPropertyValue( prefix + name ).trim() } ) );
    }

    /**
     * The colors offered for both properties
     * @param {Object} config - optional, see config()
     * @returns {Object} { background: [ { name, value, class } ], text: [...] }; class null = written as a declaration
     */
    static palettes( config ) {
      config = config || ColorEditor.config();
      let theme = config.theme || ColorEditor.themeColors();
      let result = {};
      Object.keys( PROPERTIES ).forEach( key => {
        let seen = {};
        let list = [];
        let add = ( name, value, cls ) => {
          if ( cls === false || seen[ name ] ) {
            return;
          }
          seen[ name ] = true;
          list.push( { name: name, value: value || "", class: cls || null } );
        };
        ( config.extra || [] ).forEach( c => add( c.name, c.value, c[ key ] === undefined ? null : c[ key ] ) );
        let pattern = config.classes && config.classes[ key ];
        theme.forEach( c => add( c.name, c.value, pattern ? pattern.replace( "{name}", c.name ) : null ) );
        ( config.colors || ColorEditor.colors() ).forEach( c => add( c.name, c.value, c[ key ] ) );
        result[ key ] = list;
      } );
      return result;
    }

    // A color value for comparing: lowercase, #abc expanded to #aabbcc, without !important
    static normalize( value ) {
      value = String( value || "" ).trim().toLowerCase().replace( /\s*!important$/, "" ).replace( /\s+/g, "" );
      let m = value.match( /^#([0-9a-f])([0-9a-f])([0-9a-f])([0-9a-f])?$/ );
      if ( m ) {
        value = "#" + m.slice( 1 ).filter( d => d ).map( d => d + d ).join( "" );
      }
      return value;
    }

    /**
     * What the class and style say; a class wins over a style declaration
     * @param {String} classValue
     * @param {String} styleValue
     * @param {Object} palettes - see palettes()
     * @returns {Object} { background: { name }|{ custom }|null, text: ... }
     */
    static state( classValue, styleValue, palettes ) {
      palettes = palettes || ColorEditor.palettes();
      let classes = CssClassEditor.parse( classValue );
      let declarations = InlineStyleEditor.parse( styleValue );
      let result = {};
      Object.keys( PROPERTIES ).forEach( key => {
        let palette = palettes[ key ] || [];
        let byClass = palette.find( c => c.class && classes.indexOf( c.class ) >= 0 );
        if ( byClass ) {
          result[ key ] = { name: byClass.name };
          return;
        }
        let value = null;
        declarations.forEach( d => {
          if ( d.property.trim().toLowerCase() === PROPERTIES[ key ] && d.value.trim() ) {
            value = d.value.trim();
          }
        } );
        if ( value === null ) {
          result[ key ] = null;
          return;
        }
        // a color of the palette without a class is written as a declaration
        let byValue = palette.find( c => !c.class && ColorEditor.normalize( c.value ) === ColorEditor.normalize( value ) );
        result[ key ] = byValue ? { name: byValue.name } : { custom: value };
      } );
      return result;
    }

    /**
     * Applies changes: { background: { name }|{ custom }|null, text: ... }; a key not given is left as it is.
     * The palette's classes and the declaration of the changed property are removed, then the new class
     * is added at the end of the classes or the declaration at the end of the style.
     * Unchanged values are returned as they were given (the same strings).
     * @param {String} classValue
     * @param {String} styleValue
     * @param {Object} changes
     * @param {Object} palettes - see palettes()
     * @returns {Object} { class, style }
     */
    static apply( classValue, styleValue, changes, palettes ) {
      palettes = palettes || ColorEditor.palettes();
      let classes = CssClassEditor.parse( classValue );
      let declarations = InlineStyleEditor.parse( styleValue );
      let originalClasses = classes.join( " " );
      let originalStyle = InlineStyleEditor.serialize( declarations );
      Object.keys( PROPERTIES ).forEach( key => {
        if ( !( key in changes ) ) {
          return;
        }
        let palette = palettes[ key ] || [];
        let property = PROPERTIES[ key ];
        let all = palette.filter( c => c.class ).map( c => c.class );
        classes = classes.filter( c => all.indexOf( c ) < 0 );
        declarations = declarations.filter( d => d.property.trim().toLowerCase() !== property );
        let change = changes[ key ];
        let color = change && change.name ? palette.find( c => c.name === change.name ) : null;
        if ( color && color.class ) {
          classes.push( color.class );
        } else if ( color && color.value ) {
          declarations.push( { property: property, value: color.value } );
        } else if ( change && change.custom && String( change.custom ).trim() ) {
          declarations.push( { property: property, value: String( change.custom ).trim() } );
        }
      } );
      let newStyle = InlineStyleEditor.serialize( declarations );
      return {
        class: classes.join( " " ) === originalClasses ? classValue : classes.join( " " ),
        style: newStyle === originalStyle ? styleValue : newStyle,
      };
    }

    /**
     * True when the browser takes the value as a color (always true without CSS.supports())
     * @param {String} value
     * @returns {Boolean}
     */
    static isColor( value ) {
      return !( root.CSS && root.CSS.supports ) || root.CSS.supports( "color", value );
    }

    /**
     * Appends the panel to the container and connects it with the class and style editors
     * @param {Element} container
     * @param {CssClassEditor} classEditor
     * @param {InlineStyleEditor} styleEditor
     * @returns {ColorEditor|null} null without the template
     */
    static attach( container, classEditor, styleEditor ) {
      let template = root.document && root.document.getElementById( "color_editor" );
      if ( !template ) {
        return null;
      }
      ColorEditor.setUpColoris();
      return new ColorEditor( container, template, classEditor, styleEditor );
    }

    // Options of Coloris for the custom colors of the panel (an instance, the page's other pickers keep theirs)
    static setUpColoris() {
      if ( !root.Coloris ) {
        return;
      }
      let dark = root.document.body.classList.contains( "dark-mode" );
      root.Coloris.setInstance( ".color-editor__custom input", {
        alpha: true,
        forceAlpha: false,
        format: "hex",
        formatToggle: false,
        swatches: [],
        swatchesOnly: false,
        clearButton: false,
        closeButton: false,
        focusInput: true,
        themeMode: dark ? "dark" : "light",
      } );
      if ( !ColorEditor.escapeHandled ) {
        ColorEditor.escapeHandled = true;
        // Esc closes the open picker (Coloris), but must not leave the fullscreen too (see md_editor_fullscreen.js)
        root.document.addEventListener( "keydown", e => {
          if ( e.key === "Escape" && root.document.querySelector( "#clr-picker.clr-open" ) ) {
            e.preventDefault();
          }
        }, true );
      }
    }

    constructor( container, template, classEditor, styleEditor ) {
      this.classEditor = classEditor;
      this.styleEditor = styleEditor;
      this.palettes = ColorEditor.palettes();
      let id = "color_editor_" + ( ++ColorEditor.count );

      let fields = template.content.cloneNode( true );
      this.element = fields.firstElementChild;
      this.rows = {};
      Object.keys( PROPERTIES ).forEach( key => {
        let label = fields.querySelector( ".js--" + key + "-label" );
        let group = fields.querySelector( ".js--" + key );
        label.id = id + "_" + key + "_label";
        group.setAttribute( "aria-labelledby", label.id );
        let none = group.querySelector( ".js--none" );
        let field = group.querySelector( ".js--custom" );
        let input = field.querySelector( "input" );
        let swatches = [ none ];
        this.palettes[ key ].forEach( color => {
          let btn = root.document.createElement( "button" );
          btn.type = "button";
          btn.className = "color-editor__swatch";
          btn.dataset.color = color.name;
          btn.style.setProperty( "--swatch-color", color.value );
          let how = color.class || ( PROPERTIES[ key ] + ": " + color.value );
          btn.title = color.name + " (" + how + ")";
          btn.setAttribute( "aria-label", color.name );
          btn.setAttribute( "aria-pressed", "false" );
          group.insertBefore( btn, field );
          swatches.push( btn );
        } );
        swatches.forEach( btn => btn.addEventListener( "click", () => {
          let name = btn.dataset.color;
          let current = this.current()[ key ];
          // a click on the pressed swatch removes the color
          let change = {};
          change[ key ] = name && !( current && current.name === name ) ? { name: name } : null;
          this.change( change );
        } ) );

        let commit = () => {
          let value = input.value.trim();
          let current = this.current()[ key ];
          let change = {};
          if ( !value ) {
            if ( !current || !current.custom ) {
              return;
            }
            change[ key ] = null;
          } else if ( ColorEditor.isColor( value ) ) {
            change[ key ] = { custom: value };
          } else {
            this.render(); // not a color: back to the current value
            return;
          }
          this.change( change );
        };
        input.addEventListener( "change", commit );
        input.addEventListener( "keydown", e => {
          if ( e.key === "Enter" ) {
            commit();
          }
        } );
        // the picker is open: its value isn't replaced when the panel is rendered
        input.addEventListener( "open", () => { this.picking = input; } );
        // Coloris triggers "change" only after the picker is closed (in a timeout): a click closing it may have
        // already selected another block, so the color is committed when it's closed (Esc reverts the value first)
        input.addEventListener( "close", () => {
          this.picking = null;
          commit();
        } );
        // the theme of the picker follows the admin's dark mode
        field.addEventListener( "pointerdown", () => ColorEditor.setUpColoris() );
        field.addEventListener( "focusin", () => ColorEditor.setUpColoris() );

        this.rows[ key ] = { swatches: swatches, field: field, input: input };
      } );

      // changes made in the editors are shown in the panel
      [ classEditor, styleEditor ].forEach( editor => {
        let onChange = editor.onChange;
        editor.onChange = value => {
          if ( onChange ) {
            onChange( value );
          }
          this.render();
        };
      } );

      container.appendChild( fields );
      this.render();
    }

    current() {
      return ColorEditor.state( this.classEditor.getValue(), this.styleEditor.getValue(), this.palettes );
    }

    render() {
      let state = this.current();
      Object.keys( PROPERTIES ).forEach( key => {
        let row = this.rows[ key ];
        let color = state[ key ];
        row.swatches.forEach( btn => {
          let name = btn.dataset.color;
          let pressed = name ? !!( color && color.name === name ) : !color;
          btn.classList.toggle( "active", pressed );
          btn.setAttribute( "aria-pressed", pressed ? "true" : "false" );
        } );
        let custom = color && color.custom ? color.custom : "";
        row.field.classList.toggle( "active", !!custom );
        if ( this.picking !== row.input ) {
          row.input.value = custom;
          row.field.style.color = custom;
        }
      } );
    }

    /**
     * Writes the change into the editors and calls their onChange (the inserter applies it)
     * @param {Object} changes - see apply()
     */
    change( changes ) {
      let classValue = this.classEditor.getValue();
      let styleValue = this.styleEditor.getValue();
      let result = ColorEditor.apply( classValue, styleValue, changes, this.palettes );
      if ( result.style !== styleValue ) {
        this.styleEditor.setValue( result.style );
        if ( this.styleEditor.onChange ) {
          this.styleEditor.onChange( this.styleEditor.getValue() );
        }
      }
      if ( result.class !== classValue ) {
        this.classEditor.setValue( result.class );
        if ( this.classEditor.onChange ) {
          this.classEditor.onChange( this.classEditor.getValue() );
        }
      }
      this.render();
    }
  }

  ColorEditor.count = 0;
  ColorEditor.escapeHandled = false;

  if ( typeof module !== "undefined" && module.exports ) {
    module.exports = ColorEditor;
  } else {
    root.UTILS = root.UTILS || { };
    root.UTILS.ColorEditor = ColorEditor;
  }

} )( typeof window !== "undefined" ? window : this );
