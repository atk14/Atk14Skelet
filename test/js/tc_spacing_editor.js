var assert = require( "assert" );
var SpacingEditor = require( "../../public/admin/scripts/utils/spacing_editor.js" );

var ctx = SpacingEditor.context( { spacers: [ "0", "1", "2", "3", "4", "5" ], breakpoints: [ "xs", "sm", "md", "lg", "xl" ] } );

var change = ( breakpoint, property, sides, value ) => ( { breakpoint: breakpoint, property: property, sides: sides, value: value } );
var ALL = [ "top", "right", "bottom", "left" ];

module.exports = {

  test_parse_class() {
    assert.deepEqual( SpacingEditor.parseClass( "p-3", ctx ), { property: "padding", side: "all", breakpoint: "xs", value: "3" } );
    assert.deepEqual( SpacingEditor.parseClass( "mx-md-auto", ctx ), { property: "margin", side: "x", breakpoint: "md", value: "auto" } );
    assert.deepEqual( SpacingEditor.parseClass( "mt-lg-n2", ctx ), { property: "margin", side: "top", breakpoint: "lg", value: "n2" } );
    // not a spacing class (or not a known step, breakpoint, padding auto, negative padding)
    [ "pt-7", "p-xxl-3", "p-auto", "pt-n1", "mb-n0", "position-relative", "px-3x" ].forEach( c => assert.equal( SpacingEditor.parseClass( c, ctx ), null, c ) );
    // Bootstrap 5 letters
    var bs5 = SpacingEditor.context( { config: Object.assign( SpacingEditor.config(), { sides: { top: "t", right: "e", bottom: "b", left: "s", x: "x", y: "y" } } ), spacers: [ "0", "3" ], breakpoints: [ "xs", "md" ] } );
    assert.equal( SpacingEditor.parseClass( "ps-md-3", bs5 ).side, "left" );
    assert.equal( SpacingEditor.parseClass( "pl-3", bs5 ), null );
  },

  test_state() {
    var s = SpacingEditor.state( "card p-3 px-1 pl-0 mt-md-n2 my-lg-auto", "margin-bottom: 12px", ctx );
    assert.deepEqual( s.classes.xs.padding, { top: "3", right: "1", bottom: "3", left: "0" } );
    assert.deepEqual( s.classes.md.margin, { top: "n2", right: null, bottom: null, left: null } );
    assert.deepEqual( s.classes.lg.margin, { top: "auto", right: null, bottom: "auto", left: null } );
    assert.deepEqual( s.style.margin, { top: null, right: null, bottom: "12px", left: null } );
    // shorthands, the later declaration wins
    s = SpacingEditor.state( "", "padding: 1px 2px; padding-left: 3px; margin: calc(1rem + 2px) auto 0", ctx );
    assert.deepEqual( s.style.padding, { top: "1px", right: "2px", bottom: "1px", left: "3px" } );
    assert.deepEqual( s.style.margin, { top: "calc(1rem + 2px)", right: "auto", bottom: "0", left: "auto" } );
  },

  test_effective() {
    var s = SpacingEditor.state( "pt-2 pt-md-4", "padding-left: 5px", ctx );
    assert.deepEqual( SpacingEditor.effective( s, "sm", "padding", "top", ctx ), { value: "2", source: "inherited", from: "xs" } );
    assert.deepEqual( SpacingEditor.effective( s, "md", "padding", "top", ctx ), { value: "4", source: "own", from: "md" } );
    assert.deepEqual( SpacingEditor.effective( s, "xl", "padding", "top", ctx ), { value: "4", source: "inherited", from: "md" } );
    assert.deepEqual( SpacingEditor.effective( s, "lg", "padding", "left", ctx ), { value: "5px", source: "style", from: null } );
    assert.deepEqual( SpacingEditor.effective( s, "xs", "padding", "bottom", ctx ), { value: null, source: null, from: null } );
  },

  test_apply_classes() {
    assert.deepEqual( SpacingEditor.apply( "card", "", change( "xs", "padding", ALL, "3" ), ctx ), { class: "card p-3", style: "" } );
    // the fewest classes: p-3 with another top becomes py/px or sides
    assert.deepEqual( SpacingEditor.apply( "card p-3", "", change( "xs", "padding", [ "top" ], "0" ), ctx ).class, "card pt-0 pb-3 px-3" );
    assert.deepEqual( SpacingEditor.apply( "pt-0 pb-3 px-3", "", change( "xs", "padding", [ "top" ], "3" ), ctx ).class, "p-3" );
    assert.deepEqual( SpacingEditor.apply( "py-2 px-1", "", change( "xs", "padding", [ "left" ], null ), ctx ).class, "py-2 pr-1" );
    // a breakpoint: only its classes are written
    assert.deepEqual( SpacingEditor.apply( "p-3 mt-2 text-center", "", change( "md", "margin", [ "top", "bottom" ], "n1" ), ctx ),
      { class: "p-3 mt-2 text-center my-md-n1", style: "" } );
    assert.deepEqual( SpacingEditor.apply( "p-3 my-md-n1", "", change( "md", "margin", ALL, null ), ctx ).class, "p-3" );
    // nothing to do: the values as they were
    assert.deepEqual( SpacingEditor.apply( "card  p-3", "margin:0", change( "xs", "padding", [ "top" ], "3" ), ctx ), { class: "card  p-3", style: "margin:0" } );
  },

  test_apply_custom() {
    // a custom value: a declaration, the side's class removed
    assert.deepEqual( SpacingEditor.apply( "p-3", "color: red", change( "xs", "padding", [ "top" ], "12px" ), ctx ),
      { class: "pb-3 px-3", style: "color: red; padding-top: 12px;" } );
    // all sides: the shorthand
    assert.deepEqual( SpacingEditor.apply( "", "padding-top: 1px", change( "xs", "padding", ALL, "2rem" ), ctx ).style, "padding: 2rem;" );
    assert.deepEqual( SpacingEditor.apply( "", "margin: 1px 2px", change( "xs", "margin", [ "bottom" ], "3px" ), ctx ).style, "margin: 1px 2px 3px;" );
    // a step replaces the declaration of the side; the shorthand is split
    assert.deepEqual( SpacingEditor.apply( "", "padding: 5px", change( "xs", "padding", [ "left" ], "2" ), ctx ),
      { class: "pl-2", style: "padding-top: 5px; padding-right: 5px; padding-bottom: 5px;" } );
    // removed at xs: the class and the declaration
    assert.deepEqual( SpacingEditor.apply( "pt-1", "padding-top: 5px", change( "xs", "padding", [ "top" ], null ), ctx ), { class: "", style: "" } );
    // a custom value isn't responsive: nothing changes at other breakpoints
    assert.deepEqual( SpacingEditor.apply( "p-1", "", change( "md", "padding", [ "top" ], "12px" ), ctx ), { class: "p-1", style: "" } );
  },
};
