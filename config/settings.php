<?php
/**
 * Either some parts of ATK14 system (i.e. mailing subsystem) or some third party libs
 * could be configured by constants or variables.
 * 
 * This file is the right place to do such configuration.
 *
 * You can inspect all ATK14 application`s constants in atk14/default_settings.php
 * 
 * All the application constants should be inspected by calling:
 *	$ ./scripts/dump_settings
 * 
 * A certain constant should be inspected this way:
 *	$ ./scripts/dump_settings DEFAULT_EMAIL
 */

definedef("DEFAULT_EMAIL","your@email.com");
definedef("ATK14_ADMIN_EMAIL",DEFAULT_EMAIL); // the address for sending error reports and so on...

definedef("ATK14_APPLICATION_NAME","ATK14 Skelet");
definedef("ATK14_APPLICATION_DESCRIPTION","Yet another application running on ATK14 Framework");

definedef("ATK14_HTTP_HOST",PRODUCTION ? "skelet.atk14.net" : "atk14skelet.localhost");

date_default_timezone_set('Europe/Prague');

definedef("USING_BOOTSTRAP4",true);
definedef("USING_FONTAWESOME",true);

definedef("REDIRECT_TO_SSL_AUTOMATICALLY",PRODUCTION);

// Automatic redirection to the ATK14_HTTP_HOST
definedef("REDIRECT_TO_CORRECT_HOSTNAME_AUTOMATICALLY",false);

// If you don't want to let users to register freely (e.g. your app is an closed alpha),
// set the constant INVITATION_CODE_FOR_USER_REGISTRATION.
// See app/forms/users/create_new_form.php for more info
// definedef("INVITATION_CODE_FOR_USER_REGISTRATION","some great secret");

// Or if you don't want to let users to register at all, set USER_REGISTRATION_ENABLED to false.
definedef("USER_REGISTRATION_ENABLED",true);

definedef("PUPIQ_API_KEY","101.DemoApiKeyForAccountWithLimitedFunctions");
definedef("PUPIQ_HTTPS",REDIRECT_TO_SSL_AUTOMATICALLY);
//
definedef("WEBP_FORMAT_SUPPORTED",true);

definedef("ARTICLE_BODY_MAX_WIDTH",825);

// Configuration of the admin Markdown block editor for this project's web,
// rendered as window.mdBlockEditorConfig (app/views/admin/shared/layout/_md_block_editor_config.tpl)
//
// breakpoints: the web's grid breakpoints above xs, ascending, min widths in px; keep them the same as $grid-breakpoints
//   of the web (public/styles/_bootstrap_variables.scss). Used by the layout designer (widths of [col] per breakpoint)
//   and by the Custom CSS block (tabs of @media (min-width: ...)).
// full_width: whether the web's layout can stretch a block across the whole width of the viewport (enabled)
//   and the class doing it (class); the web's styles must define the class.
// background_color: the background the web's content sits on, for the block view and the preview (an inline style
//   of .md-preview__viewport), e.g. "#f8f9fa"; null = the web's $body-bg (public/admin/styles/md_preview_content.scss).
// colors: the project's own colors offered for backgrounds, texts and borders in the inspector, after white, black and the web's
//   $theme-colors (those are offered always, as bg-*/text-*/border-* classes); by name, either by a value only (written as an
//   inline style) or with the web's utility classes (background, text, border; a property without a class is written
//   as an inline style, false = not offered for it), e.g.
//   "colors" => [
//     "cream" => "#f5ecd7",
//     "brand-light" => ["value" => "#fde8ea", "background" => "bg-brand-light", "text" => false],
//   ],
// blocks: the blocks the editor offers (the "+" menu, Insert of the toolbar, its H1–H3 and list buttons, changing
//   a block's type, "Wrap in [div]"); false = not offered, a missing block is offered, a paragraph always.
//   Only offering is affected: existing blocks stay editable and the Markdown source can still contain anything.
definedef("MD_BLOCK_EDITOR_CONFIG",[
	"breakpoints" => ["sm" => 576, "md" => 768, "lg" => 992, "xl" => 1200],
	"full_width" => ["enabled" => false, "class" => "fullwidth"],
	"background_color" => null,
	"colors" => [],
	"blocks" => [
		"heading" => true,
		"list" => true,
		"quote" => true,
		"table" => true,
		"code" => true,
		"hr" => true,
		"div" => true,
		"row" => true, // [row] with columns, the layout designer
		"tabs" => true,
		"collapse" => true,
		"linklist" => true,
		"iobject" => true, // pictures, galleries, videos... ([#123 ...])
		"spacer" => true,
		"custom_css" => true, // a <style> block
	],
]);

definedef("SIGN_UP_FOR_NEWSLETTER_ENABLED",true);

// == hCaptcha ==
// If these two constant are properly defined (see https://github.com/atk14/HcaptchaField#installation),
// the hcaptcha field is being automatically added into the contact form...
// define("HCAPTCHA_SITE_KEY","");
// define("HCAPTCHA_SECRET_KEY","");

// == reCAPTCHA ==
// Or if these two constant are properly defined (see https://github.com/atk14/RecaptchaField#installation),
// the re-captcha field is being automatically added into the contact form.
// define("RECAPTCHA_SITE_KEY","");
// define("RECAPTCHA_SECRET_KEY","");

// Hreflang tags in <head>
// Set to false to disable hreflang tags completely (e.g. during translation rollout)
definedef("HREFLANG_ENABLED",true);
// Language codes to exclude from hreflang, e.g. ["sk"] while Slovak version is being prepared
definedef("HREFLANG_DISABLED_LANGS",[]);

// Google Analytics tracking code,
// see app/views/shared/trackers/google/_analytics.tpl and app/layouts/default.tpl.
// definedef("GOOGLE_ANALYTICS_TRACKING_ID","UA-123456789-1");
// definedef("GOOGLE_TAG_MANAGER_CONTAINER_ID","GTM-ZY123X5");
// verification code for Search Console. Can contain single vewrification code or list of comma separated codes.
// definedef("GOOGLE_SITE_VERIFICATION_META_TAG_CONTENT","54adbd14ea7dbfb62bf160daa26df126,d41d8cd98f00b204e9800998ecf8427e,...");

// Temporary files uploads (these settings effects use of AsyncFileField)
// definedef("TEMPORARY_FILE_UPLOADS_ENABLED",true);
// definedef("TEMPORARY_FILE_UPLOADS_DIRECTORY",__DIR__ . "/../tmp/temporary_file_uploads/");
// definedef("TEMPORARY_FILE_UPLOADS_MAX_FILESIZE",512 * 1024 * 1024); // 512MB
// definedef("TEMPORARY_FILE_UPLOADS_MAX_AGE", 2 * 60 * 60); // 2 hours

if(DEVELOPMENT || TEST){
	// a place for development and testing environment settings

	ini_set("display_errors","1");
}

if(PRODUCTION){
	// a place for production environment settings

	if(php_sapi_name()!="cli"){
		ini_set("display_errors","0");
	}
}
