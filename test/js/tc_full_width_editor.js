var assert = require( "assert" );
var FullWidthEditor = require( "../../public/admin/scripts/utils/full_width_editor.js" );

module.exports = {

  test_class_name() {
    assert.equal( FullWidthEditor.className( { full_width: { enabled: true, class: "fullwidth" } } ), "fullwidth" );
    assert.equal( FullWidthEditor.className( { full_width: { enabled: true, class: " u-bleed " } } ), "u-bleed" );
    // not enabled, no class, no configuration
    assert.equal( FullWidthEditor.className( { full_width: { enabled: false, class: "fullwidth" } } ), null );
    assert.equal( FullWidthEditor.className( { full_width: { enabled: true, class: "" } } ), null );
    assert.equal( FullWidthEditor.className( { breakpoints: {} } ), null );
    assert.equal( FullWidthEditor.className( null ), null );
  },

  test_has() {
    assert.ok( FullWidthEditor.has( "card fullwidth p-3", "fullwidth" ) );
    assert.ok( !FullWidthEditor.has( "card fullwidth-ish", "fullwidth" ) );
    assert.ok( !FullWidthEditor.has( "", "fullwidth" ) );
  },

  test_apply() {
    assert.equal( FullWidthEditor.apply( "card", "fullwidth", true ), "card fullwidth" );
    assert.equal( FullWidthEditor.apply( "", "fullwidth", true ), "fullwidth" );
    assert.equal( FullWidthEditor.apply( "card fullwidth p-3", "fullwidth", false ), "card p-3" );
    // nothing to do: the value as it was
    assert.equal( FullWidthEditor.apply( "card  fullwidth", "fullwidth", true ), "card  fullwidth" );
    assert.equal( FullWidthEditor.apply( "card  p-3", "fullwidth", false ), "card  p-3" );
  },
};
