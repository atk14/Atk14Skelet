var assert = require( "assert" );
var ColorEditor = require( "../../public/admin/scripts/utils/color_editor.js" );

var THEME = [ { name: "primary", value: "#007bff" }, { name: "dark", value: "#343a40" }, { name: "brand", value: "#e30613" } ];

function palettes() {
  return ColorEditor.palettes( Object.assign( ColorEditor.config(), { theme: THEME } ) );
}

module.exports = {

  test_palettes() {
    var p = palettes();
    assert.deepEqual( p.background.map( c => c.name ), [ "white", "black", "primary", "dark", "brand" ] );
    assert.deepEqual( p.text.map( c => c.name ), [ "white", "black", "primary", "dark", "brand" ] );
    assert.deepEqual( p.background[ 2 ], { name: "primary", value: "#007bff", class: "bg-primary" } );
    assert.equal( p.text[ 4 ].class, "text-brand" ); // a color added to $theme-colors
    // black has no class in Bootstrap 4
    assert.equal( p.background[ 1 ].class, null );
    // a theme color of the same name as an extra one is offered once
    var q = ColorEditor.palettes( Object.assign( ColorEditor.config(), { theme: [ { name: "white", value: "#fefefe" } ] } ) );
    assert.deepEqual( q.background.map( c => c.name ), [ "white", "black" ] );
    assert.equal( q.background[ 0 ].value, "#fff" );
    // false: not offered
    var n = ColorEditor.palettes( { classes: { background: "bg-{name}", text: "text-{name}" }, extra: [ { name: "transparent", value: "transparent", background: "bg-transparent", text: false } ], theme: [] } );
    assert.deepEqual( [ n.background.length, n.text.length ], [ 1, 0 ] );
    // other classes (Bootstrap 5)
    var r = ColorEditor.palettes( { classes: { background: "bg-{name}", text: "text-{name}" }, extra: [ { name: "black", value: "#000", background: "bg-black", text: "text-black" } ], theme: [] } );
    assert.equal( r.text[ 0 ].class, "text-black" );
  },

  test_colors() {
    // by name: a value only, or with classes
    assert.deepEqual( ColorEditor.colors( { cream: "#f5ecd7", "brand-light": { value: "#fde8ea", background: "bg-brand-light", text: false } } ), [
      { name: "cream", value: "#f5ecd7", background: null, text: null, border: null },
      { name: "brand-light", value: "#fde8ea", background: "bg-brand-light", text: false, border: null },
    ] );
    // an empty PHP array, nothing, incomplete colors
    assert.deepEqual( ColorEditor.colors( [] ), [] );
    assert.deepEqual( ColorEditor.colors( null ), [] );
    assert.deepEqual( ColorEditor.colors( { cream: "", " ": "#fff" } ), [] );
    // offered after the theme colors; a name already offered is skipped
    var p = ColorEditor.palettes( Object.assign( ColorEditor.config(), { theme: THEME, colors: ColorEditor.colors( { cream: "#f5ecd7", "brand-light": { value: "#fde8ea", background: "bg-brand-light", text: false }, primary: "#123456" } ) } ) );
    assert.deepEqual( p.background.map( c => c.name ), [ "white", "black", "primary", "dark", "brand", "cream", "brand-light" ] );
    assert.deepEqual( p.text.map( c => c.name ), [ "white", "black", "primary", "dark", "brand", "cream" ] );
    assert.equal( p.background.find( c => c.name === "primary" ).value, "#007bff" );
    // written as an inline style or as the class; recognized back
    assert.deepEqual( ColorEditor.apply( "card", "", { background: { name: "cream" } }, p ), { class: "card", style: "background-color: #f5ecd7;" } );
    assert.deepEqual( ColorEditor.apply( "card", "", { background: { name: "brand-light" } }, p ), { class: "card bg-brand-light", style: "" } );
    assert.deepEqual( ColorEditor.state( "", "background-color: #F5ECD7", p ).background, { name: "cream" } );
    assert.deepEqual( ColorEditor.state( "bg-brand-light", "", p ).background, { name: "brand-light" } );
  },

  test_state() {
    var p = palettes();
    assert.deepEqual( ColorEditor.state( "", "", p ), { background: null, text: null } );
    assert.deepEqual( ColorEditor.state( "card bg-primary text-white", "", p ), { background: { name: "primary" }, text: { name: "white" } } );
    assert.deepEqual( ColorEditor.state( "", "background-color: #FAFAFA; color: rgb(10, 20, 30)", p ), { background: { custom: "#FAFAFA" }, text: { custom: "rgb(10, 20, 30)" } } );
    // a color of the palette without a class, written as a declaration
    assert.deepEqual( ColorEditor.state( "", "color: #000000", p ).text, { name: "black" } );
    assert.deepEqual( ColorEditor.state( "", "background-color: #000 !important", p ).background, { name: "black" } );
    // a class wins over a declaration
    assert.deepEqual( ColorEditor.state( "bg-dark", "background-color: red", p ).background, { name: "dark" } );
    // unknown classes and the background shorthand are not colors of the panel
    assert.deepEqual( ColorEditor.state( "bg-unknown", "background: red", p ), { background: null, text: null } );
  },

  test_apply() {
    var p = palettes();
    assert.deepEqual( ColorEditor.apply( "card", "", { background: { name: "primary" } }, p ), { class: "card bg-primary", style: "" } );
    // the other class of the property is replaced, the declaration removed
    assert.deepEqual( ColorEditor.apply( "card bg-primary p-3", "background-color: red; margin: 0;", { background: { name: "dark" } }, p ),
      { class: "card p-3 bg-dark", style: "margin: 0;" } );
    // a custom color: a declaration, the classes removed
    assert.deepEqual( ColorEditor.apply( "card bg-primary text-white", "margin: 0", { background: { custom: "#fafafa" } }, p ),
      { class: "card text-white", style: "margin: 0; background-color: #fafafa;" } );
    // a color without a class: a declaration with its value
    assert.deepEqual( ColorEditor.apply( "text-white", "", { text: { name: "black" } }, p ), { class: "", style: "color: #000;" } );
    // removed
    assert.deepEqual( ColorEditor.apply( "card text-dark", "color: red; background-color: blue", { text: null, background: null }, p ), { class: "card", style: "" } );
    // nothing to do: the values as they were
    assert.deepEqual( ColorEditor.apply( "card  bg-primary", "margin:0", { background: { name: "primary" } }, p ), { class: "card  bg-primary", style: "margin:0" } );
    assert.deepEqual( ColorEditor.apply( "card  p-3", "margin:0", { text: null }, p ), { class: "card  p-3", style: "margin:0" } );
    // a key not given is left as it is
    assert.deepEqual( ColorEditor.apply( "bg-primary text-white", "", { text: { name: "dark" } }, p ), { class: "bg-primary text-dark", style: "" } );
  },

  test_normalize() {
    assert.equal( ColorEditor.normalize( " #ABC " ), "#aabbcc" );
    assert.equal( ColorEditor.normalize( "#abcd" ), "#aabbccdd" );
    assert.equal( ColorEditor.normalize( "rgb( 1, 2, 3 ) !important" ), "rgb(1,2,3)" );
  },

  test_parse_color() {
    assert.deepEqual( ColorEditor.parseColor( "#fff" ), { r: 255, g: 255, b: 255, a: 1 } );
    assert.deepEqual( ColorEditor.parseColor( "#007BFF" ), { r: 0, g: 123, b: 255, a: 1 } );
    assert.deepEqual( ColorEditor.parseColor( "#00000080" ), { r: 0, g: 0, b: 0, a: 128 / 255 } );
    assert.deepEqual( ColorEditor.parseColor( "rgba(10, 20, 30, 0.5)" ), { r: 10, g: 20, b: 30, a: 0.5 } );
    assert.deepEqual( ColorEditor.parseColor( "rgb(10 20 30 / 50%)" ), { r: 10, g: 20, b: 30, a: 0.5 } );
    assert.deepEqual( ColorEditor.parseColor( "transparent" ), { r: 0, g: 0, b: 0, a: 0 } );
    assert.deepEqual( ColorEditor.parseColor( "#fff !important" ), { r: 255, g: 255, b: 255, a: 1 } );
    // other notations need the browser
    assert.strictEqual( ColorEditor.parseColor( "red" ), null );
    assert.strictEqual( ColorEditor.parseColor( "" ), null );
    assert.strictEqual( ColorEditor.parseColor( "rgb(1,2)" ), null );
  },

  test_contrast_ratio() {
    var c = ColorEditor.parseColor;
    assert.equal( ColorEditor.contrastRatio( c( "#000" ), c( "#fff" ) ).toFixed( 2 ), "21.00" );
    assert.equal( ColorEditor.contrastRatio( c( "#fff" ), c( "#fff" ) ), 1 );
    assert.equal( ColorEditor.contrastRatio( c( "#fff" ), c( "#007bff" ) ).toFixed( 2 ), "3.98" );
    assert.equal( ColorEditor.contrastRatio( c( "#007bff" ), c( "#fff" ) ).toFixed( 2 ), "3.98" ); // either order
  },

  test_contrast() {
    var p = palettes();
    var page = { background: "#fff", text: "#212529" };
    // no color: nothing to check
    assert.strictEqual( ColorEditor.contrast( { background: null, text: null }, p, page ), null );
    // both set
    var r = ColorEditor.contrast( { background: { name: "primary" }, text: { name: "white" } }, p, page );
    assert.equal( r.ratio.toFixed( 2 ), "3.98" );
    assert.deepEqual( r.assumed, [] );
    // the text color not set: the web's
    r = ColorEditor.contrast( { background: { name: "dark" }, text: null }, p, page );
    assert.ok( r.ratio < 1.5 );
    assert.deepEqual( r.assumed, [ "text" ] );
    // the background not set, a custom text color
    r = ColorEditor.contrast( { background: null, text: { custom: "#777" } }, p, page );
    assert.equal( r.ratio.toFixed( 2 ), "4.48" );
    assert.deepEqual( r.assumed, [ "background" ] );
    // a transparent background over the web's one
    r = ColorEditor.contrast( { background: { custom: "rgba(0,0,0,0)" }, text: { name: "white" } }, p, page );
    assert.equal( r.ratio, 1 );
    // a color class without a value (black is written as a declaration, has a value)
    r = ColorEditor.contrast( { background: { name: "black" }, text: { name: "white" } }, p, page );
    assert.equal( r.ratio.toFixed( 0 ), "21" );
    // an unknown color
    assert.strictEqual( ColorEditor.contrast( { background: { custom: "var(--x)" }, text: null }, p, page ), null );
  },
};
