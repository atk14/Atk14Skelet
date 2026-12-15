var assert = require( "assert" );
var InspectorPanel = require( "../../public/admin/scripts/utils/inspector_panel.js" );

// A class or style editor: a value and its onChange
function editor( value, log, name ) {
  return {
    value: value,
    getValue: function() { return this.value; },
    setValue: function( v ) { this.value = v; },
    onChange: function( v ) { log.push( name + ":" + v ); },
  };
}

// An element with classes and attributes, a template cloning a fragment of such elements
function element( cls ) {
  return {
    className: cls, id: "", attributes: {},
    setAttribute: function( n, v ) { this.attributes[ n ] = v; },
  };
}

function template( elements ) {
  return {
    content: {
      cloneNode: function() {
        let children = elements.map( cls => element( cls ) );
        return {
          children: children,
          firstElementChild: children[ 0 ],
          querySelector: sel => children.find( c => c.className === sel.replace( /^\./, "" ) ) || null,
        };
      },
    },
  };
}

// A panel upper-casing the class, lower-casing the style
class CasePanel extends InspectorPanel {
  static get templateId() { return "case_panel"; }
  static state( classValue, styleValue, context ) { return { class: classValue, style: styleValue, context: context }; }
  static apply( classValue, styleValue, changes ) {
    return { class: changes.upper ? classValue.toUpperCase() : classValue, style: changes.lower ? styleValue.toLowerCase() : styleValue };
  }
  constructor( container, template, classEditor, styleEditor ) {
    super( template, classEditor, styleEditor, "ctx" );
    this.rendered = 0;
    this.mount( container );
  }
  render() { this.rendered++; }
}

module.exports = {

  test_attach_without_template() {
    assert.strictEqual( CasePanel.template(), null );
    assert.strictEqual( CasePanel.attach( {}, editor( "", [] ), editor( "", [] ) ), null );
  },

  test_mount_and_current() {
    let log = [];
    let appended = [];
    let classEditor = editor( "a", log, "class" );
    let styleEditor = editor( "COLOR: RED", log, "style" );
    let panel = new CasePanel( { appendChild: f => appended.push( f ) }, template( [ "panel" ] ), classEditor, styleEditor );
    assert.equal( appended.length, 1 );
    assert.equal( panel.element.className, "panel" );
    assert.equal( panel.rendered, 1 );
    assert.ok( /^case_panel_\d+$/.test( panel.id ) );
    assert.deepEqual( panel.current(), { class: "a", style: "COLOR: RED", context: "ctx" } );

    // a change made in an editor renders the panel, the editor's own onChange is kept
    classEditor.onChange( "b" );
    assert.deepEqual( log, [ "class:b" ] );
    assert.equal( panel.rendered, 2 );
  },

  test_change() {
    let log = [];
    let panel = new CasePanel( { appendChild() {} }, template( [ "panel" ] ), editor( "a", log, "class" ), editor( "COLOR: RED", log, "style" ) );

    // the style first, then the class; each onChange once, rendered by them and at the end
    panel.change( { upper: true, lower: true } );
    assert.deepEqual( log, [ "style:color: red", "class:A" ] );
    assert.equal( panel.rendered, 4 );

    // nothing changed: no onChange
    log.length = 0;
    panel.change( { upper: true, lower: true } );
    assert.deepEqual( log, [] );
  },

  test_without_style_editor() {
    let log = [];
    let panel = new CasePanel( { appendChild() {} }, template( [ "panel" ] ), editor( "a", log, "class" ), null );
    assert.equal( panel.styleValue(), "" );
    assert.equal( panel.editors().length, 1 );
    panel.write( { class: "b" } );
    assert.deepEqual( log, [ "class:b" ] );
  },

  test_label_group() {
    let panel = new CasePanel( { appendChild() {} }, template( [ "panel", "js--align-label", "js--align" ] ), editor( "", [] ), editor( "", [] ) );
    let group = panel.labelGroup( "align" );
    assert.equal( group.className, "js--align" );
    assert.equal( group.attributes[ "aria-labelledby" ], panel.id + "_align_label" );
  },

  test_press() {
    let classes = {};
    let btn = {
      classList: { toggle: ( c, on ) => { classes[ c ] = on; } },
      setAttribute: function( n, v ) { this[ n ] = v; },
    };
    InspectorPanel.press( btn, 1 );
    assert.strictEqual( classes.active, true );
    assert.equal( btn[ "aria-pressed" ], "true" );
    InspectorPanel.press( btn, null );
    assert.strictEqual( classes.active, false );
    assert.equal( btn[ "aria-pressed" ], "false" );
  },
};
