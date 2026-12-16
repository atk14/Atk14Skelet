var assert = require( "assert" );
var BorderEditor = require( "../../public/admin/scripts/utils/border_editor.js" );

var THEME = [ { name: "primary", value: "#007bff" }, { name: "dark", value: "#343a40" } ];
var ALL = { top: true, right: true, bottom: true, left: true };
var NONE = { top: false, right: false, bottom: false, left: false };

function ctx( config ) {
  return BorderEditor.context( { theme: THEME, config: config ? Object.assign( BorderEditor.config(), config ) : undefined } );
}

module.exports = {

  test_context() {
    var c = ctx();
    assert.deepEqual( c.palettes.border.map( p => p.name + ":" + p.class ), [ "white:border-white", "black:null", "primary:border-primary", "dark:border-dark" ] );
    assert.deepEqual( Object.keys( c.palettes ), [ "border" ] );
  },

  test_state() {
    var c = ctx();
    assert.deepEqual( BorderEditor.state( "card", "", c ), { sides: NONE, color: null, width: null, radius: null, shadow: null } );
    assert.deepEqual( BorderEditor.state( "border border-primary rounded-lg shadow-sm", "border-width: 2px", c ),
      { sides: ALL, color: { name: "primary" }, width: "2px", radius: "lg", shadow: "sm" } );
    assert.deepEqual( BorderEditor.state( "border-top border-left", "", c ).sides, { top: true, right: false, bottom: false, left: true } );
    // subtracted sides
    assert.deepEqual( BorderEditor.state( "border border-bottom-0", "", c ).sides, { top: true, right: true, bottom: false, left: true } );
    assert.deepEqual( BorderEditor.state( "border border-0", "", c ).sides, NONE );
    // a color without a class, a custom one
    assert.deepEqual( BorderEditor.state( "border", "border-color: #000", c ).color, { name: "black" } );
    assert.deepEqual( BorderEditor.state( "border", "border-color: #abcdef", c ).color, { custom: "#abcdef" } );
    assert.deepEqual( BorderEditor.state( "border", "border-color: #abcdef !important; border-width: 2px !important", c ), { sides: ALL, color: { custom: "#abcdef" }, width: "2px", radius: null, shadow: null } );
    assert.deepEqual( BorderEditor.state( "border", "border-color: #000 !important", c ).color, { name: "black" } );
    // a width class (Bootstrap 5)
    var c5 = ctx( { widths: { 1: "border-1", 3: "border-3" } } );
    assert.equal( BorderEditor.state( "border border-3", "", c5 ).width, "3" );
  },

  test_apply_sides() {
    var c = ctx();
    assert.deepEqual( BorderEditor.apply( "p-3", "", { sides: ALL }, c ), { class: "p-3 border", style: "" } );
    assert.deepEqual( BorderEditor.apply( "p-3 border", "", { sides: { top: true, right: false, bottom: true, left: false } }, c ),
      { class: "p-3 border-top border-bottom", style: "" } );
    assert.deepEqual( BorderEditor.apply( "border-top border-0 p-3", "", { sides: NONE }, c ), { class: "p-3", style: "" } );
    // unchanged: the same strings
    var r = BorderEditor.apply( "p-3  border", " color: red ", { sides: ALL }, c );
    assert.equal( r.class, "p-3  border" );
    assert.equal( r.style, " color: red " );
  },

  test_apply_color_and_width() {
    var c = ctx();
    assert.deepEqual( BorderEditor.apply( "border", "", { color: { name: "primary" } }, c ), { class: "border border-primary", style: "" } );
    assert.deepEqual( BorderEditor.apply( "border border-primary", "", { color: { custom: "#f0f" } }, c ), { class: "border", style: "border-color: #f0f !important;" } );
    assert.deepEqual( BorderEditor.apply( "border border-primary", "", { color: null }, c ), { class: "border", style: "" } );
    assert.deepEqual( BorderEditor.apply( "border", "color: red;", { width: "2px" }, c ), { class: "border", style: "color: red; border-width: 2px !important;" } );
    assert.deepEqual( BorderEditor.apply( "border", "border-width: 2px;", { width: null }, c ), { class: "border", style: "" } );
    // black has no class: a declaration, !important too
    assert.deepEqual( BorderEditor.apply( "border", "", { color: { name: "black" } }, c ), { class: "border", style: "border-color: #000 !important;" } );
    // without !important
    var plain = ctx( { important: false } );
    assert.deepEqual( BorderEditor.apply( "border", "", { width: "2px", color: { custom: "red" } }, plain ), { class: "border", style: "border-width: 2px; border-color: red;" } );
    // a width with a class (Bootstrap 5) replaces the declaration
    var c5 = ctx( { widths: { 1: "border-1", 3: "border-3" } } );
    assert.deepEqual( BorderEditor.apply( "border border-1", "border-width: 2px !important;", { width: "3" }, c5 ), { class: "border border-3", style: "" } );
    // all at once
    assert.deepEqual( BorderEditor.apply( "", "", { sides: ALL, color: { name: "dark" }, width: "3px" }, c ), { class: "border border-dark", style: "border-width: 3px !important;" } );
  },

  test_apply_radius_and_shadow() {
    var c = ctx();
    assert.deepEqual( BorderEditor.apply( "card rounded", "", { radius: "pill" }, c ), { class: "card rounded-pill", style: "" } );
    assert.deepEqual( BorderEditor.apply( "card rounded-pill", "", { radius: null }, c ), { class: "card", style: "" } );
    assert.deepEqual( BorderEditor.apply( "card", "", { shadow: "lg" }, c ), { class: "card shadow-lg", style: "" } );
    assert.deepEqual( BorderEditor.apply( "card shadow-lg", "", { shadow: "none" }, c ), { class: "card shadow-none", style: "" } );
    // a choice without a class isn't written
    var c2 = ctx( { shadow: { sm: "shadow-sm" } } );
    assert.deepEqual( BorderEditor.apply( "card", "", { shadow: "lg" }, c2 ), { class: "card", style: "" } );
  },

  test_parse_width() {
    var config = BorderEditor.config();
    assert.equal( BorderEditor.parseWidth( "2", config ), "2px" );
    assert.equal( BorderEditor.parseWidth( " 0.5rem ", config ), "0.5rem" );
    assert.equal( BorderEditor.parseWidth( "", config ), "" );
    assert.strictEqual( BorderEditor.parseWidth( "-1px", config ), null );
    assert.equal( BorderEditor.parseWidth( "3", Object.assign( {}, config, { widths: { 3: "border-3" } } ) ), "3" );
  },
};
