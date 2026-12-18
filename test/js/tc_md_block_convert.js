var assert = require( "assert" );
var MDBlockTokenizer = require( "../../public/admin/scripts/utils/md_block_tokenizer.js" );
var MDBlockConvert = require( "../../public/admin/scripts/utils/md_block_convert.js" );

function block( raw ) {
  var blocks = MDBlockTokenizer.tokenize( raw ).blocks;
  assert.equal( blocks.length, 1, "one block: " + raw );
  return blocks[ 0 ];
}

function convert( raw, target ) {
  return MDBlockConvert.convert( block( raw ), target );
}

var P = { target: "paragraph" };
var H = level => ( { target: "heading", level: level } );
var Q = { target: "quote" };
var UL = { target: "list", ordered: false };
var OL = { target: "list", ordered: true };
var CODE = { target: "code" };

module.exports = {

  test_supports() {
    assert.ok( MDBlockConvert.supports( block( "Text" ) ) );
    assert.ok( MDBlockConvert.supports( block( "## Title" ) ) );
    assert.ok( MDBlockConvert.supports( block( "> Quote" ) ) );
    assert.ok( MDBlockConvert.supports( block( "- item" ) ) );
    assert.ok( !MDBlockConvert.supports( block( "```\ncode\n```" ) ) );
    assert.ok( !MDBlockConvert.supports( block( "| a | b |\n|---|---|" ) ) );
    assert.ok( !MDBlockConvert.supports( block( "---" ) ) );
    assert.deepEqual( MDBlockConvert.targets( block( "***" ) ), [] );
  },

  test_escape_line() {
    assert.equal( MDBlockConvert.escapeLine( "# 1" ), "\\# 1" );
    assert.equal( MDBlockConvert.escapeLine( "1. Intro" ), "1\\. Intro" );
    assert.equal( MDBlockConvert.escapeLine( "2) Intro" ), "2\\) Intro" );
    assert.equal( MDBlockConvert.escapeLine( "- dash" ), "\\- dash" );
    assert.equal( MDBlockConvert.escapeLine( "> no" ), "\\> no" );
    assert.equal( MDBlockConvert.escapeLine( "Text" ), "Text" );
    assert.equal( MDBlockConvert.escapeLine( "#hashtag" ), "#hashtag" ); // not a heading
    assert.equal( MDBlockConvert.escapeLine( "2024 was" ), "2024 was" );
    assert.equal( MDBlockConvert.escapeLine( "[link](/x) and more" ), "[link](/x) and more" );
  },

  test_paragraph() {
    assert.deepEqual( convert( "A *nice* title", H( 2 ) ), { raw: "## A *nice* title" } );
    assert.deepEqual( convert( "Line one\nline two", H( 2 ) ), { disabled: "oneLine" } );
    assert.deepEqual( convert( "Ends with #", H( 1 ) ), { raw: "# Ends with \\#" } );
    assert.deepEqual( convert( "Line one\nline two", Q ), { raw: "> Line one\n> line two" } );
    assert.deepEqual( convert( "One\nTwo\nThree", UL ), { raw: "- One\n- Two\n- Three" } );
    assert.deepEqual( convert( "One\nTwo", OL ), { raw: "1. One\n2. Two" } );
    assert.deepEqual( convert( "Use `x`", CODE ), { raw: "```\nUse `x`\n```" } );
    assert.deepEqual( convert( "A ``` fence", CODE ), { raw: "````\nA ``` fence\n````" } );
    assert.strictEqual( convert( "Text", P ), null ); // its own type
  },

  test_heading() {
    assert.deepEqual( convert( "## Title", P ), { raw: "Title" } );
    assert.deepEqual( convert( "## 1. Intro ##", P ), { raw: "1\\. Intro" } );
    assert.deepEqual( convert( "Title\n=====", H( 3 ) ), { raw: "### Title" } );
    assert.deepEqual( convert( "Title\n-----", P ), { raw: "Title" } );
    assert.deepEqual( convert( "## Title", Q ), { raw: "> Title" } );
    assert.deepEqual( convert( "## Title", UL ), { raw: "- Title" } );
    assert.strictEqual( convert( "## Title", H( 2 ) ), null );
    // the level keeps the attributes, other types would lose them
    assert.deepEqual( convert( "## Title {#intro .lead}", H( 4 ) ), { raw: "#### Title {#intro .lead}" } );
    assert.deepEqual( convert( "## Title {#intro .lead}", P ), { disabled: "attributes" } );
    // a heading isn't a code block
    assert.deepEqual( convert( "## Title", CODE ), { disabled: "invalid" } );
  },

  test_quote() {
    assert.deepEqual( convert( "> Quoted\n> text", P ), { raw: "Quoted\ntext" } );
    assert.deepEqual( convert( "> One\n>\n> Two", UL ), { raw: "- One\n- Two" } );
    assert.deepEqual( convert( "> Short", H( 2 ) ), { raw: "## Short" } );
    assert.deepEqual( convert( "> One\n>\n> Two", H( 2 ) ), { disabled: "oneLine" } );
    // other blocks inside: unquoted to them, nothing else
    assert.deepEqual( convert( "> ## Title\n>\n> - item", P ), { raw: "## Title\n\n- item" } );
    assert.deepEqual( convert( "> ## Title\n>\n> - item", UL ), { disabled: "complex" } );
  },

  test_list() {
    assert.deepEqual( convert( "- One\n- Two", P ), { raw: "One\n\nTwo" } );
    assert.deepEqual( convert( "- One\n- Two", Q ), { raw: "> One\n>\n> Two" } );
    assert.deepEqual( convert( "- One", H( 3 ) ), { raw: "### One" } );
    assert.deepEqual( convert( "- One\n- Two", H( 3 ) ), { disabled: "oneLine" } );
    // continuations of an item
    assert.deepEqual( convert( "- One\n  more\n- Two", P ), { raw: "One\nmore\n\nTwo" } );
    // an item that would be another block as a paragraph is escaped
    assert.deepEqual( convert( "- 1. not a list\n- # no", P ), { raw: "1\\. not a list\n\n\\# no" } );
    // nested lists: only the markers
    assert.deepEqual( convert( "- One\n  - Nested\n- Two", P ), { disabled: "complex" } );
    assert.deepEqual( convert( "- One\n  - Nested\n- Two", OL ), { raw: "1. One\n   - Nested\n2. Two" } );
    assert.deepEqual( convert( "1. One\n   - Nested\n2. Two", UL ), { raw: "-  One\n   - Nested\n-  Two" } );
    assert.deepEqual( convert( "* One\n* Two", OL ), { raw: "1. One\n2. Two" } );
    assert.strictEqual( convert( "- One", UL ), null );
  },

  test_targets() {
    var targets = MDBlockConvert.targets( block( "Line one\nline two" ) );
    assert.deepEqual( targets.map( t => t.target + ( t.level || "" ) + ( t.ordered ? "o" : "" ) ),
      [ "paragraph", "heading1", "heading2", "heading3", "heading4", "heading5", "heading6", "quote", "list", "listo", "code" ] );
    assert.ok( targets[ 0 ].current );
    assert.equal( targets[ 1 ].disabled, "oneLine" );
    assert.equal( targets[ 7 ].raw, "> Line one\n> line two" );
    // a paragraph making another block isn't converted to a list item
    var t = MDBlockConvert.targets( block( "## Title" ) );
    assert.ok( t[ 2 ].current );
    assert.equal( t[ 10 ].disabled, "invalid" );
  },

  test_targets_allowed() {
    var names = targets => targets.map( t => t.target + ( t.level || "" ) + ( t.ordered ? "o" : "" ) );
    var only = types => type => types.indexOf( type ) >= 0;
    // types not offered are left out
    assert.deepEqual( names( MDBlockConvert.targets( block( "Text" ), {}, only( [ "paragraph", "quote" ] ) ) ), [ "paragraph", "quote" ] );
    // but for the block's own type: a heading's levels, the other kind of a list
    assert.deepEqual( names( MDBlockConvert.targets( block( "## Title" ), {}, only( [ "paragraph" ] ) ) ),
      [ "paragraph", "heading1", "heading2", "heading3", "heading4", "heading5", "heading6" ] );
    assert.deepEqual( names( MDBlockConvert.targets( block( "- a\n- b" ), {}, only( [ "paragraph" ] ) ) ), [ "paragraph", "list", "listo" ] );
  },

  test_results_are_the_target_type() {
    var sources = [ "Text", "Two\nlines", "## Title", "Title\n===", "> Quote", "> A\n>\n> B", "- a\n- b", "1. a\n2. b", "- 3. x\n- # y" ];
    sources.forEach( raw => {
      MDBlockConvert.targets( block( raw ) ).filter( t => t.raw ).forEach( t => {
        var blocks = MDBlockTokenizer.tokenize( t.raw ).blocks;
        if ( t.target === "paragraph" ) {
          assert.ok( blocks.every( b => b.type === "paragraph" ), raw + " -> " + t.raw );
        } else {
          assert.equal( blocks.length, 1, raw + " -> " + t.raw );
          assert.equal( blocks[ 0 ].type, t.target, raw + " -> " + t.raw );
        }
      } );
    } );
  },

  test_wrap() {
    assert.equal( MDBlockConvert.wrap( block( "## Title" ), "div" ), "[div]\n## Title\n[/div]" );
    var wrapped = MDBlockTokenizer.tokenize( MDBlockConvert.wrap( block( "- a\n- b" ), "div" ) ).blocks;
    assert.equal( wrapped.length, 1 );
    assert.equal( wrapped[ 0 ].name, "div" );
    assert.equal( wrapped[ 0 ].container.children[ 0 ].doc.blocks[ 0 ].type, "list" );
    // a container, a [div] too
    assert.ok( MDBlockConvert.canWrap( block( "[div class=\"x\"]\nText\n[/div]" ), "div" ) );
    assert.ok( MDBlockConvert.canWrap( block( "[row]\n[col]A[/col]\n[/row]" ), "div" ) );
    assert.ok( MDBlockConvert.canWrap( block( "---" ), "div" ) );
    // not Custom CSS, link definitions
    assert.ok( !MDBlockConvert.canWrap( block( "<style>\np { color: red; }\n</style>" ), "div" ) );
    assert.ok( !MDBlockConvert.canWrap( block( "[a]: https://example.com" ), "div" ) );
    // not into a shortcode that isn't a container of blocks
    assert.ok( !MDBlockConvert.canWrap( block( "Text" ), "row" ) );
    assert.ok( !MDBlockConvert.canWrap( block( "Text" ), "div", { blockShortcodes: [ "row", "col" ] } ) );
  },
};
