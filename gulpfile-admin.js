var gulp = require( "gulp" );
var del = require( "del" );
var fs = require( "fs" );
var $ = require( "gulp-load-plugins" )();
var postcss = require( "gulp-postcss" );
var cssnano = require( "cssnano" );
var nesting = require( "postcss-nesting" );
var concat = require( "gulp-concat" );
var autoprefixer = require( "autoprefixer" );
var browserSync = require( "browser-sync" ).create();

// workaround for older Node.js versions that do not support Object.fromEntries natively
if (!Object.fromEntries) {
  Object.fromEntries = function(entries) {
    return [...entries].reduce((obj, [key, val]) => {
      obj[key] = val;
      return obj;
    }, {});
  };
}


var vendorStyles = [
	"node_modules/bootstrap-markdown-editor-4/dist/css/bootstrap-markdown-editor.min.css",
	"node_modules/@fortawesome/fontawesome-free/css/all.css",
	"node_modules/animate.css/animate.css",
	"node_modules/swiper/swiper-bundle.min.css",
	"node_modules/@melloware/coloris/dist/coloris.css" // custom colors in the block view's inspector (color_editor.js)
];
var vendorScripts = [
	"node_modules/jquery/dist/jquery.js",
	"node_modules/sortablejs/Sortable.js",
	"node_modules/ace-builds/src/ace.js",
	"node_modules/ace-builds/src/mode-markdown.js",
	"node_modules/ace-builds/src/theme-tomorrow.js",
	"node_modules/bootstrap-markdown-editor-4/dist/js/bootstrap-markdown-editor.min.js",
	"node_modules/bootstrap/dist/js/bootstrap.bundle.js", // Bootstrap + Popper
	"node_modules/atk14js/src/atk14.js",
	"node_modules/unobfuscatejs/src/jquery.unobfuscate.js",
	"node_modules/popper.js/dist/umd/popper.js",
	"node_modules/autocompleter/autocomplete.js",
	"node_modules/swiper/swiper-bundle.js", // needed for md preview
	"node_modules/@melloware/coloris/dist/umd/coloris.js", // custom colors in the block view's inspector (color_editor.js)
];

var applicationScripts = [
	"public/scripts/utils/utils.js",
	"public/scripts/utils/leaving_unsaved_page_checker.js",
	"public/scripts/utils/suggestions.js",
	"public/admin/scripts/utils/md_editor_toolbar_helper.js",
	"public/admin/scripts/utils/dialog.js",
	"public/admin/scripts/utils/md_editor_inserts.js",
	"public/admin/scripts/utils/md_shortcodes.js",
	"public/admin/scripts/utils/md_block_tokenizer.js",
	"public/admin/scripts/utils/md_block_convert.js",
	"public/admin/scripts/utils/md_row_layout.js",
	"public/admin/scripts/utils/md_tabs_model.js",
	"public/admin/scripts/utils/md_collapse_model.js",
	"public/admin/scripts/utils/md_css_model.js",
	"public/admin/scripts/utils/md_preview_styles.js",
	"public/scripts/utils/initialize_markdon_editors.js",
	"public/admin/scripts/utils/async_image_upload.js",
	"public/scripts/utils/async_file_upload.js",
	"public/admin/scripts/utils/tag_chooser.js",
	"public/scripts/utils/notifications.js",
	"public/admin/scripts/utils/md_editor_resizer.js",
	"public/admin/scripts/utils/collapsible_sidebar.js",
	"public/admin/scripts/utils/enhanced_file_field.js",
	"public/admin/scripts/utils/layout_designer.js",
	"public/scripts/utils/swiper.js",
	"public/admin/scripts/utils/preview_mode_toggle.js",
	"public/admin/scripts/utils/md_block_editor.js",
	"public/admin/scripts/utils/md_editor_save_buttons.js",
	"public/admin/scripts/utils/md_editor_fullscreen.js",
	"public/admin/scripts/utils/edit_form_replacer.js",
	"public/admin/scripts/utils/fa_iconpicker.js",
	"public/admin/scripts/utils/tab_designer.js",
	"public/admin/scripts/utils/linklist_inserter.js",
	"public/admin/scripts/utils/iobject_inserter.js",
	"public/admin/scripts/utils/css_class_editor.js",
	"public/admin/scripts/utils/inline_style_editor.js",
	"public/admin/scripts/utils/div_editor.js",
	"public/admin/scripts/utils/collapse_designer.js",
	"public/admin/scripts/utils/inspector_panel.js",
	"public/admin/scripts/utils/typography_editor.js",
	"public/admin/scripts/utils/color_editor.js",
	"public/admin/scripts/utils/spacing_editor.js",
	"public/admin/scripts/utils/border_editor.js",
	"public/admin/scripts/utils/full_width_editor.js",
	"public/admin/scripts/utils/spacer_editor.js",
	"public/admin/scripts/utils/css_designer.js",
	"public/admin/scripts/application.js",
];

// CSS
gulp.task( "styles-admin", function() {
	// md_preview_content.scss: the web's look of Markdown content in previews, compiled with the web's variables
	return gulp.src( [ "public/admin/styles/application.scss", "public/admin/styles/md_preview_content.scss" ] )
		.pipe( $.sourcemaps.init() )
		.pipe( $.sass( {
			includePaths: [
				"public/admin/styles"
			]
		} ) )
		.pipe( postcss( [ autoprefixer(), cssnano() ] ) )
		.pipe( $.rename( { suffix: ".min" } ) )
		.pipe( $.sourcemaps.write( ".", { sourceRoot: null } ) )
		.pipe( gulp.dest( "public/admin/dist/styles" ) )
		.pipe( browserSync.stream( { match: "**/*.css" } ) );
} );

gulp.task( "styles-vendor-admin", function() {
	return gulp.src( vendorStyles )
		.pipe( $.sourcemaps.init() )
		.pipe( concat( "vendor.css" ) )
		//.pipe( postcss( [ nesting(), autoprefixer(), cssnano() ] ) )
		.pipe( postcss( [ autoprefixer(), cssnano() ] ) )
		.pipe( $.rename( { suffix: ".min" } ) )
		.pipe( $.sourcemaps.write( ".", { sourceRoot: null } ) )
		.pipe( gulp.dest( "public/admin/dist/styles" ) )
		.pipe( browserSync.stream( { match: "**/*.css" } ) );
} );

// JS
gulp.task( "scripts-admin", function( done ) {
	// Both bundles are built in parallel; the task is finished when both streams end
	var pending = 2;
	function finish() {
		if ( --pending === 0 ) {
			done();
		}
	}

	gulp.src( vendorScripts )
		.pipe( $.sourcemaps.init() )
		.pipe( $.concat( "vendor.js" ) )
		.pipe( $.uglify() )
		.pipe( $.rename( { suffix: ".min" } ) )
		.pipe( $.sourcemaps.write( "." ) )
		.pipe( gulp.dest( "public/admin/dist/scripts" ) )
		.on( "end", finish )
		.on( "error", done );

	gulp.src( applicationScripts )
		.pipe( $.sourcemaps.init() )
		.pipe( $.concat( "application.js" ) )
		.pipe( $.uglify() )
		.pipe( $.rename( { suffix: ".min" } ) )
		.pipe( $.sourcemaps.write( "." ) )
		.pipe( gulp.dest( "public/admin/dist/scripts" ) )
		.on( "end", finish )
		.on( "error", done );
} );

// Lint
gulp.task( "lint-admin", function() {
	return gulp.src( [ "public/admin/scripts/**/*.js", "gulpfile-admin.js" ] )
		.pipe( $.eslint() )
		.pipe( $.eslint.format() )
		.pipe( $.eslint.failAfterError() );
} );

// Data
// Generates a JSON list of Font Awesome Free icons (from the installed package's metadata)
// consumed by public/admin/scripts/utils/fa_iconpicker.js
gulp.task( "generate-fa-icons-admin", function( done ) {
	var iconFamilies = require( "@fortawesome/fontawesome-free/metadata/icon-families.json" );
	var icons = Object.keys( iconFamilies ).map( function( glyph ) {
		var icon = iconFamilies[ glyph ];
		var freeStyles = ( icon.familyStylesByLicense.free || [] )
			.filter( function( familyStyle ) { return familyStyle.family === "classic"; } )
			.map( function( familyStyle ) { return familyStyle.style; } );
		if ( !freeStyles.length ) {
			return null;
		}
		return {
			glyph: glyph,
			label: icon.label,
			styles: freeStyles,
			terms: ( ( icon.search || {} ).terms || [] ).join( " " )
		};
	} ).filter( function( icon ) { return icon; } );

	icons.sort( function( a, b ) { return a.glyph.localeCompare( b.glyph ); } );

	fs.mkdirSync( "public/admin/dist/data", { recursive: true } );
	fs.writeFileSync( "public/admin/dist/data/fa_icons.json", JSON.stringify( icons ) );
	done();
} );

// Copy
gulp.task( "copy-admin", function() {
	gulp.src( "node_modules/html5shiv/dist/html5shiv.min.js" )
		.pipe( gulp.dest( "public/admin/dist/scripts" ) );
	gulp.src( "node_modules/respond.js/dest/respond.min.js" )
		.pipe( gulp.dest( "public/admin/dist/scripts" ) );
	gulp.src( "node_modules/@fortawesome/fontawesome-free/webfonts/*" )
		.pipe( gulp.dest( "public/admin/dist/webfonts" ) );
	gulp.src( "public/admin/fonts/*" )
		.pipe( gulp.dest( "public/admin/dist/fonts" ) );
	gulp.src( "public/admin/images/*" )
		.pipe( gulp.dest( "public/admin/dist/images" ) );
	gulp.src( "node_modules/ace-builds/src-min/**" )
		.pipe( gulp.dest( "public/dist/scripts/ace" ) );
} );

// Clean
gulp.task( "clean-admin", function() {
	del.sync( "public/admin/dist" );
} );

// Server
gulp.task( "serve-admin", [ "styles-admin", "styles-vendor-admin" ], function() {
	browserSync.init( {
		proxy: "localhost:8000/admin/"
	} );

	// If these files change = reload browser
	gulp.watch( [
		"app/**/*.tpl",
		"public/admin/images/**/*"
	] ).on( "change", browserSync.reload );

	// If javascript files change = run 'scripts' task, then reload browser
	gulp.watch( "public/admin/scripts/**/*.js", [ "scripts-admin" ] )
		.on( "change", browserSync.reload );

	// If styles files change = run 'styles' task with style injection
	gulp.watch( "public/admin/styles/**/*.scss", [ "styles-admin" ] );
} );

// Build
var buildTasks = [
	"lint-admin",
	"styles-admin",
	"styles-vendor-admin",
	"scripts-admin",
	"copy-admin",
	"generate-fa-icons-admin"
];

gulp.task( "build-admin", buildTasks,  function() {
	return gulp.src( "public/admin/dist/**/*" )
		.pipe( $.size( { title: "build", gzip: true } ) );
} );

// Default (Admin)
gulp.task( "admin", [ "clean-admin" ], function() {
	gulp.start( "build-admin" );
} );
