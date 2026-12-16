/**
 * Spacing editor
 * Padding and margin of a block in the inspector of the block view (a [div], a [row], a column...), as a box model
 * like in the browser's developer tools: the margin box around the padding box, a field on each side.
 * Like the typography panel (typography_editor.js), it's not a storage of its own, but another view of the block's
 * class and style editors (UTILS.CssClassEditor, UTILS.InlineStyleEditor):
 *
 * - a step of the web's $spacers (0-5, for margins also auto and negative n1-n5) is written as a Bootstrap utility class,
 *   per breakpoint (pt-3, px-md-2, mb-lg-n1); the fewest classes are written (p-3 instead of pt-3 pr-3 pb-3 pl-3);
 * - a custom value (12px, 1.5rem...) is written into the style (padding-top: 12px, or the shorthand when all sides have one);
 *   an inline style isn't responsive and wins over the classes, so it can be set for all widths only, and the side's
 *   fields of the other breakpoints are disabled;
 * - a breakpoint shows its own values, values inherited from narrower breakpoints are shown as placeholders;
 * - the hovered (or focused) field or box is highlighted in the block view like in the browser's developer tools:
 *   the panel triggers the event "mdinspector:highlight" (bubbling, detail { property, side } or null; side null = all sides),
 *   the block view (md_block_editor.js, drawSpacingHighlight()) draws the selected block's margin and padding.
 *
 * The steps come from CSS custom properties written by public/admin/styles/md_preview_content.scss
 * (--frontend-spacers, --frontend-spacer-<step>), compiled with the web's variables, the breakpoints from
 * window.mdBlockEditorConfig.breakpoints (MD_BLOCK_EDITOR_CONFIG), the letters of the classes from
 * window.spacingEditorConfig (app/views/admin/shared/editor_modals/_spacing_editor.tpl; Bootstrap 5 has e/s for right/left).
 *
 * Usage (in an inserter's inspect()):
 *
 *   UTILS.SpacingEditor.attach( container, classEditor, styleEditor ); // appended to container
 *
 * The panel calls the editors' own onChange after changing their values, so the inserter applies the change as usual
 * (the common base UTILS.InspectorPanel, inspector_panel.js).
 * Without the template (#spacing_editor) nothing is shown.
 *
 * Reading and changing the values don't need DOM (testable in Node.js):
 *
 *   let ctx = UTILS.SpacingEditor.context( { spacers: [ "0", "1", "2", "3", "4", "5" ], breakpoints: [ "xs", "md" ] } );
 *   UTILS.SpacingEditor.state( "p-3 pt-md-0", "margin-top: 12px", ctx );
 *   // { classes: { xs: { padding: { top: "3", ... }, margin: {...} }, md: { padding: { top: "0", ... } } },
 *   //   style: { padding: {}, margin: { top: "12px" } } }
 *   UTILS.SpacingEditor.apply( "p-3", "", { breakpoint: "xs", property: "padding", sides: [ "top" ], value: "0" }, ctx );
 *   // { class: "py-3 ... }  (see the tests)
 *
 * Dependencies:
 *
 * inspector_panel.js (the base: attach(), the connection with the editors), css_class_editor.js, inline_style_editor.js (parse() and serialize())
 * _spacing_editor.tpl (the panel, the texts), _md_block_editor.scss, md_preview_content.scss (the web's steps)
 */
( function( root ) {

  let CssClassEditor = ( typeof module !== "undefined" && module.exports ) ? require( "./css_class_editor.js" ) : root.UTILS.CssClassEditor;
  let InlineStyleEditor = ( typeof module !== "undefined" && module.exports ) ? require( "./inline_style_editor.js" ) : root.UTILS.InlineStyleEditor;
  let InspectorPanel = ( typeof module !== "undefined" && module.exports ) ? require( "./inspector_panel.js" ) : root.UTILS.InspectorPanel;

  let SIDES = [ "top", "right", "bottom", "left" ];
  let PROPERTIES = [ "padding", "margin" ];
  let DEFAULT_SPACERS = { 0: "0", 1: ".25rem", 2: ".5rem", 3: "1rem", 4: "1.5rem", 5: "3rem" };
  let DEFAULT_BREAKPOINTS = [ "sm", "md", "lg", "xl" ];

  let escape = s => s.replace( /[^a-z0-9]/gi, "\\$&" );
  let emptySides = () => ( { top: null, right: null, bottom: null, left: null } );

  class SpacingEditor extends InspectorPanel {

    static get templateId() {
      return "spacing_editor";
    }

    // The letters of the classes; overridden by window.spacingEditorConfig (_spacing_editor.tpl)
    static config() {
      let defaults = {
        properties: { padding: "p", margin: "m" },
        sides: { top: "t", right: "r", bottom: "b", left: "l", x: "x", y: "y" },
        negative: "n", // the prefix of negative margins (mt-n1); null = not offered
        auto: true, // margins "auto" (mx-auto)
      };
      return Object.assign( defaults, root.spacingEditorConfig || {} );
    }

    /**
     * The web's $spacers, read from the custom properties written by md_preview_content.scss
     * @returns {Object} { "0": "0", "1": ".25rem", ... }
     */
    static spacers() {
      if ( !root.document || !root.getComputedStyle ) {
        return Object.assign( {}, DEFAULT_SPACERS );
      }
      let css = root.getComputedStyle( root.document.documentElement );
      let names = css.getPropertyValue( "--frontend-spacers" ).trim().split( /\s+/ ).filter( n => n );
      if ( !names.length ) {
        return Object.assign( {}, DEFAULT_SPACERS );
      }
      let result = {};
      names.forEach( name => { result[ name ] = css.getPropertyValue( "--frontend-spacer-" + name ).trim(); } );
      return result;
    }

    // Names of the breakpoints, xs (all widths) first; from window.mdBlockEditorConfig.breakpoints
    static breakpoints() {
      let config = root.mdBlockEditorConfig;
      let names = config && config.breakpoints ? Object.keys( config.breakpoints ) : DEFAULT_BREAKPOINTS;
      return [ "xs" ].concat( names.filter( name => name !== "xs" ) );
    }

    /**
     * Everything the static methods need; given values are taken instead of the page's ones (tests)
     * @param {Object} options - { config, spacers (an object or a list of steps), breakpoints }
     * @returns {Object} { config, spacers: { step: size }, breakpoints, tokens: { padding: [...], margin: [...] }, pattern }
     */
    static context( options ) {
      options = options || {};
      let config = options.config || SpacingEditor.config();
      let spacers = options.spacers || SpacingEditor.spacers();
      if ( Array.isArray( spacers ) ) {
        let map = {};
        spacers.forEach( s => { map[ s ] = DEFAULT_SPACERS[ s ] || ""; } );
        spacers = map;
      }
      let breakpoints = options.breakpoints || SpacingEditor.breakpoints();
      let steps = Object.keys( spacers );
      let negative = config.negative ? steps.filter( s => s !== "0" ).map( s => config.negative + s ).reverse() : [];
      let tokens = {
        padding: steps,
        margin: negative.concat( steps ).concat( config.auto ? [ "auto" ] : [] ),
      };
      let letters = Object.keys( config.sides ).map( k => config.sides[ k ] );
      let pattern = new RegExp( "^(" + escape( config.properties.padding ) + "|" + escape( config.properties.margin ) + ")(" +
        letters.map( escape ).join( "|" ) + ")?-(?:(" + breakpoints.filter( b => b !== "xs" ).map( escape ).join( "|" ) + ")-)?(.+)$" );
      return { config: config, spacers: spacers, breakpoints: breakpoints, tokens: tokens, pattern: pattern };
    }

    /**
     * A spacing class: { property, side ("all"|"x"|"y"|"top"...), breakpoint, value }; null for other classes
     * @param {String} cls
     * @param {Object} ctx - see context()
     * @returns {Object|null}
     */
    static parseClass( cls, ctx ) {
      let m = cls.match( ctx.pattern );
      if ( !m ) {
        return null;
      }
      let config = ctx.config;
      let property = m[ 1 ] === config.properties.padding ? "padding" : "margin";
      if ( ctx.tokens[ property ].indexOf( m[ 4 ] ) < 0 ) {
        return null;
      }
      let side = "all";
      if ( m[ 2 ] ) {
        side = Object.keys( config.sides ).find( k => config.sides[ k ] === m[ 2 ] );
      }
      return { property: property, side: side, breakpoint: m[ 3 ] || "xs", value: m[ 4 ] };
    }

    // Values of a padding/margin shorthand: 1-4 values outside parentheses
    static splitShorthand( value ) {
      let parts = [];
      let buffer = "";
      let depth = 0;
      value.trim().split( "" ).forEach( ch => {
        if ( ch === "(" ) {
          depth++;
        } else if ( ch === ")" ) {
          depth = Math.max( 0, depth - 1 );
        }
        if ( /\s/.test( ch ) && depth === 0 ) {
          if ( buffer ) {
            parts.push( buffer );
          }
          buffer = "";
        } else {
          buffer += ch;
        }
      } );
      if ( buffer ) {
        parts.push( buffer );
      }
      if ( !parts.length || parts.length > 4 ) {
        return null;
      }
      let [ t, r, b, l ] = [ parts[ 0 ], parts[ 1 ] || parts[ 0 ], parts[ 2 ] || parts[ 0 ], parts[ 3 ] || parts[ 1 ] || parts[ 0 ] ];
      return { top: t, right: r, bottom: b, left: l };
    }

    /**
     * What the class and style say
     * @param {String} classValue
     * @param {String} styleValue
     * @param {Object} ctx - see context()
     * @returns {Object} { classes: { <breakpoint>: { padding: { top... }, margin: {...} } }, style: { padding: { top... }, margin: {...} } }
     */
    static state( classValue, styleValue, ctx ) {
      ctx = ctx || SpacingEditor.context();
      let classes = {};
      ctx.breakpoints.forEach( bp => { classes[ bp ] = { padding: emptySides(), margin: emptySides() }; } );
      let parsed = CssClassEditor.parse( classValue ).map( c => SpacingEditor.parseClass( c, ctx ) ).filter( p => p );
      // the general class first, then the axes, then the sides
      let level = p => p.side === "all" ? 0 : ( p.side === "x" || p.side === "y" ? 1 : 2 );
      parsed.sort( ( a, b ) => level( a ) - level( b ) ).forEach( p => {
        let sides = p.side === "all" ? SIDES : ( p.side === "x" ? [ "left", "right" ] : ( p.side === "y" ? [ "top", "bottom" ] : [ p.side ] ) );
        sides.forEach( side => { classes[ p.breakpoint ][ p.property ][ side ] = p.value; } );
      } );

      let style = { padding: emptySides(), margin: emptySides() };
      InlineStyleEditor.parse( styleValue ).forEach( d => {
        let property = d.property.trim().toLowerCase();
        let value = d.value.trim();
        PROPERTIES.forEach( name => {
          if ( property === name ) {
            let sides = SpacingEditor.splitShorthand( value );
            if ( sides ) {
              SIDES.forEach( side => { style[ name ][ side ] = sides[ side ]; } );
            }
          } else if ( SIDES.some( side => property === name + "-" + side ) && value ) {
            style[ name ][ property.slice( name.length + 1 ) ] = value;
          }
        } );
      } );
      return { classes: classes, style: style };
    }

    /**
     * What applies to a side at a breakpoint: the inline style, its own class or one inherited from a narrower breakpoint
     * @returns {Object} { value, source: "style"|"own"|"inherited"|null, from (breakpoint) }
     */
    static effective( state, breakpoint, property, side, ctx ) {
      if ( state.style[ property ][ side ] !== null ) {
        return { value: state.style[ property ][ side ], source: "style", from: null };
      }
      let index = ctx.breakpoints.indexOf( breakpoint );
      for ( let i = index; i >= 0; i-- ) {
        let bp = ctx.breakpoints[ i ];
        let value = state.classes[ bp ][ property ][ side ];
        if ( value !== null ) {
          return { value: value, source: i === index ? "own" : "inherited", from: bp };
        }
      }
      return { value: null, source: null, from: null };
    }

    /**
     * True when the value is a step of the property (a class), false for a custom value (a style)
     */
    static isStep( value, property, ctx ) {
      return ctx.tokens[ property ].indexOf( value ) >= 0;
    }

    /**
     * True when the browser takes the value for the property (always true without CSS.supports())
     */
    static isCustomValue( value, property ) {
      return !( root.CSS && root.CSS.supports ) || root.CSS.supports( property + "-top", value );
    }

    // The fewest classes for the four sides: [ [ side ("all"|"x"|"y"|"top"...), value ] ]
    static compress( sides ) {
      let { top: t, right: r, bottom: b, left: l } = sides;
      if ( t !== null && t === r && t === b && t === l ) {
        return [ [ "all", t ] ];
      }
      let result = [];
      if ( t !== null && t === b ) {
        result.push( [ "y", t ] );
      } else {
        [ [ "top", t ], [ "bottom", b ] ].forEach( s => s[ 1 ] !== null && result.push( s ) );
      }
      if ( l !== null && l === r ) {
        result.push( [ "x", l ] );
      } else {
        [ [ "right", r ], [ "left", l ] ].forEach( s => s[ 1 ] !== null && result.push( s ) );
      }
      return result;
    }

    // The declarations for the four sides: the shorthand when all of them have a value, else the longhands
    static styleDeclarations( property, sides ) {
      let { top: t, right: r, bottom: b, left: l } = sides;
      if ( [ t, r, b, l ].every( v => v !== null ) ) {
        let values = [ t, r, b, l ];
        if ( r === l ) {
          values.pop();
          if ( t === b ) {
            values.pop();
            if ( t === r ) {
              values.pop();
            }
          }
        }
        return [ { property: property, value: values.join( " " ) } ];
      }
      return SIDES.filter( side => sides[ side ] !== null ).map( side => ( { property: property + "-" + side, value: sides[ side ] } ) );
    }

    static className( property, side, breakpoint, value, ctx ) {
      let config = ctx.config;
      return config.properties[ property ] + ( side === "all" ? "" : config.sides[ side ] ) + "-" + ( breakpoint === "xs" ? "" : breakpoint + "-" ) + value;
    }

    /**
     * Applies a change: { breakpoint, property, sides: [ "top"... ], value: a step, a custom value or null (removed) }.
     * A step is written as a class of the breakpoint (the side's inline declaration is removed for xs), a custom value
     * into the style (xs only; the side's class of xs is removed). Only the classes of the changed property
     * and breakpoint (and the declarations of the changed property) are written again, at the end;
     * unchanged values are returned as they were given (the same strings).
     * @param {String} classValue
     * @param {String} styleValue
     * @param {Object} change
     * @param {Object} ctx - see context()
     * @returns {Object} { class, style }
     */
    static apply( classValue, styleValue, change, ctx ) {
      ctx = ctx || SpacingEditor.context();
      let { breakpoint, property, sides, value } = change;
      value = value === null || value === undefined ? null : String( value ).trim() || null;
      let state = SpacingEditor.state( classValue, styleValue, ctx );
      let own = Object.assign( {}, state.classes[ breakpoint ][ property ] );
      let style = Object.assign( {}, state.style[ property ] );
      let step = value !== null && SpacingEditor.isStep( value, property, ctx );
      if ( value !== null && !step && breakpoint !== "xs" ) {
        return { class: classValue, style: styleValue }; // an inline style isn't responsive
      }
      sides.forEach( side => {
        own[ side ] = step ? value : null;
        if ( breakpoint === "xs" ) {
          style[ side ] = value !== null && !step ? value : null;
        }
      } );

      let result = { class: classValue, style: styleValue };
      if ( SIDES.some( side => own[ side ] !== state.classes[ breakpoint ][ property ][ side ] ) ) {
        let kept = CssClassEditor.parse( classValue ).filter( c => {
          let p = SpacingEditor.parseClass( c, ctx );
          return !p || p.property !== property || p.breakpoint !== breakpoint;
        } );
        SpacingEditor.compress( own ).forEach( ( [ side, v ] ) => kept.push( SpacingEditor.className( property, side, breakpoint, v, ctx ) ) );
        result.class = kept.join( " " );
      }
      if ( SIDES.some( side => style[ side ] !== state.style[ property ][ side ] ) ) {
        let names = [ property ].concat( SIDES.map( side => property + "-" + side ) );
        let declarations = InlineStyleEditor.parse( styleValue ).filter( d => names.indexOf( d.property.trim().toLowerCase() ) < 0 );
        result.style = InlineStyleEditor.serialize( declarations.concat( SpacingEditor.styleDeclarations( property, style ) ) );
      }
      return result;
    }

    // UI strings (rendered in the template), with English fallbacks
    static texts() {
      return Object.assign( {
        allWidths: "All widths",
        fromWidth: "from %s px",
        inherited: "Inherited from %s",
        inline: "A custom value (an inline style) applies at all widths",
        none: "None",
        invalid: "Not a valid value",
      }, root.spacingEditorTexts || {} );
    }

    constructor( container, template, classEditor, styleEditor ) {
      super( template, classEditor, styleEditor, SpacingEditor.context() );
      this.ctx = this.context;
      this.texts = SpacingEditor.texts();
      if ( this.ctx.breakpoints.indexOf( SpacingEditor.breakpoint ) < 0 ) {
        SpacingEditor.breakpoint = "xs";
      }
      let fields = this.fields;

      // breakpoints: the remembered one is kept for the next block
      this.breakpointGroup = fields.querySelector( ".js--breakpoints" );
      let widths = ( root.mdBlockEditorConfig && root.mdBlockEditorConfig.breakpoints ) || {};
      this.breakpointButtons = this.ctx.breakpoints.map( bp => {
        let btn = root.document.createElement( "button" );
        btn.type = "button";
        btn.className = "btn btn-outline-secondary";
        btn.dataset.breakpoint = bp;
        btn.textContent = bp === "xs" ? this.texts.allWidths : bp;
        btn.title = bp === "xs" ? this.texts.allWidths : this.texts.fromWidth.replace( "%s", widths[ bp ] || "?" );
        btn.addEventListener( "click", () => {
          SpacingEditor.breakpoint = bp;
          this.render();
        } );
        this.breakpointGroup.appendChild( btn );
        return btn;
      } );

      this.inputs = [];
      fields.querySelectorAll( "input[data-property][data-side]" ).forEach( input => {
        let property = input.dataset.property;
        let side = input.dataset.side;
        this.inputs.push( input );
        input.addEventListener( "focus", () => this.openMenu( input ) );
        input.addEventListener( "blur", () => this.closeMenu() );
        input.addEventListener( "change", () => this.commit( input ) );
        input.addEventListener( "keydown", e => {
          if ( e.key === "Enter" ) {
            this.commit( input );
          } else if ( e.key === "Escape" && this.menu && !this.menu.hidden ) {
            e.preventDefault(); // closes the menu only, not the fullscreen
            e.stopPropagation();
            this.closeMenu();
          } else if ( e.key === "ArrowUp" || e.key === "ArrowDown" ) {
            // the next or previous step (n5 ... n1 0 1 ... 5 auto); an empty field goes up to 0, down to n1
            e.preventDefault();
            let tokens = this.ctx.tokens[ property ];
            let up = e.key === "ArrowUp";
            let i = tokens.indexOf( input.value.trim() );
            let zero = tokens.indexOf( "0" );
            if ( i < 0 ) {
              i = up ? zero : zero - 1;
            } else {
              i += up ? 1 : -1;
            }
            if ( i < 0 && property === "padding" ) {
              input.value = ""; // under 0: none
            } else {
              input.value = tokens[ Math.max( 0, Math.min( tokens.length - 1, i ) ) ];
            }
            this.commit( input );
          }
        } );
        input.setAttribute( "aria-label", ( fields.querySelector( ".js--" + property + "-label" ) || {} ).textContent + " " + side );
      } );
      this.locks = {};
      fields.querySelectorAll( ".js--lock" ).forEach( btn => {
        let property = btn.dataset.property;
        this.locks[ property ] = btn;
        btn.addEventListener( "click", () => {
          SpacingEditor.locked[ property ] = !SpacingEditor.locked[ property ];
          this.render();
          this.highlight();
        } );
      } );

      // the hovered or focused field (or box) is highlighted in the block view
      this.hovered = null;
      this.focused = null;
      this.highlighted = null;
      this.element.addEventListener( "mouseover", e => {
        let input = e.target.closest( ".spacing-editor__input" );
        let box = e.target.closest( ".spacing-editor__box" );
        if ( input ) {
          this.hovered = { property: input.dataset.property, side: input.dataset.side };
        } else if ( box ) {
          this.hovered = { property: box.classList.contains( "spacing-editor__box--padding" ) ? "padding" : "margin", side: null };
        } else {
          this.hovered = null;
        }
        this.highlight();
      } );
      this.element.addEventListener( "mouseleave", () => {
        this.hovered = null;
        this.highlight();
      } );
      this.inputs.forEach( input => {
        input.addEventListener( "focus", () => {
          this.focused = { property: input.dataset.property, side: input.dataset.side };
          this.highlight();
        } );
        input.addEventListener( "blur", () => {
          this.focused = null;
          this.highlight();
        } );
      } );

      // a menu of the steps under the focused field
      this.menu = fields.querySelector( ".js--menu" );
      this.menu.hidden = true;
      this.menu.addEventListener( "mousedown", e => e.preventDefault() ); // the field keeps the focus

      this.mount( container );
    }

    render() {
      let state = this.current();
      let bp = SpacingEditor.breakpoint;
      this.breakpointButtons.forEach( btn => {
        let b = btn.dataset.breakpoint;
        InspectorPanel.press( btn, b === bp );
        // a breakpoint with values of its own is marked
        let has = PROPERTIES.some( p => SIDES.some( s => state.classes[ b ][ p ][ s ] !== null ) ) ||
          ( b === "xs" && PROPERTIES.some( p => SIDES.some( s => state.style[ p ][ s ] !== null ) ) );
        btn.classList.toggle( "spacing-editor__bp--set", has );
      } );
      this.inputs.forEach( input => {
        let property = input.dataset.property;
        let side = input.dataset.side;
        let effective = SpacingEditor.effective( state, bp, property, side, this.ctx );
        let own = bp === "xs" && effective.source === "style" ? effective.value : state.classes[ bp ][ property ][ side ];
        let disabled = bp !== "xs" && effective.source === "style";
        if ( root.document.activeElement !== input || disabled ) {
          input.value = own === null ? ( disabled ? effective.value : "" ) : own;
        }
        input.disabled = disabled;
        input.placeholder = effective.source === "inherited" ? effective.value : "–";
        input.classList.toggle( "spacing-editor__input--custom", effective.source === "style" );
        input.classList.remove( "is-invalid" );
        let title = this.sizeOf( own === null ? effective.value : own );
        if ( disabled ) {
          title = this.texts.inline;
        } else if ( own === null && effective.source === "inherited" ) {
          title = this.texts.inherited.replace( "%s", effective.from === "xs" ? this.texts.allWidths : effective.from ) + ( title ? ": " + title : "" );
        }
        input.title = title;
      } );
      Object.keys( this.locks ).forEach( property => {
        InspectorPanel.press( this.locks[ property ], SpacingEditor.locked[ property ] );
      } );
    }

    /**
     * Tells the block view which part of the block to highlight: the hovered field (or box), else the focused one;
     * a locked property (all sides at once) is highlighted on all sides
     */
    highlight() {
      let h = this.hovered || this.focused;
      let detail = h ? { property: h.property, side: SpacingEditor.locked[ h.property ] ? null : h.side } : null;
      if ( JSON.stringify( detail ) === JSON.stringify( this.highlighted ) ) {
        return;
      }
      this.highlighted = detail;
      this.element.dispatchEvent( new root.CustomEvent( "mdinspector:highlight", { bubbles: true, detail: detail } ) );
    }

    // "3 = 1rem"; a custom value as it is
    sizeOf( value ) {
      if ( value === null || value === undefined ) {
        return "";
      }
      let step = value.replace( new RegExp( "^" + escape( this.ctx.config.negative || "-" ) ), "" );
      let size = this.ctx.spacers[ step ];
      if ( size === undefined || value === "auto" ) {
        return value;
      }
      return value + " = " + ( step !== value ? "-" : "" ) + size;
    }

    commit( input ) {
      let property = input.dataset.property;
      let value = input.value.trim();
      let bp = SpacingEditor.breakpoint;
      if ( value && !SpacingEditor.isStep( value, property, this.ctx ) && ( bp !== "xs" || !SpacingEditor.isCustomValue( value, property ) ) ) {
        input.classList.add( "is-invalid" );
        input.title = this.texts.invalid;
        return;
      }
      let sides = [ input.dataset.side ];
      if ( SpacingEditor.locked[ property ] ) {
        // all sides; above xs not those with an inline style (it wins over classes, their fields are disabled)
        let style = this.current().style[ property ];
        sides = SIDES.filter( side => bp === "xs" || style[ side ] === null );
      }
      this.change( { breakpoint: bp, property: property, sides: sides, value: value || null } );
      this.closeMenu();
    }

    openMenu( input ) {
      let property = input.dataset.property;
      this.menu.innerHTML = "";
      [ "" ].concat( this.ctx.tokens[ property ] ).forEach( token => {
        let btn = root.document.createElement( "button" );
        btn.type = "button";
        btn.tabIndex = -1;
        btn.className = "spacing-editor__step" + ( token === input.value.trim() ? " active" : "" );
        btn.textContent = token || "–";
        btn.title = token ? this.sizeOf( token ) : this.texts.none;
        btn.addEventListener( "click", () => {
          input.value = token;
          this.commit( input );
          input.blur();
        } );
        this.menu.appendChild( btn );
      } );
      // under the field, inside the panel
      let box = this.element.getBoundingClientRect();
      let r = input.getBoundingClientRect();
      this.menu.hidden = false;
      this.menu.style.top = ( r.bottom - box.top + 2 ) + "px";
      this.menu.style.left = Math.max( 0, Math.min( r.left - box.left, box.width - this.menu.offsetWidth ) ) + "px";
    }

    closeMenu() {
      if ( this.menu ) {
        this.menu.hidden = true;
      }
    }
  }

  SpacingEditor.breakpoint = "xs"; // the breakpoint shown, kept for the next block
  SpacingEditor.locked = { padding: true, margin: true }; // all sides at once; on by default, kept for the next block

  if ( typeof module !== "undefined" && module.exports ) {
    module.exports = SpacingEditor;
  } else {
    root.UTILS = root.UTILS || { };
    root.UTILS.SpacingEditor = SpacingEditor;
  }

} )( typeof window !== "undefined" ? window : this );
