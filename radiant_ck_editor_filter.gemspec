require_relative "lib/radiant_ck_editor_filter/version"

Gem::Specification.new do |spec|
  spec.name        = "radiant_ck_editor_filter"
  spec.version     = RadiantCkEditorFilter::VERSION
  spec.authors     = [ "Benny Degezelle", "Jon Kinney", "Dean Satchell" ]
  spec.homepage    = "https://github.com/dsatch/radiant-ck_editor_filter-extension"
  spec.summary     = "CKEditor as a text filter for Radiant CMS page parts and reader messages."
  spec.description = "The Radiant CKEditor filter extension on Rails 8, with CKEditor 5."
  # The extension's own code is MIT; the CKEditor it bundles
  # (vendor/javascript/ckeditor5) is GPL-2.0-or-later.
  spec.licenses    = [ "MIT", "GPL-2.0-or-later" ]

  spec.required_ruby_version = ">= 3.3"

  spec.metadata["homepage_uri"]    = spec.homepage
  spec.metadata["source_code_uri"] = spec.homepage

  spec.files = Dir.chdir(File.expand_path(__dir__)) do
    Dir["{app,config,vendor}/**/*", "lib/radiant_ck_editor_filter.rb", "lib/radiant_ck_editor_filter/**/*", "LICENSE", "README.md"]
  end
end
