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
 * Under the colors, the contrast of the text and background is shown (WCAG 2), a warning under config.contrast;
 * a color not set in the block is the web's own (--frontend-body-bg, --frontend-body-color, see contrast()).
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
 * The panel calls the editors' own onChange after changing their values, so the inserter applies the change as usual
 * (the common base UTILS.InspectorPanel, inspector_panel.js).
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
 * inspector_panel.js (the base: attach(), the connection with the editors), css_class_editor.js, inline_style_editor.js (parse() and serialize())
 * _color_editor.tpl (the panel, the classes and the colors), _md_block_editor.scss,
 * md_preview_content.scss (the web's palette), Coloris (vendor.js, vendor.css; optional)
 */
( function( root ) {

  let CssClassEditor = ( typeof module !== "undefined" && module.exports ) ? require( "./css_class_editor.js" ) : root.UTILS.CssClassEditor;
  let InlineStyleEditor = ( typeof module !== "undefined" && module.exports ) ? require( "./inline_style_editor.js" ) : root.UTILS.InlineStyleEditor;
  let InspectorPanel = ( typeof module !== "undefined" && module.exports ) ? require( "./inspector_panel.js" ) : root.UTILS.InspectorPanel;

  // the properties a palette can be made for (palettes() makes them for the keys of config.classes)
  let PROPERTIES = { background: "background-color", text: "color", border: "border-color" };

  // Bootstrap 4 defaults, when the web's palette is not found in the page
  let DEFAULT_THEME = [ "primary", "secondary", "success", "info", "warning", "danger", "light", "dark" ];

  class ColorEditor extends InspectorPanel {

    static get templateId() {
      return "color_editor";
    }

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
        contrast: 4.5, // the lowest contrast of text and background not warned about (WCAG AA); false = not shown
        page: null, // the web's own colors, { background, text }; null = from md_preview_content.scss, see pageColors()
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
            border: c.border === undefined ? null : c.border,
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
     * The colors offered for the properties, those of config.classes (background, text; border in border_editor.js)
     * @param {Object} config - optional, see config()
     * @returns {Object} { background: [ { name, value, class } ], text: [...] }; class null = written as a declaration
     */
    static palettes( config ) {
      config = config || ColorEditor.config();
      let theme = config.theme || ColorEditor.themeColors();
      let result = {};
      Object.keys( config.classes || {} ).filter( key => PROPERTIES[ key ] ).forEach( key => {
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
      Object.keys( palettes ).filter( key => PROPERTIES[ key ] ).forEach( key => {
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
      Object.keys( palettes ).filter( key => PROPERTIES[ key ] ).forEach( key => {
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
     * The web's background and text color ($body-bg, $body-color), read from the custom properties
     * written by md_preview_content.scss; Bootstrap's defaults without them
     * @returns {Object} { background, text }
     */
    static pageColors() {
      let result = { background: "#fff", text: "#212529" };
      if ( root.document && root.getComputedStyle ) {
        let css = root.getComputedStyle( root.document.documentElement );
        result.background = css.getPropertyValue( "--frontend-body-bg" ).trim() || result.background;
        result.text = css.getPropertyValue( "--frontend-body-color" ).trim() || result.text;
      }
      return result;
    }

    /**
     * A color as { r, g, b, a } (0-255, a 0-1): hex, rgb()/rgba(), transparent; other notations (names, hsl()...)
     * through the browser's canvas; null when it's not a color
     * @param {String} value
     * @returns {Object|null}
     */
    static parseColor( value ) {
      value = String( value || "" ).trim().toLowerCase().replace( /\s*!important$/, "" );
      if ( !value ) {
        return null;
      }
      if ( value === "transparent" ) {
        return { r: 0, g: 0, b: 0, a: 0 };
      }
      let m = value.match( /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/ );
      if ( m ) {
        let hex = m[ 1 ].length <= 4 ? m[ 1 ].split( "" ).map( d => d + d ).join( "" ) : m[ 1 ];
        let n = i => parseInt( hex.substr( i * 2, 2 ), 16 );
        return { r: n( 0 ), g: n( 1 ), b: n( 2 ), a: hex.length === 8 ? n( 3 ) / 255 : 1 };
      }
      m = value.match( /^rgba?\(([^)]*)\)$/ );
      if ( m ) {
        let parts = m[ 1 ].split( /[\s,/]+/ ).filter( p => p );
        if ( parts.length < 3 ) {
          return null;
        }
        let channel = p => /%$/.test( p ) ? parseFloat( p ) * 2.55 : parseFloat( p );
        let alpha = parts[ 3 ] === undefined ? 1 : ( /%$/.test( parts[ 3 ] ) ? parseFloat( parts[ 3 ] ) / 100 : parseFloat( parts[ 3 ] ) );
        let color = { r: channel( parts[ 0 ] ), g: channel( parts[ 1 ] ), b: channel( parts[ 2 ] ), a: alpha };
        return [ color.r, color.g, color.b, color.a ].some( v => isNaN( v ) ) ? null : color;
      }
      // other notations: the canvas normalizes them to hex or rgba()
      let context = ColorEditor.canvasContext();
      if ( context && ColorEditor.isColor( value ) ) {
        context.fillStyle = "#000";
        context.fillStyle = value;
        let normalized = String( context.fillStyle ).toLowerCase();
        if ( /^#|^rgba?\(/.test( normalized ) ) {
          return ColorEditor.parseColor( normalized );
        }
      }
      return null;
    }

    static canvasContext() {
      if ( ColorEditor.canvas === undefined ) {
        let canvas = root.document && root.document.createElement && root.document.createElement( "canvas" );
        ColorEditor.canvas = ( canvas && canvas.getContext && canvas.getContext( "2d" ) ) || null;
      }
      return ColorEditor.canvas;
    }

    // A color with alpha over an opaque one
    static composite( color, under ) {
      let a = Math.max( 0, Math.min( 1, color.a ) );
      let mix = k => color[ k ] * a + under[ k ] * ( 1 - a );
      return { r: mix( "r" ), g: mix( "g" ), b: mix( "b" ), a: 1 };
    }

    // The relative luminance (WCAG 2)
    static luminance( color ) {
      let channel = v => {
        v = Math.max( 0, Math.min( 255, v ) ) / 255;
        return v <= 0.03928 ? v / 12.92 : Math.pow( ( v + 0.055 ) / 1.055, 2.4 );
      };
      return 0.2126 * channel( color.r ) + 0.7152 * channel( color.g ) + 0.0722 * channel( color.b );
    }

    // The contrast ratio of two opaque colors, 1-21 (WCAG 2)
    static contrastRatio( a, b ) {
      let [ l1, l2 ] = [ ColorEditor.luminance( a ), ColorEditor.luminance( b ) ].sort( ( x, y ) => y - x );
      return ( l1 + 0.05 ) / ( l2 + 0.05 );
    }

    /**
     * The contrast of the block's text and background; a color not set is the web's one (page),
     * a transparent one is laid over the color under it. A parent block's colors are not known.
     * @param {Object} state - see state()
     * @param {Object} palettes - see palettes()
     * @param {Object} page - the web's colors { background, text }, see pageColors()
     * @returns {Object|null} { ratio, background, text (opaque { r, g, b, a }), assumed: [ "background"|"text" ] }; null when no color is set or a color isn't known
     */
    static contrast( state, palettes, page ) {
      if ( !state.background && !state.text ) {
        return null;
      }
      page = page || ColorEditor.pageColors();
      let assumed = [];
      let value = key => {
        let color = state[ key ];
        if ( !color ) {
          assumed.push( key );
          return page[ key ];
        }
        if ( color.custom ) {
          return color.custom;
        }
        let entry = ( palettes[ key ] || [] ).find( c => c.name === color.name );
        return entry ? entry.value : null;
      };
      let white = { r: 255, g: 255, b: 255, a: 1 };
      let pageBackground = ColorEditor.parseColor( page.background );
      let background = ColorEditor.parseColor( value( "background" ) );
      let text = ColorEditor.parseColor( value( "text" ) );
      if ( !background || !text ) {
        return null;
      }
      background = ColorEditor.composite( background, pageBackground ? ColorEditor.composite( pageBackground, white ) : white );
      text = ColorEditor.composite( text, background );
      return { ratio: ColorEditor.contrastRatio( background, text ), background: background, text: text, assumed: assumed };
    }

    // UI strings (rendered in the template), with English fallbacks
    static texts() {
      return Object.assign( {
        contrast: "Contrast %s:1",
        lowContrast: "Low contrast %s:1, the text may be hard to read (at least %s:1 is recommended)",
        assumedBackground: "Against the web's background color; a parent block's color isn't taken into account",
        assumedText: "With the web's text color; a parent block's color isn't taken into account",
      }, root.colorEditorTexts || {} );
    }

    // The panel; Coloris gets its options first
    static attach( container, classEditor, styleEditor ) {
      if ( !this.template() ) {
        return null;
      }
      ColorEditor.setUpColoris();
      return super.attach( container, classEditor, styleEditor );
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
      super( template, classEditor, styleEditor, ColorEditor.palettes() );
      this.palettes = this.context;
      this.config = ColorEditor.config();
      this.page = this.config.page || ColorEditor.pageColors();
      this.texts = ColorEditor.texts();
      this.contrastInfo = this.fields.querySelector( ".js--contrast" );
      this.rows = {};
      Object.keys( this.palettes ).forEach( key => {
        this.rows[ key ] = new ColorSwatches( this.labelGroup( key ), this.palettes[ key ], PROPERTIES[ key ], {
          current: () => this.current()[ key ],
          change: color => this.change( { [ key ]: color } ),
        } );
      } );

      this.mount( container );
    }

    render() {
      let state = this.current();
      Object.keys( this.rows ).forEach( key => this.rows[ key ].render( state[ key ] ) );
      this.renderContrast( state );
    }

    // The contrast of the text and background, a warning under config.contrast
    renderContrast( state ) {
      let info = this.contrastInfo;
      if ( !info ) {
        return;
      }
      let contrast = this.config.contrast ? ColorEditor.contrast( state, this.palettes, this.page ) : null;
      info.hidden = !contrast;
      if ( !contrast ) {
        return;
      }
      let ratio = Math.floor( contrast.ratio * 10 ) / 10; // rounded down: 4.49 isn't 4.5
      let low = contrast.ratio < this.config.contrast;
      let lang = root.document.documentElement.lang || undefined;
      let format = n => n.toLocaleString( lang, { maximumFractionDigits: 1 } ); // a decimal comma in Czech
      let rgb = c => "rgb(" + [ c.r, c.g, c.b ].map( Math.round ).join( "," ) + ")";
      info.classList.toggle( "color-editor__contrast--low", low );
      info.querySelector( ".js--contrast-sample" ).style.cssText = "background-color: " + rgb( contrast.background ) + "; color: " + rgb( contrast.text ) + ";";
      info.querySelector( ".js--contrast-text" ).textContent = low ?
        this.texts.lowContrast.replace( "%s", format( ratio ) ).replace( "%s", format( this.config.contrast ) ) :
        this.texts.contrast.replace( "%s", format( ratio ) );
      info.title = contrast.assumed.map( key => key === "background" ? this.texts.assumedBackground : this.texts.assumedText ).join( "\n" );
    }

  }

  /**
   * A row of swatches of a palette and a custom color (Coloris) in a group of a template:
   *
   *   <div class="color-editor__colors js--background" role="group">
   *     <button type="button" class="color-editor__swatch color-editor__swatch--none js--none" data-color=""></button>
   *     <div class="clr-field color-editor__custom js--custom"><button type="button"></button><input data-coloris></div>
   *   </div>
   *
   * The swatches are inserted before the custom field. Used by the colors panel and by border_editor.js.
   */
  class ColorSwatches {

    /**
     * @param {Element} group
     * @param {Array} palette - see ColorEditor.palettes()
     * @param {String} property - the CSS property (in the swatches' titles)
     * @param {Object} options - { current: () => { name }|{ custom }|null, change: ( { name }|{ custom }|null ) => {} }
     */
    constructor( group, palette, property, options ) {
      let none = group.querySelector( ".js--none" );
      let field = group.querySelector( ".js--custom" );
      let input = field.querySelector( "input" );
      this.field = field;
      this.input = input;
      this.picking = false;
      this.swatches = [ none ];
      palette.forEach( color => {
        let btn = root.document.createElement( "button" );
        btn.type = "button";
        btn.className = "color-editor__swatch";
        btn.dataset.color = color.name;
        btn.style.setProperty( "--swatch-color", color.value );
        btn.title = color.name + " (" + ( color.class || ( property + ": " + color.value ) ) + ")";
        btn.setAttribute( "aria-label", color.name );
        btn.setAttribute( "aria-pressed", "false" );
        group.insertBefore( btn, field );
        this.swatches.push( btn );
      } );
      this.swatches.forEach( btn => btn.addEventListener( "click", () => {
        let name = btn.dataset.color;
        let current = options.current();
        // a click on the pressed swatch removes the color
        options.change( name && !( current && current.name === name ) ? { name: name } : null );
      } ) );

      let commit = () => {
        let value = input.value.trim();
        let current = options.current();
        if ( !value ) {
          if ( current && current.custom ) {
            options.change( null );
          }
        } else if ( ColorEditor.isColor( value ) ) {
          options.change( { custom: value } );
        } else {
          this.render( current ); // not a color: back to the current value
        }
      };
      input.addEventListener( "change", commit );
      input.addEventListener( "keydown", e => {
        if ( e.key === "Enter" ) {
          commit();
        }
      } );
      // the picker is open: its value isn't replaced when the panel is rendered
      input.addEventListener( "open", () => { this.picking = true; } );
      // Coloris triggers "change" only after the picker is closed (in a timeout): a click closing it may have
      // already selected another block, so the color is committed when it's closed (Esc reverts the value first)
      input.addEventListener( "close", () => {
        this.picking = false;
        commit();
      } );
      // the theme of the picker follows the admin's dark mode
      field.addEventListener( "pointerdown", () => ColorEditor.setUpColoris() );
      field.addEventListener( "focusin", () => ColorEditor.setUpColoris() );
    }

    // Shows the color: { name }|{ custom }|null
    render( color ) {
      this.swatches.forEach( btn => {
        let name = btn.dataset.color;
        InspectorPanel.press( btn, name ? color && color.name === name : !color );
      } );
      let custom = color && color.custom ? color.custom : "";
      this.field.classList.toggle( "active", !!custom );
      if ( !this.picking ) {
        this.input.value = custom;
        this.field.style.color = custom;
      }
    }
  }

  ColorEditor.Swatches = ColorSwatches;
  ColorEditor.escapeHandled = false;

  if ( typeof module !== "undefined" && module.exports ) {
    module.exports = ColorEditor;
  } else {
    root.UTILS = root.UTILS || { };
    root.UTILS.ColorEditor = ColorEditor;
  }

} )( typeof window !== "undefined" ? window : this );
