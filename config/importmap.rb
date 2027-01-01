# The controller that puts CKEditor in place of a text box whose filter is
# CKEditor; the editor's set-up and CKEditor 5's browser build, which the
# controller loads when an editor starts, so they aren't preloaded on
# every admin page.
pin_all_from RadiantCkEditorFilter::Engine.root.join("app/javascript/controllers"), under: "controllers"
pin "radiant_ck_editor_filter/editor", to: "radiant_ck_editor_filter/editor.js", preload: false
pin "radiant_ck_editor_filter/radius", to: "radiant_ck_editor_filter/radius.js", preload: false
pin "radiant_ck_editor_filter/radius_plugin", to: "radiant_ck_editor_filter/radius_plugin.js", preload: false
pin "radiant_ck_editor_filter/surroundings", to: "radiant_ck_editor_filter/surroundings.js", preload: false
pin "radiant_ck_editor_filter/source_plugin", to: "radiant_ck_editor_filter/source_plugin.js", preload: false
pin "radiant_ck_editor_filter/forms", to: "radiant_ck_editor_filter/forms.js", preload: false
pin "radiant_ck_editor_filter/outline", to: "radiant_ck_editor_filter/outline.js", preload: false
pin "radiant_ck_editor_filter/outline_form", to: "radiant_ck_editor_filter/outline_form.js", preload: false
pin "radiant_ck_editor_filter/form_fields", to: "radiant_ck_editor_filter/form_fields.js", preload: false
pin "radiant_ck_editor_filter/extension_forms", to: "radiant_ck_editor_filter/extension_forms.js", preload: false
pin "radiant_ck_editor_filter/frames_plugin", to: "radiant_ck_editor_filter/frames_plugin.js", preload: false
pin "radiant_ck_editor_filter/forms_plugin", to: "radiant_ck_editor_filter/forms_plugin.js", preload: false
pin "radiant_ck_editor_filter/files_plugin", to: "radiant_ck_editor_filter/files_plugin.js", preload: false
pin "radiant_ck_editor_filter/links_plugin", to: "radiant_ck_editor_filter/links_plugin.js", preload: false
pin "radiant_ck_editor_filter/paste", to: "radiant_ck_editor_filter/paste.js", preload: false
pin "radiant_ck_editor_filter/paste_plugin", to: "radiant_ck_editor_filter/paste_plugin.js", preload: false
pin "radiant_ck_editor_filter/extras_plugin", to: "radiant_ck_editor_filter/extras_plugin.js", preload: false
pin "radiant_ck_editor_filter/tables", to: "radiant_ck_editor_filter/tables.js", preload: false
pin "radiant_ck_editor_filter/tables_plugin", to: "radiant_ck_editor_filter/tables_plugin.js", preload: false
pin "ckeditor5", to: "ckeditor5/ckeditor5.js", preload: false
