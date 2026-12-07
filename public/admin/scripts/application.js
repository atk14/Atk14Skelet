/* global window */
( function( window, $, undefined ) {
	var document = window.document,
		UTILS = window.UTILS,

	ADMIN = {

		common: {

			// Application-wide code.
			init: function() {
				ADMIN.utils.handleSortables();
				UTILS.AsyncImageUploader.init();
				ADMIN.utils.handleCopyIobjectCode();

				// Initialize editor forms on page load and after form replacement.
				ADMIN.utils.initializeEditors();
				window.addEventListener( "edit_form_replaced", function() {
					ADMIN.utils.initializeEditors();
				} );

				// Back to top button display and handling
				ADMIN.utils.backToTopBtn();

				UTILS.async_file_upload.init();

				// Admin menu toggle on small devices
				ADMIN.utils.adminMenuToggler();

				// Admin menu toggle on large devices
				new UTILS.CollapsibleSidebar();

				// Dark mode toggle 
				ADMIN.utils.darkModeToggler();
			}

		},

		utils: {

			handleFormErrors: function( errors ) {
				$.each( errors, function( field, errorList ) {
					var $field = $( "#id_" + field ),
						$fg = $field.closest( ".form-group" ),
						errorMsgs = [];

					// Add proper class for error styling.
					$fg.addClass( "has-error" );

					// Prepeare error messages list.
					errorMsgs.push( "<ul class='help-block help-block-errors'>" );
					$.each( errorList, function( i, errorMsg ) {
						errorMsgs.push( "<li>" + errorMsg + "</li>" );
					} );
					errorMsgs.push( "</ul>" );

					// Insert error messages list into form.
					$( errorMsgs.join( "" ) ).insertAfter( $field );
				} );
			},

			clearErrorMessages: function( $form ) {
				$form.find( ".has-error" ).removeClass( "has-error" );
				$form.find( ".help-block-errors" ).remove();
			},

			// ADMIN.utils.handleFormErrors();
			// ADMIN.utils.handleFormErrors( ".list-sortable" );
			// ADMIN.utils.handleFormErrors( $element.find( "ul" ) );

			handleSortables: function() {
				// Sortable lists.

				var $sortable = $( ".list-sortable" ),
					glyph = "<span class='fas fa-grip-vertical text-secondary handle pr-3' " +
						" title='sorting'></span>";
					
				if ( $sortable.length ) {
					$sortable.find( ".list-group-item" ).prepend( glyph );

					$sortable.each( function( i, el ) {
						// eslint-disable-next-line no-undef
						new Sortable( el, {
							handle: ".handle",
							onUpdate: function( e ) {
								var $list = $( e.target );
								var $item = $( e.item );
								var url = $list.data( "sortable-url" );
								var id = $list.data( "sortable-param" ) || "id";
								var data = {
									rank: $item.index()
								};
								data[ id ] = $item.data( "id" );
								
								$.ajax( {
									type: "POST",
									url: url,
									data: data,
									success: function() {
									},
									error: function() {
									}
								} );
							}
						} );
					} );
				}
			},

			// Copy iobject to clipboard
			handleCopyIobjectCode: function() {
				$( ".iobject-copy-code" ).popover();
				$( ".iobject-copy-code" ).on( "click", function( e ) {
					e.preventDefault();
					var code = $( this ).closest( ".iobject-code-wrap" ).find( ".iobject-code" ).text();
					var el = document.createElement( "textarea" );
					el.value = code;
					document.body.appendChild( el );
					el.select();
					document.execCommand( "copy" );
					document.body.removeChild( el );
					$( this ).trigger( "focus" );
				} );
			},

			// Back to top button display and handling
			backToTopBtn: function() {
				window.addEventListener( "scroll", function() {
					let backToTopBtn = this.document.querySelector( "#js-scroll-to-top" );
					if( window.scrollY  > 100 ) {
						backToTopBtn.classList.add( "active" );
					} else {
						backToTopBtn.classList.remove( "active" );
					}
				} );

				window.dispatchEvent( new Event( "scroll" ) );

				let scrollTopBtn = document.querySelector( "#js-scroll-to-top" );
				if( scrollTopBtn ){
					scrollTopBtn.addEventListener( "click", function( e ) {
						e.preventDefault();
						let els = document.querySelectorAll( "html,body" );
						console.log( "els", els );
						window.scroll( { top: 0, left: 0, behavior: "smooth" } );
					} );
				}
				
			},

			// Admin menu toggle on small devices
			adminMenuToggler: function() {
				let toggler = document.querySelector( ".nav-section__toggle" );
				if( toggler ) {
					toggler.addEventListener( "click", function( e ) {
						e.preventDefault();
						this.closest( ".nav-section" ).classList.toggle( "expanded" );
					} );
				};
			},

			// Dark mode toggle 
			darkModeToggler: function() {
				document.getElementById( "js--darkmode-switch" ).addEventListener( "click", function() {
					var body = document.querySelector( "body" );
					if( this.checked ){
						body.classList.add( "dark-mode" );
						document.cookie = "dark_mode=1;path=/";
					} else {
						body.classList.remove( "dark-mode" );
						document.cookie = "dark_mode=;path=/";
					}

				} );
			},

			// Initialize editor forms
			initializeEditors: function() {
				UTILS.initializeMarkdonEditors();
				UTILS.leaving_unsaved_page_checker.init();
				UTILS.Suggestions.handleSuggestions();
				UTILS.Suggestions.handleTagsSuggestions();
				UTILS.TagChooser.init();
				UTILS.EnhancedFileField.init();
				UTILS.formHints();
				UTILS.MDEditorToolbarHelper.addToolbarDropdownMenu( {
  name: "insert_dropdown", text: "Insert", title: "Insert object", className: "",
} );
				UTILS.MDBlockEditor.init();
				UTILS.MDEditorSaveButtons.init();
				UTILS.MDEditorFullscreen.init(); // Esc leaves the fullscreen
				new UTILS.MDEditorResizer(); // after the block views are created, it manages their heights too
				if( document.getElementById( "layout-designer" ) ) {
					new UTILS.LayoutDesigner();
				};
				if( document.getElementById( "fa_iconpicker_modal" ) ) {
					new UTILS.FAIconpicker();
				};
				if( document.getElementById( "tabdesigner_modal" ) ) {
					new UTILS.TabDesigner();
				};
				if( document.getElementById( "linklistinserter_modal" ) ) {
					new UTILS.LinkListInserter();
				};
				if( document.getElementById( "iobjectinserter_modal" ) ) {
					new UTILS.IobjectInserter();
				};
				if( document.getElementById( "diveditor_modal" ) ) {
					new UTILS.DivEditor();
				};
				if( document.getElementById( "collapsedesigner_modal" ) ) {
					new UTILS.CollapseDesigner();
				};
				if( document.getElementById( "spacereditor_modal" ) ) {
					new UTILS.SpacerEditor();
				};
				if( document.getElementById( "cssdesigner_modal" ) ) {
					new UTILS.CssDesigner();
				};
			}

		}
	};

	/*
	 * Garber-Irish DOM-based routing.
	 * See: http://goo.gl/z9dmd
	 */
	ADMIN.INITIALIZER = {
		exec: function( namespace, controller, action ) {
			var ns = ADMIN,
				c = controller,
				a = action;

			if( namespace && namespace.length > 0 && ns[ namespace ] ) {
				ns = ns[ namespace ];
			}

			if ( a === undefined ) {
				a = "init";
			}

			if ( c !== "" && ns[ c ] && typeof ns[ c ][ a ] === "function" ) {
				ns[ c ][ a ]();
			}
		},

		init: function() {
			var body = document.body,
			namespace = body.getAttribute( "data-namespace" ),
			controller = body.getAttribute( "data-controller" ),
			action = body.getAttribute( "data-action" );

			ADMIN.INITIALIZER.exec( namespace, "common" );
			ADMIN.INITIALIZER.exec( namespace, controller );
			ADMIN.INITIALIZER.exec( namespace, controller, action );
		}
	};

	// Expose ADMIN to the global object.
	window.ADMIN = ADMIN;

	// Initialize application.
	ADMIN.INITIALIZER.init();
} )( window, window.jQuery );
