var assert = require( "assert" );
var ColorEditor = require( "../../public/admin/scripts/utils/color_editor.js" );

var THEME = [ { name: "primary", value: "#007bff" }, { name: "dark", value: "#343a40" }, { name: "brand", value: "#e30613" } ];

function palettes() {
  return ColorEditor.palettes( Object.assign( ColorEditor.config(), { theme: THEME } ) );
}

module.exports = {

  test_palettes() {
    var p = palettes();
    assert.deepEqual( p.background.map( c => c.name ), [ "transparent", "white", "black", "primary", "dark", "brand" ] );
    // transparent is not offered for the text
    assert.deepEqual( p.text.map( c => c.name ), [ "white", "black", "primary", "dark", "brand" ] );
    assert.deepEqual( p.background[ 3 ], { name: "primary", value: "#007bff", class: "bg-primary" } );
    assert.equal( p.text[ 4 ].class, "text-brand" ); // a color added to $theme-colors
    // black has no class in Bootstrap 4
    assert.equal( p.background[ 2 ].class, null );
    // a theme color of the same name as an extra one is offered once
    var q = ColorEditor.palettes( Object.assign( ColorEditor.config(), { theme: [ { name: "white", value: "#fefefe" } ] } ) );
    assert.deepEqual( q.background.map( c => c.name ), [ "transparent", "white", "black" ] );
    assert.equal( q.background[ 1 ].value, "#fff" );
    // other classes (Bootstrap 5)
    var r = ColorEditor.palettes( { classes: { background: "bg-{name}", text: "text-{name}" }, extra: [ { name: "black", value: "#000", background: "bg-black", text: "text-black" } ], theme: [] } );
    assert.equal( r.text[ 0 ].class, "text-black" );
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
};
