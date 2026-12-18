/**
 * Converting a block to another type: a paragraph, a heading (levels 1-6), a quote, a bulleted or numbered list,
 * a code block. Used by the block view (md_block_editor.js): the block's menu ("Convert to") and its inspector.
 *
 * Only text blocks are converted. The text is taken as paragraphs of lines:
 *
 * - a paragraph is one paragraph; a heading one line (without "#"s and attributes);
 * - a quote is its content without ">", when that's only paragraphs (else it can only be unquoted to its content);
 * - a list (without nested lists) has one paragraph per item.
 *
 * A target writes them its way: paragraphs as blocks, a heading of one line, a quote of the paragraphs, a list
 * of an item per paragraph (a paragraph to a list: an item per line), a code block of the paragraph's source.
 * A line starting with something making another block (#, >, -, 1., |, ```...) is escaped by a backslash;
 * the result is checked by the tokenizer, a conversion making another type of block isn't offered ("invalid").
 * Bulleted ↔ numbered changes the markers only (nested lists included). A heading changing its level keeps its attributes.
 *
 * Nothing is lost by a conversion: a conversion that would lose something isn't offered (disabled, with the reason):
 *
 * - "oneLine": a heading is one line (a paragraph of more lines, more paragraphs, more items);
 * - "attributes": the id and classes of a heading ({#intro .lead}) can't be kept;
 * - "complex": a quote or a list with other blocks inside (nested lists, headings...);
 * - "invalid": the result wouldn't be the target type (checked by the tokenizer).
 *
 * Usage:
 *
 *   let targets = UTILS.MDBlockConvert.targets( block, tokenizerOptions );
 *   // [ { target: "paragraph", current: true }, { target: "heading", level: 1, raw: "# Text" },
 *   //   { target: "list", ordered: false, raw: "- Text" }, { target: "heading", level: 2, disabled: "oneLine" }, ... ]
 *
 * Wrapping a block into a container (a [div]): canWrap(), wrap(); any block but a Custom CSS block (<style>,
 * it's the page's, not the block's) and link definitions (they belong to the whole text).
 *
 *   UTILS.MDBlockConvert.wrap( block, "div" ); // "[div]\n## Title\n[/div]"
 *
 * Dependencies: md_block_tokenizer.js (checking the results)
 */
( function( root ) {

  let MDBlockTokenizer = ( typeof module !== "undefined" && module.exports ) ? require( "./md_block_tokenizer.js" ) : root.UTILS.MDBlockTokenizer;

  let MARKER = /^( {0,3})([-*+]|\d{1,9}[.)])([ \t]+|$)/;
  // a line starting another block than a paragraph, escaped by a backslash; a line starting by "[" (a shortcode or a link?)
  // or "<" (a block of HTML or an inline tag?) isn't escaped, the result is checked by the tokenizer (see checked())
  let BLOCK_START = /^ {0,3}(#{1,6}(?:[ \t]|$)|>|[-*+](?:[ \t]|$)|\d{1,9}[.)](?:[ \t]|$)|\||`{3,}|~{3,}|(?:[-*_][ \t]*){3,}$|=+[ \t]*$)/;

  let MDBlockConvert = {

    // The types a block can be converted from
    supports( block ) {
      return !!block && [ "paragraph", "heading", "quote", "list" ].indexOf( block.type ) >= 0;
    },

    /**
     * A line as a paragraph's line: a line making another block is escaped by a backslash
     *   "# 1" -> "\# 1", "1. Intro" -> "1\. Intro", "- dash" -> "\- dash"
     * @param {String} line
     * @returns {String}
     */
    escapeLine( line ) {
      let m = line.match( BLOCK_START );
      if ( !m ) {
        return line;
      }
      let indent = line.match( /^ */ )[ 0 ];
      let rest = line.slice( indent.length );
      let ordered = rest.match( /^(\d{1,9})([.)])/ );
      if ( ordered ) {
        return indent + ordered[ 1 ] + "\\" + rest.slice( ordered[ 1 ].length );
      }
      return indent + "\\" + rest;
    },

    /**
     * The text of a block as paragraphs of lines
     * @param {Object} block
     * @param {Object} options - the tokenizer's options
     * @returns {Object} { paragraphs: [ [ line, ... ], ... ], complex: Boolean, content (a quote's content), attributes: Boolean }
     */
    text( block, options ) {
      let raw = MDBlockTokenizer.blockRaw( block ).replace( /\r/g, "" );
      let lines = raw.split( "\n" );
      if ( block.type === "paragraph" ) {
        return { paragraphs: [ lines ], complex: false };
      }
      if ( block.type === "heading" ) {
        let attrs = MDBlockTokenizer.headingAttrs( raw );
        let text;
        if ( lines.length === 2 && /^ {0,3}(=+|-+)[ \t]*$/.test( lines[ 1 ] ) ) {
          text = lines[ 0 ];
        } else {
          text = lines[ 0 ].replace( /^ {0,3}#{1,6}[ \t]*/, "" );
        }
        // the attributes and the closing "#"s
        text = text.replace( /[ \t]*\{[^{}]*\}[ \t]*$/, "" ).replace( /[ \t]+#+[ \t]*$/, "" ).replace( /^#+[ \t]*$/, "" ).trim();
        return { paragraphs: [ [ text ] ], complex: false, attributes: !!( attrs.id || attrs.classes.length ) };
      }
      if ( block.type === "quote" ) {
        let content = lines.map( line => line.replace( /^ {0,3}> ?/, "" ) ).join( "\n" );
        let doc = MDBlockTokenizer.tokenize( content, options );
        let simple = doc.blocks.length && doc.blocks.every( b => b.type === "paragraph" ) && !doc.leading.trim() && !doc.trailing.trim();
        return {
          paragraphs: simple ? doc.blocks.map( b => b.raw.split( "\n" ) ) : null,
          complex: !simple,
          content: content,
        };
      }
      if ( block.type === "list" ) {
        let items = [];
        let complex = false;
        lines.forEach( line => {
          let m = line.match( MARKER );
          if ( m && m[ 1 ].length < 2 ) {
            items.push( [ line.slice( m[ 0 ].length ) ] );
          } else if ( !line.trim() ) {
            if ( items.length ) {
              items[ items.length - 1 ].blank = true; // a loose list: each item's text is a paragraph anyway
            }
          } else if ( items.length && !items[ items.length - 1 ].blank && !MARKER.test( line.trim() ) && !BLOCK_START.test( line.trim() ) ) {
            items[ items.length - 1 ].push( line.trim() ); // a continuation of the item's text
          } else {
            complex = true; // a nested list, another block in an item
          }
        } );
        return { paragraphs: complex ? null : items.map( item => item.slice() ), complex: complex };
      }
      return { paragraphs: null, complex: true };
    },

    // Paragraphs as the source of paragraph blocks
    paragraphsRaw( paragraphs ) {
      return paragraphs.map( lines => lines.map( line => MDBlockConvert.escapeLine( line ) ).join( "\n" ) ).join( "\n\n" );
    },

    /**
     * Converts a block; null when it's the block's own type
     * @param {Object} block
     * @param {Object} target - { target: "paragraph"|"heading"|"quote"|"list"|"code", level (a heading), ordered (a list) }
     * @param {Object} options - the tokenizer's options
     * @returns {Object|null} { raw } or { disabled: reason }
     */
    convert( block, target, options ) {
      let raw = MDBlockTokenizer.blockRaw( block );
      let type = target.target;
      if ( type === block.type && ( type === "paragraph" || type === "quote" ||
          ( type === "heading" && target.level === block.level ) || ( type === "list" && !!target.ordered === !!block.ordered ) ) ) {
        return null;
      }
      if ( type === "heading" && block.type === "heading" ) {
        return MDBlockConvert.checked( MDBlockTokenizer.setHeadingLevel( raw, target.level ), target, options );
      }
      if ( type === "list" && block.type === "list" ) {
        return MDBlockConvert.checked( MDBlockConvert.relist( raw, !!target.ordered ), target, options );
      }
      if ( type === "code" ) {
        if ( block.type !== "paragraph" ) {
          return { disabled: "invalid" };
        }
        let longest = Math.max( 2, ...( raw.match( /`+/g ) || [] ).map( s => s.length ) );
        let fence = "`".repeat( longest + 1 );
        return MDBlockConvert.checked( fence + "\n" + raw + "\n" + fence, target, options );
      }

      let text = MDBlockConvert.text( block, options );
      if ( text.attributes ) {
        return { disabled: "attributes" };
      }
      if ( text.complex ) {
        // a quote is unquoted to its content, whatever blocks it has
        if ( block.type === "quote" && type === "paragraph" ) {
          return { raw: text.content };
        }
        return { disabled: "complex" };
      }
      let paragraphs = text.paragraphs;
      // a paragraph to a list: an item per line
      if ( type === "list" && block.type === "paragraph" ) {
        paragraphs = paragraphs[ 0 ].map( line => [ line ] );
      }
      let result;
      if ( type === "paragraph" ) {
        result = MDBlockConvert.paragraphsRaw( paragraphs );
      } else if ( type === "heading" ) {
        if ( paragraphs.length !== 1 || paragraphs[ 0 ].length !== 1 || !paragraphs[ 0 ][ 0 ].trim() ) {
          return { disabled: "oneLine" };
        }
        // a "#" at the end would be taken as the closing sequence
        result = "#".repeat( target.level ) + " " + paragraphs[ 0 ][ 0 ].trim().replace( /#$/, "\\#" );
      } else if ( type === "quote" ) {
        result = MDBlockConvert.paragraphsRaw( paragraphs ).split( "\n" ).map( line => line ? "> " + line : ">" ).join( "\n" );
      } else if ( type === "list" ) {
        result = paragraphs.map( ( lines, i ) => {
          let marker = target.ordered ? ( i + 1 ) + ". " : "- ";
          let indent = " ".repeat( marker.length );
          return lines.map( ( line, j ) => j === 0 ? marker + MDBlockConvert.escapeLine( line.trim() ) : indent + line.trim() ).join( "\n" );
        } ).join( "\n" );
      } else {
        return { disabled: "invalid" };
      }
      return MDBlockConvert.checked( result, target, options );
    },

    /**
     * A list with the other kind of markers; an item's other lines (continuations, nested lists) are indented
     * so they stay in the item when the marker gets wider (1. -> 10.)
     * @param {String} raw
     * @param {Boolean} ordered
     * @returns {String}
     */
    relist( raw, ordered ) {
      let number = 0;
      let shift = 0;
      return raw.split( "\n" ).map( line => {
        let m = line.match( MARKER );
        if ( m && m[ 1 ].length < 2 ) {
          let width = m[ 0 ].length;
          let marker = ordered ? ( ++number ) + "." : "-";
          let spaces = Math.max( 1, width - m[ 1 ].length - marker.length );
          shift = m[ 1 ].length + marker.length + spaces - width;
          return m[ 1 ] + marker + " ".repeat( spaces ) + line.slice( width );
        }
        return shift > 0 && line.trim() ? " ".repeat( shift ) + line : line;
      } ).join( "\n" );
    },

    /**
     * The result, when the tokenizer takes it for the target type (paragraphs: only paragraphs)
     * @returns {Object} { raw } or { disabled: "invalid" }
     */
    checked( raw, target, options ) {
      let blocks = MDBlockTokenizer.tokenize( raw, options ).blocks;
      let ok;
      if ( target.target === "paragraph" ) {
        ok = blocks.length > 0 && blocks.every( b => b.type === "paragraph" );
      } else {
        let b = blocks[ 0 ];
        ok = blocks.length === 1 && b.type === target.target &&
          ( target.target !== "heading" || b.level === target.level ) &&
          ( target.target !== "list" || !!b.ordered === !!target.ordered );
      }
      return ok ? { raw: raw } : { disabled: "invalid" };
    },

    /**
     * True when the block can be wrapped into the container (a block shortcode with blocks as its content)
     * @param {Object} block
     * @param {String} name - e.g. "div"
     * @param {Object} options - the tokenizer's options
     * @returns {Boolean}
     */
    canWrap( block, name, options ) {
      options = options || {};
      let shortcodes = options.blockShortcodes || MDBlockTokenizer.defaultBlockShortcodes;
      let containers = options.containers || MDBlockTokenizer.defaultContainers;
      if ( !block || shortcodes.indexOf( name ) < 0 || !( containers[ name ] && containers[ name ].content ) ) {
        return false;
      }
      return !( block.type === "html" && block.tag === "style" ) && block.type !== "definitions";
    },

    /**
     * The block wrapped into the container
     * @param {Object} block
     * @param {String} name - e.g. "div"
     * @returns {String}
     */
    wrap( block, name ) {
      return "[" + name + "]\n" + MDBlockTokenizer.blockRaw( block ) + "\n[/" + name + "]";
    },

    // The targets offered, in this order
    allTargets() {
      return [ { target: "paragraph" } ]
        .concat( [ 1, 2, 3, 4, 5, 6 ].map( level => ( { target: "heading", level: level } ) ) )
        .concat( [ { target: "quote" }, { target: "list", ordered: false }, { target: "list", ordered: true }, { target: "code" } ] );
    },

    /**
     * The targets of a block: the block's own type (current), the possible ones (raw) and the impossible ones (disabled)
     * @param {Object} block
     * @param {Object} options - the tokenizer's options
     * @param {Function} allowed - optional, allowed( type ): types not offered (MD_BLOCK_EDITOR_CONFIG["blocks"]) are left out,
     *   but for the block's own type (a heading's other levels, the other kind of a list)
     * @returns {Array} [ { target, level, ordered, current, raw, disabled } ]; empty for a block that isn't converted
     */
    targets( block, options, allowed ) {
      if ( !MDBlockConvert.supports( block ) ) {
        return [];
      }
      return MDBlockConvert.allTargets()
        .filter( target => !allowed || target.target === block.type || allowed( target.target ) )
        .map( target => {
          let result = MDBlockConvert.convert( block, target, options );
          return Object.assign( target, result === null ? { current: true } : result );
        } );
    },
  };

  if ( typeof module !== "undefined" && module.exports ) {
    module.exports = MDBlockConvert;
  } else {
    root.UTILS = root.UTILS || { };
    root.UTILS.MDBlockConvert = MDBlockConvert;
  }

} )( typeof window !== "undefined" ? window : this );
